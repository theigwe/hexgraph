import type { CallFrame } from "./debug-trace";
import type { Erc20Transfer, NativeTransfer } from "./transfers";

type HexAddress = `0x${string}`;

export type TraceTx = {
  hash: `0x${string}`;
  from: HexAddress;
  to: HexAddress | null;
  nonce: number;
  value: string;
  blockNumber: string;
  transactionIndex: number;
  status: "success" | "reverted";
  gasUsed: string;
};

export type TraceTransfers = {
  native: NativeTransfer[];
  erc20: Erc20Transfer[];
};

export type TraceCall = CallFrame & {
  selector: string | null;
  functionName: string | null;
  decodedArgs: string[] | null;
  abiName: string | null;
};

export type TraceResult = {
  tx: TraceTx;
  calls: TraceCall[];
  transfers: TraceTransfers;
};
