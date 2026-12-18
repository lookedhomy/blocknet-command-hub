export type Via = "direct" | "relay";

export type FeedStatus = "live" | "stale" | "unavailable";

export type Feed<T> = {
  status: FeedStatus;
  fetchedAt: number | null;
  via: Via | null;
  error: string | null;
  warning: string | null;
  data: T | null;
};

export type Level = {
  price: number;
  amount: number;
};

export type LiquidityBand = {
  pct: number;
  bidBase: number;
  askBase: number;
  bidQuote: number;
  askQuote: number;
};

export type Trade = {
  id: number;
  price: number;
  amount: number;
  total: number;
  side: "buy" | "sell";
  time: number;
};

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type CurrencyInfo = {
  name: string;
  status: string;
  precision: number;
  withdrawFee: number | null;
  minDeposit: number | null;
  minWithdraw: number | null;
  minConfirmations: number | null;
  depositEnabled: boolean | null;
  withdrawEnabled: boolean | null;
};

export type MarketData = {
  price: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  changePct: number | null;
  volumeBase: number | null;
  volumeQuote: number | null;
  quotedAt: number | null;
  bestBid: number | null;
  bestAsk: number | null;
  mid: number | null;
  spreadPct: number | null;
  bids: Level[];
  asks: Level[];
  bands: LiquidityBand[];
  trades: Trade[];
  candles: Candle[];
  currency: CurrencyInfo | null;
};

export type PoolData = {
  miners: number;
  hashrate: number;
  effectiveHashrate: number | null;
  networkHashrate: number;
  jobHeight: number | null;
  blocksFound: number | null;
  orphanRatePct: number | null;
  yieldEfficiencyPct: number | null;
  feePct: number | null;
  stratumPort: number | null;
  minPayout: number | null;
  memoMinPayout: number | null;
  payoutMemos: boolean | null;
};

export type NodeData = {
  active: number;
  recent: number;
  countries: number;
  total: number | null;
  lastCrawl: number | null;
  cacheHours: number | null;
};

export type ChainBlock = {
  height: number;
  reward: number;
  rewardAtomic: string;
  difficulty: number;
  fees: number;
  inputs: number;
  outputs: number;
  timestamp: number;
  hash: string;
  blockTime: number | null;
  confirmations: number | null;
  txCount: number | null;
};

export type ChainData = {
  height: number;
  hashrate: number | null;
  difficulty: number | null;
  averageBlockTime: number | null;
  peers: number | null;
  explorerEmitted: number | null;
  explorerProgressPct: number | null;
  emitted: number;
  emittedPctOfTarget: number;
  monthIndex: number;
  blocksUntilStep: number;
  formulaReward: number;
  block: ChainBlock | null;
  rewardAgrees: boolean | null;
};

export type Derived = {
  impliedMarketCap: number | null;
  dailyEmissionBnt: number | null;
  dailyEmissionUsd: number | null;
  blockReward: number | null;
  networkHashrate: number | null;
  poolSharePct: number | null;
  poolConcentrated: boolean | null;
  blocksPerDay: number;
  faradayHeight: number;
  blocksRemaining: number | null;
  faradayAt: number | null;
  migrationAt: number | null;
};

export type Overview = {
  generatedAt: number;
  market: Feed<MarketData>;
  pool: Feed<PoolData>;
  nodes: Feed<NodeData>;
  chain: Feed<ChainData>;
  derived: Derived;
};
