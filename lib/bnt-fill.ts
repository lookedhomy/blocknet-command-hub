export type AskLevel = {
  price: number;
  amount: number;
};

export type FillResult = {
  bnt: number;
  usdtSpent: number;
  unfilledUsdt: number;
  averagePrice: number | null;
  bestAsk: number | null;
  impactPct: number | null;
};

export function fillAsks(asksIn: AskLevel[], usdt: number): FillResult | null {
  if (!(usdt > 0) || !Number.isFinite(usdt)) return null;
  const asks = asksIn
    .filter((level) => level.price > 0 && level.amount > 0 && Number.isFinite(level.price) && Number.isFinite(level.amount))
    .sort((a, b) => a.price - b.price);
  const best = asks[0];
  if (!best) {
    return { bnt: 0, usdtSpent: 0, unfilledUsdt: usdt, averagePrice: null, bestAsk: null, impactPct: null };
  }
  let left = usdt;
  let bnt = 0;
  for (const level of asks) {
    if (left <= 1e-12) break;
    const levelQuote = level.amount * level.price;
    const take = Math.min(left, levelQuote);
    bnt += take / level.price;
    left -= take;
  }
  const spent = usdt - left;
  const average = bnt > 0 ? spent / bnt : null;
  const impact = average === null ? null : ((average - best.price) / best.price) * 100;
  return {
    bnt,
    usdtSpent: spent,
    unfilledUsdt: left,
    averagePrice: average,
    bestAsk: best.price,
    impactPct: impact,
  };
}
