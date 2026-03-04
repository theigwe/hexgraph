import { NextResponse } from "next/server";
import { createPublicClient, http } from "viem";

const DEFAULT_RPC_TIMEOUT_MS = 8_000;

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

export async function GET() {
  const rpcUrl = process.env.ETH_RPC_URL;

  if (!rpcUrl) {
    return NextResponse.json(
      {
        error: "ETH_RPC_URL is not configured"
      },
      { status: 500 }
    );
  }

  const timeoutMs = resolveTimeoutMs();
  const client = createPublicClient({
    transport: http(rpcUrl, { timeout: timeoutMs, retryCount: 0 })
  });

  try {
    const [chainId, latestBlock] = await Promise.all([
      withTimeout(() => client.getChainId(), timeoutMs, "getChainId"),
      withTimeout(() => client.getBlockNumber(), timeoutMs, "getBlockNumber")
    ]);

    return NextResponse.json(
      {
        chainId,
        latestBlock: latestBlock.toString()
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof RpcTimeoutError) {
      return NextResponse.json(
        {
          error: "RPC request timed out",
          timeoutMs
        },
        { status: 504 }
      );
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
