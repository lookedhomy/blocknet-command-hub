import { inspectToken } from "@/lib/server/token-read";
import { RATE_WINDOW_MS, VERIFY_LIMIT, clientAddress, slidingWindow } from "@/lib/server/rate-limit";
import { isListingChain, normalizeAddress, tokenName, tokenSymbol } from "@/lib/listings/model";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function POST(request: Request): Promise<NextResponse> {
  const limit = slidingWindow(`verify:${clientAddress(request.headers)}`, VERIFY_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) return NextResponse.json({ ok: false, error: "too many token checks" }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(limit.retryAfterSec) } });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "the check body was not JSON" }, { status: 400 });
  }
  const row = asRecord(body);
  const chain = typeof row?.chain === "string" ? row.chain : "";
  if (!isListingChain(chain)) return NextResponse.json({ ok: false, error: "that chain is not listed" }, { status: 400 });
  const address = typeof row?.address === "string" ? normalizeAddress(chain, row.address) : null;
  if (!address) return NextResponse.json({ ok: false, error: "that address was rejected" }, { status: 400 });
  try {
    const token = await inspectToken(chain, address, { name: tokenName(row?.name), symbol: tokenSymbol(row?.symbol) });
    return NextResponse.json({ ok: true, token }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 180) : "check failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
