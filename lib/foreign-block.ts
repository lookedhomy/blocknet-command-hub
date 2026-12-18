import type { ForeignChainRow, MonitorTx } from "@/lib/chain-monitor";

const EVM_HASH = /^0x[0-9a-fA-F]{64}$/;
const SOL_HASH = /^[1-9A-HJ-NP-Za-km-z]{32,100}$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function hexNumber(value: unknown): number | null {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]+$/.test(value)) return null;
  const parsed = Number(BigInt(value));
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function parseEvmBlock(value: unknown, id: ForeignChainRow["id"], name: string, explorerHost: string): ForeignChainRow | null {
  const row = asRecord(value);
  if (!row) return null;
  const height = hexNumber(row.number);
  const timeSeconds = hexNumber(row.timestamp);
  const hash = typeof row.hash === "string" && EVM_HASH.test(row.hash) ? row.hash : null;
  const transactions = Array.isArray(row.transactions) ? row.transactions : null;
  const hashes = transactions?.filter((item): item is string => typeof item === "string" && EVM_HASH.test(item)) ?? [];
  if (height === null && hash === null) return null;
  const sample: MonitorTx[] = hashes.slice(0, 4).map((item) => ({ hash: item, href: `https://${explorerHost}/tx/${item}` }));
  return {
    id,
    name,
    kind: "block",
    height,
    time: timeSeconds === null ? null : timeSeconds * 1000,
    hash,
    txCount: transactions === null ? null : transactions.length,
    explorer: height === null ? null : `https://${explorerHost}/block/${height}`,
    sample,
  };
}

export function parseSolanaBlock(slot: number, value: unknown): ForeignChainRow | null {
  if (!Number.isSafeInteger(slot) || slot < 0) return null;
  const row = asRecord(value);
  const hash = row && typeof row.blockhash === "string" && SOL_HASH.test(row.blockhash) ? row.blockhash : null;
  const time = row && typeof row.blockTime === "number" && Number.isFinite(row.blockTime) ? row.blockTime * 1000 : null;
  const signatures = row && Array.isArray(row.signatures) ? row.signatures : null;
  const hashes = signatures?.filter((item): item is string => typeof item === "string" && SOL_HASH.test(item)) ?? [];
  return {
    id: "solana",
    name: "Solana",
    kind: "slot",
    height: slot,
    time,
    hash,
    txCount: signatures === null ? null : signatures.length,
    explorer: `https://solscan.io/block/${slot}`,
    sample: hashes.slice(0, 4).map((item) => ({ hash: item, href: `https://solscan.io/tx/${item}` })),
  };
}
