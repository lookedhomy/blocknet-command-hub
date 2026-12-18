import { publicMarkets } from "@/lib/server/public-markets";
import { MARKET_READ_LIMIT, RATE_WINDOW_MS, clientAddress, slidingWindow } from "@/lib/server/rate-limit";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  const limit = slidingWindow(`markets:${clientAddress(request.headers)}`, MARKET_READ_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) return NextResponse.json({ error: "too many market reads" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } });
  const markets = await publicMarkets();
  return NextResponse.json(markets.tickers, { headers: { "Cache-Control": "public, max-age=30" } });
}
