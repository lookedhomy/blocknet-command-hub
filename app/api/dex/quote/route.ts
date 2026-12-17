import { quoteDex } from "@/lib/server/dex-quote";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function one(params: URLSearchParams, key: string): string | null {
  const value = params.get(key);
  if (!value || value.length > 120) return null;
  return value;
}

export async function GET(request: Request): Promise<NextResponse> {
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
    return NextResponse.json({ ok: false, error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
