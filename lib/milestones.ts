import type { Level } from "@/lib/types";

export const MARKET_CAP_MILESTONES = [1_000_000, 2_000_000, 3_000_000, 5_000_000] as const;

export type Milestone = {
  cap: number;
  price: number | null;
  progress: number | null;
};

export function milestoneRows(impliedCap: number | null, emitted: number | null): Milestone[] {
  return MARKET_CAP_MILESTONES.map((cap) => ({
    cap,
    price: emitted !== null && emitted > 0 ? cap / emitted : null,
    progress: impliedCap !== null && impliedCap >= 0 ? impliedCap / cap : null,
  }));
}

export type SellWall = {
  liftPct: number;
  usdt: number | null;
};

const LIFTS = [0.1, 0.25, 0.5, 1] as const;

/** USDT required to buy every visible ask at or under reference × (1 + lift). Null when the visible book does not reach that price. */
export function sellWall(asksIn: Level[], reference: number | null): SellWall[] {
  const asks = asksIn
    .filter((level) => level.price > 0 && level.amount > 0 && Number.isFinite(level.price) && Number.isFinite(level.amount))
    .sort((left, right) => left.price - right.price);
  const top = asks[asks.length - 1];
  return LIFTS.map((lift) => {
    if (reference === null || !(reference > 0) || !top) return { liftPct: lift * 100, usdt: null };
    const ceiling = reference * (1 + lift);
    if (top.price < ceiling) return { liftPct: lift * 100, usdt: null };
    let usdt = 0;
    for (const level of asks) {
      if (level.price > ceiling) break;
      usdt += level.amount * level.price;
    }
    return { liftPct: lift * 100, usdt };
  });
}
