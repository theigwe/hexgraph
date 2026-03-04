import { NextResponse } from "next/server";
import {
  createPublicClient,
  http,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError
} from "viem";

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
    const [tx, receipt] = await Promise.all([
      withTimeout(() => client.getTransaction({ hash: txHash }), timeoutMs, "getTransaction"),
      withTimeout(
        () => client.getTransactionReceipt({ hash: txHash }),
        timeoutMs,
        "getTransactionReceipt"
      )
    ]);

    return NextResponse.json({
      hash,
      tx: {
        from: tx.from,
        to: tx.to,
        nonce: tx.nonce,
        value: tx.value.toString(),
        blockNumber: tx.blockNumber?.toString() ?? null
      },
      receipt: {
        status: receipt.status,
        gasUsed: receipt.gasUsed.toString(),
        blockNumber: receipt.blockNumber.toString(),
        transactionIndex: receipt.transactionIndex,
        contractAddress: receipt.contractAddress
      }
    });
  } catch (error) {
    if (error instanceof RpcTimeoutError) {
      return NextResponse.json({ error: "RPC request timed out", timeoutMs }, { status: 504 });
    }

    if (error instanceof TransactionNotFoundError || error instanceof TransactionReceiptNotFoundError) {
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
