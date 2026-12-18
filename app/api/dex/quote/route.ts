import { QuoteBusyError, quoteDex } from "@/lib/server/dex-quote";
import { QUOTE_LIMIT, RATE_WINDOW_MS, clientAddress, slidingWindow } from "@/lib/server/rate-limit";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function one(params: URLSearchParams, key: string): string | null {
  const value = params.get(key);
  if (!value || value.length > 120) return null;
  return value;
}

export async function GET(request: Request): Promise<NextResponse> {
  const limit = slidingWindow(`quote:${clientAddress(request.headers)}`, QUOTE_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "too many quote requests" },
      { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(limit.retryAfterSec) } },
    );
  }
  const params = new URL(request.url).searchParams;
  const fromId = one(params, "from");
  const toId = one(params, "to");
  const amount = one(params, "amount");
  if (!fromId || !toId || !amount) {
    return NextResponse.json({ ok: false, error: "from, to, and amount are required" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const quote = await quoteDex({
      fromId,
      toId,
      amount,
      taker: one(params, "taker"),
      dest: one(params, "dest"),
      env: process.env,
    });
    return NextResponse.json({ ok: true, quote }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 180) : "quote failed";
    const status = error instanceof QuoteBusyError ? 429 : 502;
    return NextResponse.json({ ok: false, error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
