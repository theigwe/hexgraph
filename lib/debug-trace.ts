import type { PublicClient } from "viem";

const UNSUPPORTED_DEBUG_RPC_PATTERNS = [
  "method not found",
  "the method debug_tracetransaction does not exist",
  "debug api is not enabled",
  "debug namespace is disabled",
  "unsupported method"
];

export class DebugRpcUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DebugRpcUnsupportedError";
  }
}

const getErrorCode = (error: unknown): number | undefined => {
  if (!error || typeof error !== "object") {
    return undefined;
  }

  if ("code" in error && typeof error.code === "number") {
    return error.code;
  }

  if ("cause" in error) {
    return getErrorCode(error.cause);
  }

  return undefined;
};

const getErrorMessage = (error: unknown): string => {
  if (!error) {
    return "";
  }

  if (typeof error === "string") {
    return error;
  }

  if (error instanceof Error) {
    const cause = error.cause ? ` ${getErrorMessage(error.cause)}` : "";
    return `${error.message}${cause}`.trim();
  }

  if (typeof error === "object" && "message" in error && typeof error.message === "string") {
    const cause = "cause" in error ? ` ${getErrorMessage(error.cause)}` : "";
    return `${error.message}${cause}`.trim();
  }

  return "";
};

const isUnsupportedDebugRpcError = (error: unknown): boolean => {
  const code = getErrorCode(error);
  if (code === -32601) {
    return true;
  }

  const message = getErrorMessage(error).toLowerCase();
  return UNSUPPORTED_DEBUG_RPC_PATTERNS.some((pattern) => message.includes(pattern));
};

type DebugTraceParams = {
  hash: `0x${string}`;
  tracerTimeout?: `${number}s`;
};

type RpcRequest = (args: { method: string; params?: unknown[] }) => Promise<unknown>;

type UnknownRecord = Record<string, unknown>;

export type CallTracerNode = {
  type?: string;
  from?: string;
  to?: string;
  value?: string;
  gas?: string;
  gasUsed?: string;
  input?: string;
  output?: string;
  error?: string;
  revertReason?: string;
  calls?: CallTracerNode[];
} & UnknownRecord;

export type CallFrame = {
  id: string;
  parentId: string | null;
  depth: number;
  index: number;
  type: string | null;
  from: string | null;
  to: string | null;
  value: string | null;
  gas: string | null;
  gasUsed: string | null;
  input: string | null;
  output: string | null;
  error: string | null;
  revertReason: string | null;
};

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asStringOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

const asNodeArray = (value: unknown): CallTracerNode[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const toCallTracerNode = (value: unknown): CallTracerNode => {
  if (!isRecord(value)) {
    throw new TypeError("Invalid callTracer response: expected an object at root");
  }

  return value as CallTracerNode;
};

export const debugTraceTransactionCallTracer = async (
  client: PublicClient,
  { hash, tracerTimeout = "20s" }: DebugTraceParams
): Promise<unknown> => {
  try {
    const request = client.request as RpcRequest;
    return await request({
      method: "debug_traceTransaction",
      params: [hash, { tracer: "callTracer", timeout: tracerTimeout }]
    });
  } catch (error) {
    if (isUnsupportedDebugRpcError(error)) {
      throw new DebugRpcUnsupportedError(
        "debug_traceTransaction is not supported by the configured RPC endpoint"
      );
    }

    throw error;
  }
};

export const normalizeCallTracerToFrames = (trace: unknown): CallFrame[] => {
  const root = toCallTracerNode(trace);
  const frames: CallFrame[] = [];
  let frameIndex = 0;

  const walk = (node: CallTracerNode, parentId: string | null, depth: number, path: number[]) => {
    const id = path.join(".");
    frames.push({
      id,
      parentId,
      depth,
      index: frameIndex++,
      type: asStringOrNull(node.type),
      from: asStringOrNull(node.from),
      to: asStringOrNull(node.to),
      value: asStringOrNull(node.value),
      gas: asStringOrNull(node.gas),
      gasUsed: asStringOrNull(node.gasUsed),
      input: asStringOrNull(node.input),
      output: asStringOrNull(node.output),
      error: asStringOrNull(node.error),
      revertReason: asStringOrNull(node.revertReason)
    });

    const children = asNodeArray(node.calls);
    for (let childIndex = 0; childIndex < children.length; childIndex += 1) {
      walk(children[childIndex], id, depth + 1, [...path, childIndex]);
    }
  };

  walk(root, null, 0, [0]);
  return frames;
};
