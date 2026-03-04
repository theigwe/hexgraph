import { NextResponse } from "next/server";
import {
  createPublicClient,
  http,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError
} from "viem";
import {
  debugTraceTransactionCallTracer,
  DebugRpcUnsupportedError,
  normalizeCallTracerToFrames
} from "@/lib/debug-trace";
import { decodeCallInputWithRegistry } from "@/lib/abi-registry";
import type { TraceCall, TraceResult } from "@/lib/trace-result";
import { extractTransfers } from "@/lib/transfers";

const DEFAULT_RPC_TIMEOUT_MS = 8_000;
const DEFAULT_TRACE_CACHE_TTL_MS = 30_000;
const TRACE_CACHE_MAX_ENTRIES = 500;
const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

type CacheEntry = {
  expiresAt: number;
  value: TraceResult;
};

type TraceCacheStore = Map<string, CacheEntry>;

const globalCache = globalThis as typeof globalThis & {
  __traceResultCache?: TraceCacheStore;
};

const traceResultCache: TraceCacheStore = globalCache.__traceResultCache ?? new Map<string, CacheEntry>();
if (!globalCache.__traceResultCache) {
  globalCache.__traceResultCache = traceResultCache;
}

class RpcTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RpcTimeoutError";
  }
}

const resolveTimeoutMs = (): number => {
  const raw = process.env.RPC_TIMEOUT_MS;
  const parsed = raw ? Number(raw) : NaN;

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_RPC_TIMEOUT_MS;
  }

  return Math.floor(parsed);
};

const resolveCacheTtlMs = (): number => {
  const raw = process.env.TRACE_CACHE_TTL_MS;
  const parsed = raw ? Number(raw) : NaN;

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_TRACE_CACHE_TTL_MS;
  }

  return Math.floor(parsed);
};

const withTimeout = async <T>(
  promiseFactory: () => Promise<T>,
  timeoutMs: number,
  operation: string
): Promise<T> => {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promiseFactory(),
      new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new RpcTimeoutError(`${operation} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
};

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

const isTransactionNotFoundError = (error: unknown): boolean => {
  const code = getErrorCode(error);
  const message = getErrorMessage(error).toLowerCase();

  if (message.includes("unknown transaction") || message.includes("transaction not found")) {
    return true;
  }

  return code === -32000 && message.includes("not found");
};

const pruneExpired = (nowMs: number) => {
  for (const [key, entry] of traceResultCache.entries()) {
    if (entry.expiresAt <= nowMs) {
      traceResultCache.delete(key);
    }
  }
};

const getCachedTraceResult = (key: string): TraceResult | null => {
  const nowMs = Date.now();
  const entry = traceResultCache.get(key);
  if (!entry) {
    return null;
  }

  if (entry.expiresAt <= nowMs) {
    traceResultCache.delete(key);
    return null;
  }

  return entry.value;
};

const setCachedTraceResult = (key: string, value: TraceResult, ttlMs: number) => {
  const nowMs = Date.now();
  pruneExpired(nowMs);

  if (traceResultCache.size >= TRACE_CACHE_MAX_ENTRIES) {
    const oldestKey = traceResultCache.keys().next().value;
    if (oldestKey) {
      traceResultCache.delete(oldestKey);
    }
  }

  traceResultCache.set(key, {
    expiresAt: nowMs + ttlMs,
    value
  });
};

type RouteContext = {
  params: Promise<{
    hash: string;
  }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const rpcUrl = process.env.ETH_RPC_URL;
  if (!rpcUrl) {
    return NextResponse.json({ error: "ETH_RPC_URL is not configured" }, { status: 500 });
  }

  const { hash } = await context.params;
  if (!TX_HASH_REGEX.test(hash)) {
    return NextResponse.json(
      { error: "Invalid transaction hash. Expected 0x-prefixed 32-byte hash." },
      { status: 400 }
    );
  }

  const txHash = hash.toLowerCase() as `0x${string}`;
  const cached = getCachedTraceResult(txHash);
  if (cached) {
    return NextResponse.json(cached, { status: 200, headers: { "x-cache": "HIT" } });
  }

  const timeoutMs = resolveTimeoutMs();
  const cacheTtlMs = resolveCacheTtlMs();
  const client = createPublicClient({
    transport: http(rpcUrl, { timeout: timeoutMs, retryCount: 0 })
  });

  try {
    const [tx, receipt, rawTrace] = await Promise.all([
      withTimeout(() => client.getTransaction({ hash: txHash }), timeoutMs, "getTransaction"),
      withTimeout(
        () => client.getTransactionReceipt({ hash: txHash }),
        timeoutMs,
        "getTransactionReceipt"
      ),
      withTimeout(
        () => debugTraceTransactionCallTracer(client, { hash: txHash }),
        timeoutMs,
        "debug_traceTransaction"
      )
    ]);

    const calls = normalizeCallTracerToFrames(rawTrace);
    const traceCalls: TraceCall[] = calls.map((frame) => ({
      ...frame,
      ...decodeCallInputWithRegistry(frame.input)
    }));
    const extractedTransfers = extractTransfers({ frames: traceCalls, receipt });

    const result: TraceResult = {
      tx: {
        hash: txHash,
        from: tx.from,
        to: tx.to,
        nonce: tx.nonce,
        value: tx.value.toString(),
        blockNumber: receipt.blockNumber.toString(),
        transactionIndex: receipt.transactionIndex,
        status: receipt.status,
        gasUsed: receipt.gasUsed.toString()
      },
      calls: traceCalls,
      transfers: {
        native: extractedTransfers.nativeTransfers,
        erc20: extractedTransfers.erc20Transfers
      }
    };

    setCachedTraceResult(txHash, result, cacheTtlMs);
    return NextResponse.json(result, { status: 200, headers: { "x-cache": "MISS" } });
  } catch (error) {
    if (error instanceof RpcTimeoutError) {
      return NextResponse.json({ error: "RPC request timed out", timeoutMs }, { status: 504 });
    }

    if (error instanceof DebugRpcUnsupportedError) {
      return NextResponse.json(
        {
          error: "Debug trace RPC is not supported by this endpoint"
        },
        { status: 501 }
      );
    }

    if (
      error instanceof TransactionNotFoundError ||
      error instanceof TransactionReceiptNotFoundError ||
      isTransactionNotFoundError(error)
    ) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }

    return NextResponse.json(
      {
        error: "RPC request failed",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 502 }
    );
  }
}
