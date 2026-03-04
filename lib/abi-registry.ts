import { decodeFunctionData, parseAbi, type Abi } from "viem";

const HEX_DATA_REGEX = /^0x[0-9a-fA-F]+$/;

const erc20Abi = parseAbi([
  "function transfer(address to, uint256 value)",
  "function approve(address spender, uint256 value)",
  "function transferFrom(address from, address to, uint256 value)",
  "function increaseAllowance(address spender, uint256 addedValue)",
  "function decreaseAllowance(address spender, uint256 subtractedValue)",
  "function allowance(address owner, address spender)",
  "function balanceOf(address owner)",
  "function totalSupply()",
  "function decimals()",
  "function symbol()",
  "function name()"
]);

type AbiRegistryEntry = {
  name: string;
  abi: Abi;
};

const ABI_REGISTRY: AbiRegistryEntry[] = [
  {
    name: "erc20",
    abi: erc20Abi
  }
];

export type DecodedCallInput = {
  selector: string | null;
  functionName: string | null;
  decodedArgs: string[] | null;
  abiName: string | null;
};

const formatDecodedValue = (value: unknown): string => {
  if (typeof value === "bigint") {
    return value.toString();
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(formatDecodedValue).join(", ")}]`;
  }

  if (value && typeof value === "object") {
    try {
      return JSON.stringify(value, (_key, nestedValue) =>
        typeof nestedValue === "bigint" ? nestedValue.toString() : nestedValue
      );
    } catch {
      return "[object]";
    }
  }

  return String(value);
};

const getSelector = (input: string | null): string | null => {
  if (!input || !HEX_DATA_REGEX.test(input) || input.length < 10) {
    return null;
  }

  return input.slice(0, 10).toLowerCase();
};

export const decodeCallInputWithRegistry = (input: string | null): DecodedCallInput => {
  const selector = getSelector(input);
  if (!selector || !input) {
    return {
      selector: null,
      functionName: null,
      decodedArgs: null,
      abiName: null
    };
  }

  const data = input as `0x${string}`;

  for (const registryEntry of ABI_REGISTRY) {
    try {
      const decoded = decodeFunctionData({
        abi: registryEntry.abi,
        data
      });

      return {
        selector,
        functionName: decoded.functionName,
        decodedArgs: decoded.args ? [...decoded.args.map((arg) => formatDecodedValue(arg))] : [],
        abiName: registryEntry.name
      };
    } catch {
      continue;
    }
  }

  return {
    selector,
    functionName: null,
    decodedArgs: null,
    abiName: null
  };
};
