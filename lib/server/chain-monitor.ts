import type { BntBlockRow, ForeignChainRow } from "@/lib/chain-monitor";
import { parseEvmBlock, parseSolanaBlock } from "@/lib/foreign-block";
import { CHAIN_META, SOLANA_RPC } from "@/lib/listings/chains";
import { blockTxHashes, parseBlock } from "@/lib/parse";
import { readBlock } from "@/lib/server/upstream";
import { loadChain } from "@/lib/server/overview";

const EVM_ROWS = [
  { id: "ethereum", name: "Ethereum", host: "etherscan.io" },
  { id: "base", name: "Base", host: "basescan.org" },
  { id: "arbitrum", name: "Arbitrum", host: "arbiscan.io" },
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

async function rpc(url: string, method: string, params: unknown[]): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`upstream HTTP ${response.status}`);
  const body: unknown = await response.json();
  const error = asRecord(asRecord(body)?.error);
  if (error) throw new Error("the chain RPC rejected the read");
  return asRecord(body)?.result;
}

async function evmRow(id: (typeof EVM_ROWS)[number]["id"], name: string, host: string): Promise<ForeignChainRow> {
  const blank: ForeignChainRow = { id, name, kind: "block", height: null, time: null, hash: null, txCount: null, explorer: null, sample: [] };
  const meta = CHAIN_META[id];
  if (!meta.rpc) return blank;
  try {
    const result = await rpc(meta.rpc, "eth_getBlockByNumber", ["latest", false]);
    return parseEvmBlock(result, id, name, host) ?? blank;
  } catch {
    return blank;
  }
}

async function solanaRow(): Promise<ForeignChainRow> {
  const blank: ForeignChainRow = { id: "solana", name: "Solana", kind: "slot", height: null, time: null, hash: null, txCount: null, explorer: null, sample: [] };
  try {
    const slot = await rpc(SOLANA_RPC, "getSlot", [{ commitment: "finalized" }]);
    if (typeof slot !== "number" || !Number.isSafeInteger(slot)) return blank;
    try {
      const block = await rpc(SOLANA_RPC, "getBlock", [slot, { transactionDetails: "signatures", rewards: false, maxSupportedTransactionVersion: 0, commitment: "finalized" }]);
      return parseSolanaBlock(slot, block) ?? { ...blank, height: slot, explorer: `https://solscan.io/block/${slot}` };
    } catch {
      const time = await rpc(SOLANA_RPC, "getBlockTime", [slot]).catch(() => null);
      return {
        ...blank,
        height: slot,
        time: typeof time === "number" && Number.isFinite(time) ? time * 1000 : null,
        explorer: `https://solscan.io/block/${slot}`,
      };
    }
  } catch {
    return blank;
  }
}

async function bntBlocks(): Promise<BntBlockRow[]> {
  const chain = await loadChain(false);
  const tip = chain.data?.height;
  if (tip === undefined || !Number.isInteger(tip)) return [];
  const heights = [tip, tip - 1, tip - 2].filter((height) => height >= 0);
  const rows = await Promise.all(heights.map(async (height): Promise<BntBlockRow | null> => {
    const hit = await readBlock(height, false);
    if (hit.value === null) return null;
    try {
      const block = parseBlock(hit.value, height);
      const hashes = blockTxHashes(hit.value);
      return {
        height: block.height,
        time: block.timestamp,
        hash: block.hash || null,
        reward: block.reward,
        txCount: block.txCount,
        href: `https://explorer.blocknetcrypto.com/block/${block.height}`,
        sample: hashes.map((hash) => ({ hash, href: `https://explorer.blocknetcrypto.com/tx/${hash}` })),
      };
    } catch {
      return null;
    }
  }));
  return rows.filter((row): row is BntBlockRow => row !== null);
}

export async function loadChainMonitor(): Promise<{ bnt: BntBlockRow[]; chains: ForeignChainRow[] }> {
  const [bnt, solana, ethereum, base, arbitrum] = await Promise.all([
    bntBlocks(),
    solanaRow(),
    evmRow("ethereum", "Ethereum", "etherscan.io"),
    evmRow("base", "Base", "basescan.org"),
    evmRow("arbitrum", "Arbitrum", "arbiscan.io"),
  ]);
  return { bnt, chains: [solana, ethereum, base, arbitrum] };
}
