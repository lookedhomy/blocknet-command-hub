import { derive } from "@/lib/derive";
import {
  blocksUntilNextStep,
  blockRewardBnt,
  emittedSupplyBnt,
  monthIndex,
  TARGET_SUPPLY,
} from "@/lib/emission";
import { summarizeBook } from "@/lib/market-math";
import {
  parseBlock,
  parseCandles,
  parseCurrency,
  parseDepth,
  parseExplorerStats,
  parseNodes,
  parsePoolInfo,
  parsePoolStats,
  parseTicker,
  parseTrades,
} from "@/lib/parse";
import { readBlock, readJson, readText, URLS } from "@/lib/server/upstream";
import type {
  ChainData,
  Feed,
  FeedStatus,
  MarketData,
  NodeData,
  Overview,
  PoolData,
  Via,
} from "@/lib/types";

type SourceHit = {
  value: unknown;
  fetchedAt: number | null;
  via: Via | null;
  stale: boolean;
  error: string | null;
};

function statusOf(hit: { value: unknown; stale: boolean }): FeedStatus {
  if (hit.value === null) return "unavailable";
  return hit.stale ? "stale" : "live";
}

function feed<T>(hit: SourceHit, data: T | null, warning: string | null): Feed<T> {
  return {
    status: data === null ? "unavailable" : statusOf(hit),
    fetchedAt: hit.fetchedAt,
    via: hit.via,
    error: hit.error,
    warning,
    data,
  };
}

function emptyMarket(): MarketData {
  return {
    price: null,
    open: null,
    high: null,
    low: null,
    changePct: null,
    volumeBase: null,
    volumeQuote: null,
    quotedAt: null,
    bestBid: null,
    bestAsk: null,
    mid: null,
    spreadPct: null,
    bids: [],
    asks: [],
    bands: [],
    trades: [],
    candles: [],
    currency: null,
  };
}

export async function loadMarket(force: boolean): Promise<Feed<MarketData>> {
  const [tickerHit, depthHit, tradeHit, klineHit, currencyHit] = await Promise.all([
    readJson(URLS.ticker, force),
    readJson(URLS.depth, force),
    readJson(URLS.trades, force),
    readJson(URLS.kline, force),
    readJson(URLS.currency, force),
  ]);

  const market = emptyMarket();
  const warnings: string[] = [];
  let via: Via | null = tickerHit.via;
  let fetchedAt = tickerHit.fetchedAt;
  let error = tickerHit.error;
  let tickerOk = false;

  if (tickerHit.value !== null) {
    try {
      const quote = parseTicker(tickerHit.value);
      market.price = quote.price;
      market.open = quote.open;
      market.high = quote.high;
      market.low = quote.low;
      market.changePct = quote.changePct;
      market.volumeBase = quote.volumeBase;
      market.volumeQuote = quote.volumeQuote;
      market.quotedAt = quote.at;
      tickerOk = true;
    } catch (err) {
      error = err instanceof Error ? err.message : "ticker parse failed";
      warnings.push(error);
    }
  }

  if (depthHit.value !== null) {
    try {
      const depth = parseDepth(depthHit.value);
      const summary = summarizeBook(depth.bids, depth.asks);
      if (summary) {
        market.bestBid = summary.bestBid;
        market.bestAsk = summary.bestAsk;
        market.mid = summary.mid;
        market.spreadPct = summary.spreadPct;
        market.bids = summary.bids;
        market.asks = summary.asks;
        market.bands = summary.bands;
      } else {
        warnings.push("order book had no usable levels");
      }
    } catch (err) {
      warnings.push(err instanceof Error ? err.message : "depth parse failed");
    }
  } else if (depthHit.error) {
    warnings.push(depthHit.error);
  }

  if (tradeHit.value !== null) {
    try {
      market.trades = parseTrades(tradeHit.value);
      if (market.trades.length === 0) warnings.push("recent trades list was empty");
    } catch (err) {
      warnings.push(err instanceof Error ? err.message : "trades parse failed");
    }
  } else if (tradeHit.error) {
    warnings.push(tradeHit.error);
  }

  if (klineHit.value !== null) {
    try {
      market.candles = parseCandles(klineHit.value);
      if (market.candles.length === 0) warnings.push("k-line returned no candles");
    } catch (err) {
      warnings.push(err instanceof Error ? err.message : "k-line parse failed");
    }
  } else if (klineHit.error) {
    warnings.push(klineHit.error);
  }

  if (currencyHit.value !== null) {
    market.currency = parseCurrency(currencyHit.value);
  }

  const hasAnything = market.price !== null || market.bids.length > 0 || market.candles.length > 0;
  if (!hasAnything) {
    return {
      status: "unavailable",
      fetchedAt: null,
      via: null,
      error: error ?? "SafeTrade is unavailable",
      warning: warnings.filter((item) => item !== error).join("; ") || null,
      data: null,
    };
  }

  let status: FeedStatus;
  if (tickerOk) {
    status = tickerHit.stale ? "stale" : "live";
  } else {
    const depthOk = market.bids.length > 0;
    const candleOk = market.candles.length > 0;
    const pieceStale = (depthOk ? depthHit.stale : false) || (candleOk ? klineHit.stale : false);
    status = pieceStale ? "stale" : "live";
    fetchedAt = depthHit.fetchedAt ?? klineHit.fetchedAt;
    via = depthHit.via ?? klineHit.via;
  }

  return {
    status,
    fetchedAt,
    via,
    error,
    warning: warnings.length > 0 ? warnings.join("; ") : null,
    data: market,
  };
}

export async function loadPool(force: boolean): Promise<Feed<PoolData>> {
  const [statsHit, infoHit] = await Promise.all([readJson(URLS.poolStats, force), readJson(URLS.poolInfo, force)]);
  if (statsHit.value === null) return feed<PoolData>(statsHit, null, infoHit.error);
  try {
    const stats = parsePoolStats(statsHit.value);
    let warning: string | null = null;
    let info = {
      feePct: null as number | null,
      stratumPort: null as number | null,
      minPayout: null as number | null,
      memoMinPayout: null as number | null,
      payoutMemos: null as boolean | null,
    };
    if (infoHit.value !== null) {
      try {
        info = parsePoolInfo(infoHit.value);
      } catch (err) {
        warning = err instanceof Error ? err.message : "pool info parse failed";
      }
    } else if (infoHit.error) {
      warning = infoHit.error;
    }
    return feed(statsHit, { ...stats, ...info }, warning);
  } catch (err) {
    return {
      status: "unavailable",
      fetchedAt: null,
      via: null,
      error: err instanceof Error ? err.message : "pool parse failed",
      warning: null,
      data: null,
    };
  }
}

export async function loadNodes(force: boolean): Promise<Feed<NodeData>> {
  const hit = await readJson(URLS.nodes, force);
  if (hit.value === null) return feed<NodeData>(hit, null, null);
  try {
    return feed(hit, parseNodes(hit.value), null);
  } catch (err) {
    return {
      status: "unavailable",
      fetchedAt: null,
      via: null,
      error: err instanceof Error ? err.message : "node map parse failed",
      warning: null,
      data: null,
    };
  }
}

async function loadChainBlock(height: number, force: boolean): Promise<ChainData["block"]> {
  const primary = await readBlock(height, force);
  if (primary.value !== null) {
    try {
      return parseBlock(primary.value, height);
    } catch {
      return null;
    }
  }
  if (height <= 0) return null;
  const previous = await readBlock(height - 1, force);
  if (previous.value === null) return null;
  try {
    return parseBlock(previous.value, height - 1);
  } catch {
    return null;
  }
}

export async function loadChain(force: boolean): Promise<Feed<ChainData>> {
  const hit = await readText(URLS.explorerStats, force);
  if (hit.value === null) return feed<ChainData>(hit, null, null);
  try {
    const stats = parseExplorerStats(hit.value);
    const block = await loadChainBlock(stats.height, force);
    const emitted = emittedSupplyBnt(stats.height);
    const formulaReward = blockRewardBnt(stats.height);
    const rewardAgrees = block ? Math.abs(block.reward - formulaReward) < 0.001 : null;
    const warning =
      block === null
        ? "latest block payload was unavailable; reward shown from the emission formula"
        : rewardAgrees === false
          ? "block reward and miner.go formula differ"
          : null;
    const data: ChainData = {
      height: stats.height,
      hashrate: stats.hashrate,
      difficulty: stats.difficulty,
      averageBlockTime: stats.averageBlockTime,
      peers: stats.peers,
      explorerEmitted: stats.emitted,
      explorerProgressPct: stats.progressPct,
      emitted,
      emittedPctOfTarget: (emitted / TARGET_SUPPLY) * 100,
      monthIndex: monthIndex(stats.height),
      blocksUntilStep: blocksUntilNextStep(stats.height),
      formulaReward,
      block,
      rewardAgrees,
    };
    return feed(hit, data, warning);
  } catch (err) {
    return {
      status: "unavailable",
      fetchedAt: null,
      via: null,
      error: err instanceof Error ? err.message : "explorer parse failed",
      warning: null,
      data: null,
    };
  }
}

export async function loadOverview(force = false): Promise<Overview> {
  const [market, pool, nodes, chain] = await Promise.all([
    loadMarket(force),
    loadPool(force),
    loadNodes(force),
    loadChain(force),
  ]);
  return {
    generatedAt: Date.now(),
    market,
    pool,
    nodes,
    chain,
    derived: derive({
      market: market.data,
      pool: pool.data,
      chain: chain.data,
      chainFetchedAt: chain.fetchedAt,
    }),
  };
}
