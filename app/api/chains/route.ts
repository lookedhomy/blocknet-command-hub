import { cached } from "@/lib/server/cache";
import { loadChainMonitor } from "@/lib/server/chain-monitor";
import { gate } from "@/lib/server/gate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  const limited = gate(request, "chains");
  if (limited) return limited;
  const hit = await cached("chain-monitor", false, async () => ({ value: await loadChainMonitor(), via: "direct" as const }));
  if (!hit.value) {
    return NextResponse.json({ ok: false, error: hit.error ?? "chain monitor failed" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ ok: true, fetchedAt: hit.fetchedAt, stale: hit.stale, ...hit.value }, { headers: { "Cache-Control": "no-store" } });
}
