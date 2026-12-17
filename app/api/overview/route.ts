import { publicForceFlag } from "@/lib/public-refresh";
import { loadOverview } from "@/lib/server/overview";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  const force = publicForceFlag(new URL(request.url).searchParams.get("refresh"));
  const body = await loadOverview(force);
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
