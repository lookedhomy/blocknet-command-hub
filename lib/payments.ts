import type { ListingChain } from "@/lib/listings/model";

/** EVM hashes are lowercased. Solana signatures stay exact, because base58 is case-sensitive. */
export function normalizePaymentTx(chain: ListingChain, tx: string): string | null {
  const value = tx.trim();
  if (chain === "solana") {
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(value)) return null;
    return value;
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) return null;
  return value.toLowerCase();
}
