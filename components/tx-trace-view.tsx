"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { MouseEvent, ReactElement, ReactNode } from "react";
import ReactFlow, {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  Position,
  type Edge,
  type Node
} from "reactflow";
import type { CallFrame } from "@/lib/debug-trace";
import type { TraceResult } from "@/lib/trace-result";
import type { Erc20Transfer, NativeTransfer } from "@/lib/transfers";

const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

type CallTreeNode = {
  frame: CallFrame;
  children: CallTreeNode[];
};

type ApiError = {
  error?: string;
  details?: string;
};

type GraphMode = "call" | "transfer";

type CallNodeData = {
  label: ReactNode;
  frameId: string;
};

type TransferNodeData = {
  label: ReactNode;
  address: string;
  role: "address" | "token";
};

type TransferEdgeMeta =
  | {
      kind: "native";
      transfer: NativeTransfer;
    }
  | {
      kind: "erc20";
      transfer: Erc20Transfer;
    };

type TransferGraphBundle = {
  nodes: Node<TransferNodeData>[];
  edges: Edge[];
  edgeMeta: Map<string, TransferEdgeMeta>;
};

const shortHex = (value: string | null, start = 8, end = 6): string => {
  if (!value) {
    return "null";
  }

  if (value.length <= start + end) {
    return value;
  }

  return `${value.slice(0, start)}...${value.slice(-end)}`;
};

const formatWei = (value: string): string => {
  try {
    const wei = BigInt(value);
    return wei.toLocaleString("en-US");
  } catch {
    return value;
  }
};

const formatCompactAmount = (value: string): string => {
  try {
    const normalized = BigInt(value).toString();
    if (normalized.length <= 10) {
      return BigInt(normalized).toLocaleString("en-US");
    }

    return `${normalized.slice(0, 4)}...${normalized.slice(-4)}`;
  } catch {
    return value;
  }
};

const buildCallTree = (frames: CallFrame[]): CallTreeNode[] => {
  const byParentId = new Map<string | null, CallFrame[]>();

  for (const frame of frames) {
    const parentFrames = byParentId.get(frame.parentId) ?? [];
    parentFrames.push(frame);
    byParentId.set(frame.parentId, parentFrames);
  }

  for (const parentFrames of byParentId.values()) {
    parentFrames.sort((a, b) => a.index - b.index);
  }

  const buildNodes = (parentId: string | null): CallTreeNode[] => {
    const children = byParentId.get(parentId) ?? [];
    return children.map((frame) => ({
      frame,
      children: buildNodes(frame.id)
    }));
  };

  return buildNodes(null);
};

const buildCallGraph = (frames: CallFrame[], selectedCallId: string | null) => {
  const byDepth = new Map<number, CallFrame[]>();
  const sortedFrames = [...frames].sort((a, b) => a.index - b.index);

  for (const frame of sortedFrames) {
    const depthBucket = byDepth.get(frame.depth) ?? [];
    depthBucket.push(frame);
    byDepth.set(frame.depth, depthBucket);
  }

  const nodes: Node<CallNodeData>[] = [];
  for (const [depth, depthFrames] of byDepth.entries()) {
    depthFrames.forEach((frame, indexInDepth) => {
      const isSelected = selectedCallId === frame.id;
      nodes.push({
        id: frame.id,
        data: {
          frameId: frame.id,
          label: (
            <div className="min-w-[170px]">
              <p className="font-mono text-[11px] text-emerald-300">{frame.type ?? "CALL"}</p>
              <p className="truncate font-mono text-[11px] text-slate-300">
                {shortHex(frame.from)}
                {" -> "}
                {shortHex(frame.to)}
              </p>
            </div>
          )
        },
        position: {
          x: depth * 260,
          y: indexInDepth * 110
        },
        style: {
          borderRadius: 12,
          border: isSelected ? "1px solid rgb(16 185 129)" : "1px solid rgb(51 65 85)",
          background: isSelected ? "rgba(16, 185, 129, 0.15)" : "rgba(15, 23, 42, 0.85)",
          color: "#e2e8f0",
          boxShadow: isSelected ? "0 0 0 1px rgba(16, 185, 129, 0.25)" : "none",
          padding: "8px 10px",
          fontSize: 11
        },
        sourcePosition: Position.Right,
        targetPosition: Position.Left
      });
    });
  }

  const edges: Edge[] = sortedFrames
    .filter((frame) => frame.parentId)
    .map((frame) => {
      const isHighlighted = selectedCallId === frame.id || selectedCallId === frame.parentId;
      return {
        id: `call-${frame.parentId}-${frame.id}`,
        source: frame.parentId as string,
        target: frame.id,
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        style: {
          stroke: isHighlighted ? "#10b981" : "#475569",
          strokeWidth: isHighlighted ? 2.2 : 1.3
        },
        animated: isHighlighted
      };
    });

  return { nodes, edges };
};

const buildTransferGraph = (params: {
  result: TraceResult;
  selectedCallId: string | null;
  selectedTransferEdgeId: string | null;
  selectedAddress: string | null;
}): TransferGraphBundle => {
  const { result, selectedCallId, selectedTransferEdgeId, selectedAddress } = params;
  const { native, erc20 } = result.transfers;

  const tokenAddresses = new Set<string>();
  erc20.forEach((transfer) => tokenAddresses.add(transfer.token));

  const addressSet = new Set<string>();
  native.forEach((transfer) => {
    addressSet.add(transfer.from);
    addressSet.add(transfer.to);
  });
  erc20.forEach((transfer) => {
    addressSet.add(transfer.from);
    addressSet.add(transfer.to);
    addressSet.add(transfer.token);
  });
  if (!addressSet.size) {
    addressSet.add(result.tx.from);
    if (result.tx.to) {
      addressSet.add(result.tx.to);
    }
  }

  const addressList = [...addressSet];
  const nodes: Node<TransferNodeData>[] = addressList.map((address, index) => {
    const angle = (index / Math.max(addressList.length, 1)) * Math.PI * 2;
    const radius = 240 + (index % 5) * 18;
    const isToken = tokenAddresses.has(address);
    const isSelected = selectedAddress === address;

    return {
      id: address,
      data: {
        address,
        role: isToken ? "token" : "address",
        label: (
          <div className="min-w-[150px]">
            <p
              className={`text-[10px] font-semibold uppercase tracking-[0.08em] ${
                isToken ? "text-sky-300" : "text-amber-300"
              }`}
            >
              {isToken ? "Token" : "Address"}
            </p>
            <p className="font-mono text-[11px] text-slate-200">{shortHex(address, 10, 6)}</p>
          </div>
        )
      },
      position: {
        x: Math.cos(angle) * radius + 360,
        y: Math.sin(angle) * radius + 260
      },
      style: {
        borderRadius: 12,
        border: isSelected
          ? "1px solid rgb(16 185 129)"
          : isToken
            ? "1px solid rgba(56, 189, 248, 0.7)"
            : "1px solid rgba(245, 158, 11, 0.7)",
        background: isSelected ? "rgba(16, 185, 129, 0.16)" : "rgba(2, 6, 23, 0.88)",
        color: "#e2e8f0",
        padding: "8px 10px"
      }
    };
  });

  const edgeMeta = new Map<string, TransferEdgeMeta>();
  const edges: Edge[] = [];

  native.forEach((transfer, index) => {
    const id = `native-${transfer.frameId}-${index}`;
    const isTransferSelected = selectedTransferEdgeId === id;
    const isCallMatch = selectedCallId === transfer.frameId;
    edgeMeta.set(id, { kind: "native", transfer });

    edges.push({
      id,
      source: transfer.from,
      target: transfer.to,
      label: `native ${formatCompactAmount(transfer.value)}`,
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
      labelStyle: { fill: "#fdba74", fontSize: 10, fontWeight: 600 },
      style: {
        stroke: isTransferSelected ? "#f97316" : isCallMatch ? "#10b981" : "#fb923c",
        strokeWidth: isTransferSelected ? 3 : isCallMatch ? 2.6 : 1.8
      },
      animated: isTransferSelected || isCallMatch
    });
  });

  erc20.forEach((transfer, index) => {
    const id = `erc20-${transfer.logIndex ?? index}-${index}`;
    const isTransferSelected = selectedTransferEdgeId === id;
    edgeMeta.set(id, { kind: "erc20", transfer });

    edges.push({
      id,
      source: transfer.from,
      target: transfer.to,
      label: `erc20 ${shortHex(transfer.token, 8, 4)} ${formatCompactAmount(transfer.value)}`,
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
      labelStyle: { fill: "#67e8f9", fontSize: 10, fontWeight: 600 },
      style: {
        stroke: isTransferSelected ? "#22d3ee" : "#38bdf8",
        strokeWidth: isTransferSelected ? 3 : 1.8
      },
      animated: isTransferSelected
    });
  });

  return { nodes, edges, edgeMeta };
};

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="grid grid-cols-[120px_1fr] gap-3 border-b border-slate-800/80 py-2 text-sm last:border-b-0">
    <dt className="text-slate-400">{label}</dt>
    <dd className="overflow-hidden text-ellipsis whitespace-nowrap font-mono text-slate-200">{value}</dd>
  </div>
);

export function TxTraceView({ hash }: { hash: string }) {
  const [data, setData] = useState<TraceResult | null>(null);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [selectedTransferEdgeId, setSelectedTransferEdgeId] = useState<string | null>(null);
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [graphMode, setGraphMode] = useState<GraphMode>("call");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const normalizedHash = hash.toLowerCase();
  const isValidHash = TX_HASH_REGEX.test(hash);

  useEffect(() => {
    if (!isValidHash) {
      setData(null);
      setError("Invalid transaction hash format.");
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();

    const loadTrace = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/tx/${encodeURIComponent(normalizedHash)}`, {
          cache: "no-store",
          signal: controller.signal
        });
        const payload = (await response.json()) as TraceResult | ApiError;

        if (!response.ok) {
          const message =
            typeof payload === "object" && payload && "error" in payload
              ? `${payload.error ?? "Request failed"}${payload.details ? `: ${payload.details}` : ""}`
              : "Request failed";
          throw new Error(message);
        }

        const trace = payload as TraceResult;
        setData(trace);
        setSelectedCallId(trace.calls[0]?.id ?? null);
        setSelectedTransferEdgeId(null);
        setSelectedAddress(null);
        setCollapsed({});
      } catch (fetchError) {
        if (fetchError instanceof DOMException && fetchError.name === "AbortError") {
          return;
        }

        setData(null);
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load trace");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadTrace();

    return () => {
      controller.abort();
    };
  }, [isValidHash, normalizedHash, refreshNonce]);

  const tree = useMemo(() => buildCallTree(data?.calls ?? []), [data?.calls]);

  const selectedCall = useMemo(() => {
    if (!data) {
      return null;
    }

    if (!selectedCallId) {
      return data.calls[0] ?? null;
    }

    return data.calls.find((frame) => frame.id === selectedCallId) ?? data.calls[0] ?? null;
  }, [data, selectedCallId]);

  const callGraph = useMemo(
    () => buildCallGraph(data?.calls ?? [], selectedCallId),
    [data?.calls, selectedCallId]
  );

  const transferGraph = useMemo(() => {
    if (!data) {
      return { nodes: [], edges: [], edgeMeta: new Map<string, TransferEdgeMeta>() };
    }

    return buildTransferGraph({
      result: data,
      selectedCallId,
      selectedTransferEdgeId,
      selectedAddress
    });
  }, [data, selectedAddress, selectedCallId, selectedTransferEdgeId]);

  const selectedTransfer = useMemo(() => {
    if (!selectedTransferEdgeId) {
      return null;
    }

    return transferGraph.edgeMeta.get(selectedTransferEdgeId) ?? null;
  }, [selectedTransferEdgeId, transferGraph.edgeMeta]);

  const handleCallNodeClick = (_event: MouseEvent, node: Node<CallNodeData>) => {
    setSelectedCallId(node.id);
    setGraphMode("call");
  };

  const handleTransferNodeClick = (_event: MouseEvent, node: Node<TransferNodeData>) => {
    setSelectedAddress(node.id);
    setGraphMode("transfer");
  };

  const renderNode = (node: CallTreeNode, depth: number): ReactElement => {
    const frame = node.frame;
    const hasChildren = node.children.length > 0;
    const isCollapsed = collapsed[frame.id] ?? false;
    const isSelected = selectedCall?.id === frame.id;

    return (
      <li key={frame.id}>
        <div
          className={`group flex items-center gap-2 rounded-md px-2 py-1.5 ${
            isSelected ? "bg-emerald-500/15 ring-1 ring-emerald-500/60" : "hover:bg-slate-800/70"
          }`}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={() => {
                setCollapsed((current) => ({
                  ...current,
                  [frame.id]: !current[frame.id]
                }));
              }}
              className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-700 text-xs text-slate-300 hover:border-slate-500"
              aria-label={isCollapsed ? "Expand call" : "Collapse call"}
            >
              {isCollapsed ? "+" : "-"}
            </button>
          ) : (
            <span className="inline-block h-5 w-5" />
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedCallId(frame.id);
              setGraphMode("call");
            }}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium text-emerald-300">
              {frame.type ?? "CALL"}
            </span>
            <span className="truncate font-mono text-xs text-slate-300">{shortHex(frame.to ?? frame.from)}</span>
            {frame.error ? <span className="text-xs text-rose-400">reverted</span> : null}
          </button>
        </div>

        {hasChildren && !isCollapsed ? (
          <ul className="mt-1 space-y-1">{node.children.map((child) => renderNode(child, depth + 1))}</ul>
        ) : null}
      </li>
    );
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.12),_transparent_45%),linear-gradient(180deg,#020617_0%,#020617_60%,#000000_100%)] px-4 py-8 sm:px-8">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6">
        <header className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-5 shadow-xl shadow-slate-950/40 backdrop-blur">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Transaction Trace</p>
              <h1 className="font-mono text-sm text-slate-200 sm:text-base">{normalizedHash}</h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRefreshNonce((value) => value + 1)}
                className="rounded-md border border-emerald-600/80 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 hover:bg-emerald-500/20"
              >
                Refresh
              </button>
              <Link
                href="/"
                className="rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:border-slate-500"
              >
                Home
              </Link>
            </div>
          </div>
        </header>

        {isLoading ? (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8">
            <p className="text-slate-300">Loading trace...</p>
          </section>
        ) : null}

        {!isLoading && error ? (
          <section className="rounded-2xl border border-rose-900/80 bg-rose-950/40 p-8">
            <p className="font-medium text-rose-300">Could not load transaction trace.</p>
            <p className="mt-2 text-sm text-rose-200">{error}</p>
          </section>
        ) : null}

        {!isLoading && !error && data ? (
          <div className="grid gap-6 xl:grid-cols-[minmax(300px,1fr)_minmax(0,1.45fr)_minmax(330px,1fr)]">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-2xl shadow-black/20">
              <div className="mb-4 flex items-end justify-between border-b border-slate-800 px-2 pb-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-100">Call Tree</h2>
                  <p className="text-sm text-slate-400">{data.calls.length.toLocaleString()} call frames</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    data.tx.status === "success"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {data.tx.status}
                </span>
              </div>

              <div className="max-h-[70vh] overflow-auto pr-2">
                {tree.length ? <ul className="space-y-1">{tree.map((node) => renderNode(node, 0))}</ul> : null}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-2xl shadow-black/20">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-100">Graph View</h2>
                <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setGraphMode("call")}
                    className={`rounded-l-lg px-3 py-1.5 text-xs uppercase tracking-[0.1em] ${
                      graphMode === "call" ? "bg-emerald-500/20 text-emerald-300" : "text-slate-300"
                    }`}
                  >
                    Call Graph
                  </button>
                  <button
                    type="button"
                    onClick={() => setGraphMode("transfer")}
                    className={`rounded-r-lg px-3 py-1.5 text-xs uppercase tracking-[0.1em] ${
                      graphMode === "transfer" ? "bg-emerald-500/20 text-emerald-300" : "text-slate-300"
                    }`}
                  >
                    Transfer Graph
                  </button>
                </div>
              </div>

              <div className="h-[72vh] min-h-[560px] overflow-hidden rounded-xl border border-slate-800 bg-slate-950/40">
                {graphMode === "call" ? (
                  <ReactFlow
                    nodes={callGraph.nodes}
                    edges={callGraph.edges}
                    onNodeClick={handleCallNodeClick}
                    fitView
                    fitViewOptions={{ padding: 0.2 }}
                    minZoom={0.2}
                    maxZoom={1.6}
                    attributionPosition="bottom-left"
                  >
                    <Background color="#334155" gap={20} />
                    <MiniMap
                      pannable
                      zoomable
                      nodeStrokeWidth={2}
                      nodeColor={(node) => (node.id === selectedCallId ? "#10b981" : "#64748b")}
                    />
                    <Controls />
                  </ReactFlow>
                ) : (
                  <ReactFlow
                    nodes={transferGraph.nodes}
                    edges={transferGraph.edges}
                    onNodeClick={handleTransferNodeClick}
                    onEdgeClick={(_, edge) => {
                      setSelectedTransferEdgeId(edge.id);
                      const meta = transferGraph.edgeMeta.get(edge.id);
                      if (meta?.kind === "native") {
                        setSelectedCallId(meta.transfer.frameId);
                      }
                    }}
                    fitView
                    fitViewOptions={{ padding: 0.2 }}
                    minZoom={0.2}
                    maxZoom={1.6}
                    attributionPosition="bottom-left"
                  >
                    <Background color="#334155" gap={20} />
                    <MiniMap
                      pannable
                      zoomable
                      nodeStrokeWidth={2}
                      nodeColor={(node) => (node.id === selectedAddress ? "#10b981" : "#64748b")}
                    />
                    <Controls />
                  </ReactFlow>
                )}
              </div>
            </section>

            <aside className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-2xl shadow-black/20">
              <div className="space-y-5">
                <section>
                  <h2 className="mb-2 text-lg font-semibold text-slate-100">Detail Panel</h2>
                  <dl>
                    <Row label="Hash" value={data.tx.hash} />
                    <Row label="From" value={data.tx.from} />
                    <Row label="To" value={data.tx.to ?? "null"} />
                    <Row label="Block" value={data.tx.blockNumber} />
                    <Row label="Nonce" value={String(data.tx.nonce)} />
                    <Row label="Gas Used" value={formatWei(data.tx.gasUsed)} />
                    <Row label="Value (wei)" value={formatWei(data.tx.value)} />
                  </dl>
                </section>

                {selectedCall ? (
                  <section>
                    <h3 className="mb-2 text-sm uppercase tracking-[0.1em] text-slate-400">Selected Call</h3>
                    <dl>
                      <Row label="Frame ID" value={selectedCall.id} />
                      <Row label="Parent ID" value={selectedCall.parentId ?? "null"} />
                      <Row label="Depth" value={String(selectedCall.depth)} />
                      <Row label="Type" value={selectedCall.type ?? "null"} />
                      <Row label="From" value={selectedCall.from ?? "null"} />
                      <Row label="To" value={selectedCall.to ?? "null"} />
                      <Row label="Value (wei)" value={selectedCall.value ?? "0"} />
                      <Row label="Gas Used" value={selectedCall.gasUsed ?? "null"} />
                      <Row label="Error" value={selectedCall.error ?? "none"} />
                    </dl>
                  </section>
                ) : null}

                {selectedTransfer ? (
                  <section>
                    <h3 className="mb-2 text-sm uppercase tracking-[0.1em] text-slate-400">
                      Selected Transfer
                    </h3>
                    <dl>
                      <Row label="Kind" value={selectedTransfer.kind.toUpperCase()} />
                      <Row label="From" value={selectedTransfer.transfer.from} />
                      <Row label="To" value={selectedTransfer.transfer.to} />
                      <Row label="Value" value={formatWei(selectedTransfer.transfer.value)} />
                      {selectedTransfer.kind === "erc20" ? (
                        <Row label="Token" value={selectedTransfer.transfer.token} />
                      ) : (
                        <Row label="Frame ID" value={selectedTransfer.transfer.frameId} />
                      )}
                    </dl>
                  </section>
                ) : null}

                {selectedAddress ? (
                  <section>
                    <h3 className="mb-2 text-sm uppercase tracking-[0.1em] text-slate-400">
                      Selected Address
                    </h3>
                    <dl>
                      <Row label="Address" value={selectedAddress} />
                    </dl>
                  </section>
                ) : null}

                <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                  <h3 className="text-sm uppercase tracking-[0.1em] text-slate-400">Transfers</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                      <p className="text-xs text-slate-400">Native</p>
                      <p className="mt-1 text-lg font-semibold text-slate-100">
                        {data.transfers.native.length.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                      <p className="text-xs text-slate-400">ERC20</p>
                      <p className="mt-1 text-lg font-semibold text-slate-100">
                        {data.transfers.erc20.length.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
