import { publicOrderBook } from "@/lib/server/public-markets";
import { gate } from "@/lib/server/gate";
import { MARKET_READ_LIMIT } from "@/lib/server/rate-limit";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  const limited = gate(request, "v1-orderbook", MARKET_READ_LIMIT);
  if (limited) return limited;
  const ticker = new URL(request.url).searchParams.get("ticker_id") ?? "";
  if (!/^[A-Za-z0-9_]{1,40}$/.test(ticker)) return NextResponse.json({ error: "ticker_id was rejected" }, { status: 400 });
  const book = await publicOrderBook(ticker);
  return NextResponse.json(book, { headers: { "Cache-Control": "public, max-age=15" } });
}
