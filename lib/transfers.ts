import type { CallFrame } from "./debug-trace";

const ERC20_TRANSFER_TOPIC0 =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;
const TOPIC_REGEX = /^0x[a-fA-F0-9]{64}$/;
const HEX_REGEX = /^0x[0-9a-fA-F]*$/;

type HexAddress = `0x${string}`;

export type NativeTransfer = {
  frameId: string;
  parentId: string | null;
  depth: number;
  from: HexAddress;
  to: HexAddress;
  value: string;
};

export type Erc20Transfer = {
  logIndex: number | null;
  token: HexAddress;
  from: HexAddress;
  to: HexAddress;
  value: string;
};

type ReceiptLogLike = {
  address: string;
  topics: readonly string[];
  data: string;
  logIndex: number | null;
};

type ReceiptLike = {
  logs: readonly ReceiptLogLike[];
};

const asAddress = (value: string | null | undefined): HexAddress | null => {
  if (!value || !ADDRESS_REGEX.test(value)) {
    return null;
  }

  return value.toLowerCase() as HexAddress;
};

const parseQuantity = (value: string | null | undefined): bigint | null => {
  if (!value) {
    return null;
  }

  try {
    return BigInt(value);
  } catch {
    return null;
  }
};

const topicToAddress = (topic: string | undefined): HexAddress | null => {
  if (!topic || !TOPIC_REGEX.test(topic)) {
    return null;
  }

  return `0x${topic.slice(-40).toLowerCase()}` as HexAddress;
};

const parseUint256Hex = (value: string): bigint | null => {
  if (!HEX_REGEX.test(value)) {
    return null;
  }

  try {
    return BigInt(value);
  } catch {
    return null;
  }
};

export const extractNativeTransfersFromFrames = (frames: CallFrame[]): NativeTransfer[] => {
  const transfers: NativeTransfer[] = [];

  for (const frame of frames) {
    const amount = parseQuantity(frame.value);
    if (amount === null || amount <= 0n) {
      continue;
    }

    const from = asAddress(frame.from);
    const to = asAddress(frame.to);
    if (!from || !to) {
      continue;
    }

    transfers.push({
      frameId: frame.id,
      parentId: frame.parentId,
      depth: frame.depth,
      from,
      to,
      value: amount.toString()
    });
  }

  return transfers;
};

export const extractErc20TransfersFromReceipt = (receipt: ReceiptLike): Erc20Transfer[] => {
  const transfers: Erc20Transfer[] = [];

  for (const log of receipt.logs) {
    const topic0 = log.topics[0]?.toLowerCase();
    if (topic0 !== ERC20_TRANSFER_TOPIC0) {
      continue;
    }

    const token = asAddress(log.address);
    const from = topicToAddress(log.topics[1]);
    const to = topicToAddress(log.topics[2]);
    const value = parseUint256Hex(log.data);

    if (!token || !from || !to || value === null) {
      continue;
    }

    transfers.push({
      logIndex: log.logIndex,
      token,
      from,
      to,
      value: value.toString()
    });
  }

  return transfers;
};

export const extractTransfers = (params: {
  frames: CallFrame[];
  receipt: ReceiptLike;
}): {
  nativeTransfers: NativeTransfer[];
  erc20Transfers: Erc20Transfer[];
} => {
  const { frames, receipt } = params;

  return {
    nativeTransfers: extractNativeTransfersFromFrames(frames),
    erc20Transfers: extractErc20TransfersFromReceipt(receipt)
  };
};
