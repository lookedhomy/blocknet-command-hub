import type { Level } from "@/lib/types";

export type ZoneRow = {
  id: string;
  label: string;
  price: number | null;
  usdt: number | null;
  marketCap: number | null;
};

export type LiquidityReadout = {
  bidVwap: number | null;
  bidUsdt: number | null;
  bidMarketCap: number | null;
  askVwap: number | null;
  askUsdt: number | null;
  askMarketCap: number | null;
  spotPrice: number | null;
  spotMarketCap: number | null;
  midPrice: number | null;
  midMarketCap: number | null;
  zones: ZoneRow[];
};

const ASK_LIFTS = [
  { id: "ask-10", label: "+10% ask liquidity", lift: 0.1 },
  { id: "ask-25", label: "+25% ask liquidity", lift: 0.25 },
  { id: "ask-50", label: "+50% ask liquidity", lift: 0.5 },
] as const;

function positive(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value > 0 ? value : null;
}

function resting(levels: Level[]): Level[] {
  return levels.filter((level) => level.price > 0 && level.amount > 0 && Number.isFinite(level.price) && Number.isFinite(level.amount));
}

function weighted(levels: Level[]): { price: number; usdt: number } | null {
  let base = 0;
  let usdt = 0;
  for (const level of levels) {
    base += level.amount;
    usdt += level.amount * level.price;
  }
  if (!(base > 0) || !Number.isFinite(usdt)) return null;
  return { price: usdt / base, usdt };
}

function capOf(price: number | null, emitted: number | null): number | null {
  if (price === null || emitted === null || !(emitted > 0)) return null;
  return price * emitted;
}

function askSlice(asks: Level[], reference: number | null, lift: number): { price: number; usdt: number } | null {
  if (reference === null) return null;
  const ordered = [...asks].sort((left, right) => left.price - right.price);
  const top = ordered[ordered.length - 1];
  if (!top) return null;
  const ceiling = reference * (1 + lift);
  if (top.price < ceiling) return null;
  return weighted(ordered.filter((level) => level.price <= ceiling));
}

export function liquidityReadout(input: {
  bids: Level[];
  asks: Level[];
  last: number | null;
  mid: number | null;
  emitted: number | null;
}): LiquidityReadout {
  const bids = resting(input.bids).sort((left, right) => right.price - left.price);
  const asks = resting(input.asks).sort((left, right) => left.price - right.price);
  const bid = weighted(bids);
  const ask = weighted(asks);
  const spotPrice = positive(input.last);
  const midPrice = positive(input.mid);
  const reference = spotPrice ?? midPrice;
  const bestBid = bids[0];
  const bestAsk = asks[0];
  const inside = bestBid && bestAsk ? bestBid.amount * bestBid.price + bestAsk.amount * bestAsk.price : null;
  const zones: ZoneRow[] = [
    { id: "bid", label: "Bid depth zone", price: bid?.price ?? null, usdt: bid?.usdt ?? null, marketCap: capOf(bid?.price ?? null, input.emitted) },
    { id: "mid", label: "Top-of-book mid", price: midPrice, usdt: inside, marketCap: capOf(midPrice, input.emitted) },
  ];
  for (const lift of ASK_LIFTS) {
    const slice = askSlice(asks, reference, lift.lift);
    zones.push({
      id: lift.id,
      label: lift.label,
      price: slice?.price ?? null,
      usdt: slice?.usdt ?? null,
      marketCap: capOf(slice?.price ?? null, input.emitted),
    });
  }
  return {
    bidVwap: bid?.price ?? null,
    bidUsdt: bid?.usdt ?? null,
    bidMarketCap: capOf(bid?.price ?? null, input.emitted),
    askVwap: ask?.price ?? null,
    askUsdt: ask?.usdt ?? null,
    askMarketCap: capOf(ask?.price ?? null, input.emitted),
    spotPrice,
    spotMarketCap: capOf(spotPrice, input.emitted),
    midPrice,
    midMarketCap: capOf(midPrice, input.emitted),
    zones,
  };
}
