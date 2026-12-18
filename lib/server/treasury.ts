import { decodeAbiUint } from "@/lib/listings/abi";
import { CHAIN_META, SOLANA_RPC } from "@/lib/listings/chains";
import { TREASURY_EVM, TREASURY_SOLANA, USDT } from "@/lib/treasury";

export type TreasuryBalance = {
  chain: string;
  asset: string;
  amount: string | null;
  explorer: string;
};

const BALANCE_OF = "0x70a08231";
const EVM_HOLDER = TREASURY_EVM.toLowerCase();

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function units(value: bigint, decimals: number): string {
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const frac = (value % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

async function rpc(url: string, method: string, params: unknown[]): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`upstream HTTP ${response.status}`);
  const body: unknown = JSON.parse(text);
  const error = asRecord(asRecord(body)?.error);
  if (error) throw new Error("the chain RPC rejected the read");
  return asRecord(body)?.result;
}

function hexAmount(value: unknown): bigint | null {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]*$/.test(value)) return null;
  if (value === "0x") return 0n;
  return BigInt(value);
}

async function nativeEth(chain: "ethereum" | "base" | "arbitrum"): Promise<bigint> {
  const meta = CHAIN_META[chain];
  if (!meta.rpc) throw new Error("that chain has no RPC");
  const result = await rpc(meta.rpc, "eth_getBalance", [EVM_HOLDER, "latest"]);
  const amount = hexAmount(result);
  if (amount === null) throw new Error("the ETH balance was not a quantity");
  return amount;
}

async function erc20(chain: "ethereum" | "base" | "arbitrum", token: string): Promise<bigint> {
  const meta = CHAIN_META[chain];
  if (!meta.rpc) throw new Error("that chain has no RPC");
  const data = `${BALANCE_OF}${EVM_HOLDER.slice(2).padStart(64, "0")}`;
  const result = await rpc(meta.rpc, "eth_call", [{ to: token, data }, "latest"]);
  if (typeof result !== "string") throw new Error("the token balance was empty");
  const amount = result.length >= 66 ? decodeAbiUint(result) : hexAmount(result);
  if (amount === null) throw new Error("the token balance was not a quantity");
  return amount;
}

async function solNative(): Promise<bigint> {
  const result = asRecord(await rpc(SOLANA_RPC, "getBalance", [TREASURY_SOLANA]));
  const value = result?.value;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new Error("the SOL balance was not a quantity");
  return BigInt(value);
}

async function solUsdc(): Promise<bigint> {
  const mint = CHAIN_META.solana.usdc;
  if (!mint) throw new Error("Solana USDC is not configured");
  const result = asRecord(await rpc(SOLANA_RPC, "getTokenAccountsByOwner", [TREASURY_SOLANA, { mint }, { encoding: "jsonParsed" }]));
  const rows = result?.value;
  if (!Array.isArray(rows)) throw new Error("the USDC accounts were not returned");
  let total = 0n;
  for (const row of rows) {
    const info = asRecord(asRecord(asRecord(asRecord(asRecord(row)?.account)?.data)?.parsed)?.info);
    const tokenAmount = asRecord(info?.tokenAmount);
    const raw = typeof tokenAmount?.amount === "string" ? tokenAmount.amount : "";
    if (!/^\d+$/.test(raw)) throw new Error("a USDC account amount was not an integer");
    total += BigInt(raw);
  }
  return total;
}

async function readAmount(loader: () => Promise<bigint>, decimals: number): Promise<string | null> {
  try {
    return units(await loader(), decimals);
  } catch {
    return null;
  }
}

export async function loadTreasury(): Promise<TreasuryBalance[]> {
  const ethereum = CHAIN_META.ethereum;
  const base = CHAIN_META.base;
  const arbitrum = CHAIN_META.arbitrum;
  const rows: { chain: string; asset: string; decimals: number; explorer: string; load: () => Promise<bigint> }[] = [
    { chain: "Ethereum", asset: "ETH", decimals: 18, explorer: `https://etherscan.io/address/${TREASURY_EVM}`, load: () => nativeEth("ethereum") },
    { chain: "Ethereum", asset: "USDC", decimals: 6, explorer: `https://etherscan.io/token/${ethereum.usdc}?a=${TREASURY_EVM}`, load: () => erc20("ethereum", ethereum.usdc ?? "") },
    { chain: "Ethereum", asset: "USDT", decimals: 6, explorer: `https://etherscan.io/token/${USDT.ethereum}?a=${TREASURY_EVM}`, load: () => erc20("ethereum", USDT.ethereum) },
    { chain: "Base", asset: "ETH", decimals: 18, explorer: `https://basescan.org/address/${TREASURY_EVM}`, load: () => nativeEth("base") },
    { chain: "Base", asset: "USDC", decimals: 6, explorer: `https://basescan.org/token/${base.usdc}?a=${TREASURY_EVM}`, load: () => erc20("base", base.usdc ?? "") },
    { chain: "Base", asset: "USDT", decimals: 6, explorer: `https://basescan.org/token/${USDT.base}?a=${TREASURY_EVM}`, load: () => erc20("base", USDT.base) },
    { chain: "Arbitrum", asset: "ETH", decimals: 18, explorer: `https://arbiscan.io/address/${TREASURY_EVM}`, load: () => nativeEth("arbitrum") },
    { chain: "Arbitrum", asset: "USDC", decimals: 6, explorer: `https://arbiscan.io/token/${arbitrum.usdc}?a=${TREASURY_EVM}`, load: () => erc20("arbitrum", arbitrum.usdc ?? "") },
    { chain: "Arbitrum", asset: "USDT", decimals: 6, explorer: `https://arbiscan.io/token/${USDT.arbitrum}?a=${TREASURY_EVM}`, load: () => erc20("arbitrum", USDT.arbitrum) },
    { chain: "Solana", asset: "SOL", decimals: 9, explorer: `https://solscan.io/account/${TREASURY_SOLANA}`, load: solNative },
    { chain: "Solana", asset: "USDC", decimals: 6, explorer: `https://solscan.io/account/${TREASURY_SOLANA}`, load: solUsdc },
  ];
  return Promise.all(rows.map(async (row) => ({
    chain: row.chain,
    asset: row.asset,
    amount: await readAmount(row.load, row.decimals),
    explorer: row.explorer,
  })));
}
