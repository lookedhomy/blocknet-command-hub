import type { Level } from "@/lib/types";
import { listListings } from "@/lib/server/listings-store";
import { loadOverview } from "@/lib/server/overview";
import { cached } from "@/lib/server/cache";
import { readSpots } from "@/lib/server/token-read";

export type PublicTicker = {
  ticker_id: string;
  base_currency: string;
  target_currency: string;
  last_price: number;
  base_volume: number | null;
  target_volume: number | null;
  bid: number | null;
  ask: number | null;
  high: number | null;
  low: number | null;
};

export type PublicPair = {
  ticker_id: string;
  base_currency: string;
  target_currency: string;
  chain: string;
  address: string | null;
  category: string;
};

function levels(rows: Level[] | undefined): [number, number][] {
  return (rows ?? []).slice(0, 50).map((level) => [level.price, level.amount]);
}

async function buildMarkets(): Promise<{ pairs: PublicPair[]; tickers: PublicTicker[] }> {
  const overview = await loadOverview(false);
  const market = overview.market.data;
  const pairs: PublicPair[] = [{ ticker_id: "BNT_USDT", base_currency: "BNT", target_currency: "USDT", chain: "blocknet", address: null, category: "Privacy" }];
  const tickers: PublicTicker[] = [];
  if (market?.price !== null && market?.price !== undefined) {
    tickers.push({
      ticker_id: "BNT_USDT",
      base_currency: "BNT",
      target_currency: "USDT",
      last_price: market.price,
      base_volume: market.volumeBase,
      target_volume: market.volumeQuote,
      bid: market.bestBid,
      ask: market.bestAsk,
      high: market.high,
      low: market.low,
    });
  }
  const listings = await listListings();
  const spots = await readSpots(listings.map((listing) => listing.address));
  for (const listing of listings) {
    const spot = spots.get(listing.address);
    const target = spot?.quoteSymbol ?? "USD";
    const tail = listing.address.replace(/[^A-Za-z0-9]/g, "").slice(-4);
    const tickerId = `${listing.symbol}_${listing.chain}_${target}_${tail}`.slice(0, 40);
    pairs.push({ ticker_id: tickerId, base_currency: listing.symbol, target_currency: target, chain: listing.chain, address: listing.address, category: listing.category });
    if (spot?.priceUsd === null || spot?.priceUsd === undefined) continue;
    tickers.push({
      ticker_id: tickerId,
      base_currency: listing.symbol,
      target_currency: target,
      last_price: spot.priceUsd,
      base_volume: null,
      target_volume: spot.volume24h,
      bid: null,
      ask: null,
      high: null,
      low: null,
    });
  }
  return { pairs, tickers };
}

export async function publicMarkets(): Promise<{ pairs: PublicPair[]; tickers: PublicTicker[] }> {
  const hit = await cached("v1-markets", false, async () => ({ value: await buildMarkets(), via: "direct" as const }));
  if (!hit.value) return { pairs: [], tickers: [] };
  return hit.value as { pairs: PublicPair[]; tickers: PublicTicker[] };
}

export async function publicOrderBook(tickerId: string): Promise<{ ticker_id: string; bids: [number, number][]; asks: [number, number][] }> {
  if (tickerId !== "BNT_USDT") return { ticker_id: tickerId, bids: [], asks: [] };
  const overview = await loadOverview(false);
  return { ticker_id: tickerId, bids: levels(overview.market.data?.bids), asks: levels(overview.market.data?.asks) };
}
