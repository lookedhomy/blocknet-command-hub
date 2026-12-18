import { publicForceFlag } from "@/lib/public-refresh";
import { gate } from "@/lib/server/gate";
import { loadNodes } from "@/lib/server/overview";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<NextResponse> {
  const limited = gate(request, "nodes");
  if (limited) return limited;
  const force = publicForceFlag(new URL(request.url).searchParams.get("refresh"));
  const body = await loadNodes(force);
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
