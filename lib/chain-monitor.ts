export type MonitorTx = { hash: string; href: string };

export type BntBlockRow = {
  height: number;
  time: number | null;
  hash: string | null;
  reward: number | null;
  txCount: number | null;
  href: string;
  sample: MonitorTx[];
};

export type ForeignChainRow = {
  id: "solana" | "ethereum" | "base" | "arbitrum";
  name: string;
  kind: "block" | "slot";
  height: number | null;
  time: number | null;
  hash: string | null;
  txCount: number | null;
  explorer: string | null;
  sample: MonitorTx[];
};

export const LISTING_CAP = 500;

export function listingBookFull(total: number): boolean {
  return total >= LISTING_CAP;
}
