import { NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { debugTraceTransactionCallTracer, DebugRpcUnsupportedError } from "@/lib/debug-trace";

const DEFAULT_RPC_TIMEOUT_MS = 8_000;
const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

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

  const txHash = hash as `0x${string}`;
  const timeoutMs = resolveTimeoutMs();
  const client = createPublicClient({
    transport: http(rpcUrl, { timeout: timeoutMs, retryCount: 0 })
  });

  try {
    const trace = await withTimeout(
      () => debugTraceTransactionCallTracer(client, { hash: txHash }),
      timeoutMs,
      "debug_traceTransaction"
    );

    return NextResponse.json({ hash, trace }, { status: 200 });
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

    if (isTransactionNotFoundError(error)) {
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
