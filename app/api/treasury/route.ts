import { cached } from "@/lib/server/cache";
import { gate } from "@/lib/server/gate";
import { loadTreasury, type TreasuryBalance } from "@/lib/server/treasury";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  const limited = gate(request, "treasury");
  if (limited) return limited;
  const hit = await cached<TreasuryBalance[]>("treasury", false, async () => ({ value: await loadTreasury(), via: "direct" }));
  if (!hit.value) {
    return NextResponse.json({ ok: false, error: hit.error ?? "treasury read failed" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({
    ok: true,
    fetchedAt: hit.fetchedAt,
    stale: hit.stale,
    balances: hit.value,
  }, { headers: { "Cache-Control": "no-store" } });
}
