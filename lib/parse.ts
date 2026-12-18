import type { Candle, ChainBlock, CurrencyInfo, Level, NodeData, PoolData, Trade } from "@/lib/types";

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} was not an object`);
  }
  return value as Record<string, unknown>;
}

function asFinite(value: unknown, label: string): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number)) throw new Error(`${label} was not a number`);
  return number;
}

function maybeNum(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(number) ? number : null;
}

function maybeBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  return null;
}

export function toMs(value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error("timestamp was not positive");
  if (value > 1e14) throw new Error("timestamp was too large");
  if (value > 1e12) return value;
  return value * 1000;
}

export type TickerQuote = {
  price: number;
  open: number;
  high: number;
  low: number;
  changePct: number;
  volumeBase: number;
  volumeQuote: number;
  at: number;
};

export function parseTicker(value: unknown): TickerQuote {
  const root = asRecord(value, "ticker");
  const ticker = asRecord(root.ticker, "ticker body");
  const price = asFinite(ticker.last, "last price");
  if (price <= 0) throw new Error("last price was not positive");
  if (typeof ticker.price_change_percent !== "string") throw new Error("price change was missing");
  const match = ticker.price_change_percent.trim().match(/^([+-]?\d+(?:\.\d+)?)%$/);
  const captured = match?.[1];
  if (!captured) throw new Error("price change was not a percent");
  const volumeBase = asFinite(ticker.amount, "base volume");
  const volumeQuote = asFinite(ticker.volume, "quote volume");
  if (volumeBase < 0 || volumeQuote < 0) throw new Error("volume was negative");
  return {
    price,
    open: asFinite(ticker.open, "open"),
    high: asFinite(ticker.high, "high"),
    low: asFinite(ticker.low, "low"),
    changePct: Number(captured),
    volumeBase,
    volumeQuote,
    at: toMs(asFinite(ticker.at ?? root.at, "ticker time")),
  };
}

function parseLevel(row: unknown): Level | null {
  if (!Array.isArray(row) || row.length < 2) return null;
  const price = asFinite(row[0], "price");
  const amount = asFinite(row[1], "amount");
  if (price <= 0 || amount < 0) return null;
  return { price, amount };
}

export function parseDepth(value: unknown): { bids: Level[]; asks: Level[] } {
  const root = asRecord(value, "depth");
  if (!Array.isArray(root.bids) || !Array.isArray(root.asks)) throw new Error("depth book was missing");
  const bids: Level[] = [];
  const asks: Level[] = [];
  for (const row of root.bids) {
    const level = parseLevel(row);
    if (level) bids.push(level);
  }
  for (const row of root.asks) {
    const level = parseLevel(row);
    if (level) asks.push(level);
  }
  return { bids: bids.slice(0, 50), asks: asks.slice(0, 50) };
}

export function parseTrades(value: unknown): Trade[] {
  if (!Array.isArray(value)) throw new Error("trades were not a list");
  const trades: Trade[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const side = record.taker_type === "buy" || record.taker_type === "sell" ? record.taker_type : null;
    if (!side) continue;
    try {
      const price = asFinite(record.price, "price");
      const amount = asFinite(record.amount, "amount");
      const total = asFinite(record.total, "total");
      if (price <= 0 || amount < 0 || total < 0) continue;
      trades.push({
        id: asFinite(record.id, "id"),
        price,
        amount,
        total,
        side,
        time: toMs(asFinite(record.created_at, "time")),
      });
    } catch {
      continue;
    }
  }
  trades.sort((a, b) => b.time - a.time || b.id - a.id);
  return trades.slice(0, 40);
}

export function parseCandles(value: unknown): Candle[] {
  if (!Array.isArray(value)) throw new Error("candles were not a list");
  const candles: Candle[] = [];
  for (const row of value) {
    if (!Array.isArray(row) || row.length < 6) continue;
    try {
      const time = toMs(asFinite(row[0], "time"));
      const open = asFinite(row[1], "open");
      const high = asFinite(row[2], "high");
      const low = asFinite(row[3], "low");
      const close = asFinite(row[4], "close");
      const volume = asFinite(row[5], "volume");
      if (close <= 0 || volume < 0) continue;
      candles.push({ time, open, high, low, close, volume });
    } catch {
      continue;
    }
  }
  candles.sort((a, b) => a.time - b.time);
  return candles.slice(-90);
}

export function parseCurrency(value: unknown): CurrencyInfo | null {
  try {
    const root = asRecord(value, "currency");
    const networks = Array.isArray(root.networks) ? root.networks : [];
    const first = networks[0];
    const net = first && typeof first === "object" && !Array.isArray(first) ? (first as Record<string, unknown>) : null;
    return {
      name: typeof root.name === "string" && root.name.trim() ? root.name : "Blocknet",
      status: typeof root.status === "string" ? root.status : "unknown",
      precision: asFinite(root.precision, "precision"),
      withdrawFee: net ? maybeNum(net.withdraw_fee) : null,
      minDeposit: net ? maybeNum(net.min_deposit_amount) : null,
      minWithdraw: net ? maybeNum(net.min_withdraw_amount) : null,
      minConfirmations: net ? maybeNum(net.min_confirmations) : null,
      depositEnabled: net ? maybeBool(net.deposit_enabled) : null,
      withdrawEnabled: net ? maybeBool(net.withdraw_enabled) : null,
    };
  } catch {
    return null;
  }
}

export function parsePoolStats(value: unknown): Omit<PoolData, "feePct" | "stratumPort" | "minPayout" | "memoMinPayout" | "payoutMemos"> {
  const root = asRecord(value, "pool stats");
  const pool = asRecord(root.pool, "pool");
  const chain = asRecord(root.chain, "chain");
  const hashrate = asFinite(pool.hashrate, "pool hashrate");
  const networkHashrate = asFinite(chain.network_hashrate, "network hashrate");
  const miners = asFinite(pool.miners, "miners");
  if (hashrate < 0 || networkHashrate <= 0 || miners < 0) throw new Error("pool hashrate was unusable");
  return {
    miners,
    hashrate,
    effectiveHashrate: maybeNum(pool.effective_hashrate),
    networkHashrate,
    jobHeight: maybeNum(chain.current_job_height),
    blocksFound: maybeNum(pool.blocks_found),
    orphanRatePct: maybeNum(pool.orphan_rate_pct),
    yieldEfficiencyPct: maybeNum(pool.block_yield_efficiency_pct),
  };
}

export function parsePoolInfo(value: unknown): Pick<PoolData, "feePct" | "stratumPort" | "minPayout" | "memoMinPayout" | "payoutMemos"> {
  const root = asRecord(value, "pool info");
  return {
    feePct: maybeNum(root.pool_fee_pct),
    stratumPort: maybeNum(root.stratum_port),
    minPayout: maybeNum(root.min_payout_amount),
    memoMinPayout: maybeNum(root.memo_min_payout_amount),
    payoutMemos: maybeBool(root.payout_memos_enabled),
  };
}

export function parseNodes(value: unknown): NodeData {
  const root = asRecord(value, "node map");
  const active = asFinite(root.current_nodes, "active nodes");
  const recent = asFinite(root.recent_nodes, "recent nodes");
  const countries = asFinite(root.countries, "countries");
  if (active < 0 || recent < 0 || countries < 0) throw new Error("node counts were negative");
  const crawled = maybeNum(root.last_crawl);
  return {
    active,
    recent,
    countries,
    total: maybeNum(root.total_nodes),
    lastCrawl: crawled === null ? null : toMs(crawled),
    cacheHours: maybeNum(root.cache_hours),
  };
}

function cardValue(html: string, label: string): string | null {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = html.match(new RegExp(`<div class="k">${escaped}</div>\\s*<div class="big"[^>]*>\\s*([0-9][0-9,.]*)`, "i"));
  return match?.[1] ?? null;
}

function numFromText(raw: string | null): number | null {
  if (!raw) return null;
  const number = Number(raw.replace(/,/g, ""));
  return Number.isFinite(number) ? number : null;
}

export type ExplorerStats = {
  height: number;
  hashrate: number | null;
  difficulty: number | null;
  averageBlockTime: number | null;
  peers: number | null;
  emitted: number | null;
  progressPct: number | null;
};

export function parseExplorerStats(html: string): ExplorerStats {
  const idHeight = html.match(/id="stat-height">\s*([\d,]+)/);
  const scriptHeight = html.match(/BN_STATS=\s*\{[\s\S]*?\bheight:\s*(\d+)/);
  const fromCard = numFromText(idHeight?.[1] ?? null);
  const fromScript = scriptHeight?.[1] ? Number(scriptHeight[1]) : null;
  const scriptOk = fromScript !== null && Number.isInteger(fromScript) ? fromScript : null;
  if (fromCard !== null && scriptOk !== null && Math.abs(fromCard - scriptOk) > 20) {
    throw new Error("explorer height sources disagreed");
  }
  const height = fromCard !== null && scriptOk !== null ? Math.max(fromCard, scriptOk) : (fromCard ?? scriptOk);
  if (height === null || !Number.isInteger(height) || height < 0) {
    throw new Error("explorer stats did not include a block height");
  }
  const difficultyText = html.match(/id="stat-difficulty">\s*([\d,]+)/)?.[1] ?? cardValue(html, "difficulty");
  return {
    height,
    hashrate: numFromText(cardValue(html, "hashrate")),
    difficulty: numFromText(difficultyText),
    averageBlockTime: numFromText(cardValue(html, "avg block time")),
    peers: numFromText(cardValue(html, "peers")),
    emitted: numFromText(cardValue(html, "coins emitted")),
    progressPct: numFromText(cardValue(html, "emission progress")),
  };
}

export function parseBlock(value: unknown, expectedHeight: number): ChainBlock {
  const row = asRecord(value, "block");
  const height = asFinite(row.height, "block height");
  if (height !== expectedHeight) throw new Error("block height did not match the requested tip");
  const rewardAtomic = asFinite(row.reward, "reward");
  const feesAtomic = asFinite(row.fees, "fees");
  if (rewardAtomic <= 0 || feesAtomic < 0) throw new Error("block reward was unusable");
  const hash = typeof row.hash === "string" && /^[0-9a-fA-F]{64}$/.test(row.hash) ? row.hash : "";
  const txCount = Array.isArray(row.txs) ? row.txs.length : null;
  return {
    height,
    reward: rewardAtomic / 1e8,
    rewardAtomic: String(Math.round(rewardAtomic)),
    difficulty: asFinite(row.difficulty, "difficulty"),
    fees: feesAtomic / 1e8,
    inputs: asFinite(row.inputs, "inputs"),
    outputs: asFinite(row.outputs, "outputs"),
    timestamp: toMs(asFinite(row.timestamp, "timestamp")),
    hash,
    blockTime: maybeNum(row.block_time),
    confirmations: maybeNum(row.confirmations),
    txCount,
  };
}

export function blockTxHashes(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const txs = (value as { txs?: unknown }).txs;
  if (!Array.isArray(txs)) return [];
  const hashes: string[] = [];
  for (const item of txs) {
    const hash = Array.isArray(item) ? item[0] : null;
    if (typeof hash === "string" && /^[0-9a-fA-F]{64}$/.test(hash)) hashes.push(hash);
    if (hashes.length === 4) break;
  }
  return hashes;
}
