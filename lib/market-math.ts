import type { Level, LiquidityBand } from "@/lib/types";

export type BookSummary = {
  bestBid: number;
  bestAsk: number;
  mid: number;
  spreadPct: number;
  bids: Level[];
  asks: Level[];
  bands: LiquidityBand[];
};

function sum(levels: Level[], pick: (level: Level) => number): number {
  let total = 0;
  for (const level of levels) total += pick(level);
  return total;
}

export function summarizeBook(bidsIn: Level[], asksIn: Level[]): BookSummary | null {
  const bids = bidsIn
    .filter((level) => level.price > 0 && level.amount >= 0 && Number.isFinite(level.price) && Number.isFinite(level.amount))
    .sort((a, b) => b.price - a.price);
  const asks = asksIn
    .filter((level) => level.price > 0 && level.amount >= 0 && Number.isFinite(level.price) && Number.isFinite(level.amount))
    .sort((a, b) => a.price - b.price);
  const bestBid = bids[0];
  const bestAsk = asks[0];
  if (!bestBid || !bestAsk) return null;
  const mid = (bestBid.price + bestAsk.price) / 2;
  if (!(mid > 0)) return null;

  const band = (pct: number): LiquidityBand => {
    const bidLevels = bids.filter((level) => Math.abs(level.price - mid) / mid <= pct);
    const askLevels = asks.filter((level) => Math.abs(level.price - mid) / mid <= pct);
    return {
      pct,
      bidBase: sum(bidLevels, (level) => level.amount),
      askBase: sum(askLevels, (level) => level.amount),
      bidQuote: sum(bidLevels, (level) => level.amount * level.price),
      askQuote: sum(askLevels, (level) => level.amount * level.price),
    };
  };

  return {
    bestBid: bestBid.price,
    bestAsk: bestAsk.price,
    mid,
    spreadPct: ((bestAsk.price - bestBid.price) / mid) * 100,
    bids,
    asks,
    bands: [band(0.02), band(0.1)],
  };
}
