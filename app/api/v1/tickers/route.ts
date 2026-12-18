import { publicMarkets } from "@/lib/server/public-markets";
import { gate } from "@/lib/server/gate";
import { MARKET_READ_LIMIT } from "@/lib/server/rate-limit";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  const limited = gate(request, "v1-tickers", MARKET_READ_LIMIT);
  if (limited) return limited;
  const markets = await publicMarkets();
  return NextResponse.json(markets.tickers, { headers: { "Cache-Control": "public, max-age=30" } });
}
