import { paymentBoosts, inspectToken } from "@/lib/server/token-read";
import { listListings, saveListing } from "@/lib/server/listings-store";
import { LIST_LIMIT, RATE_WINDOW_MS, clientAddress, slidingWindow } from "@/lib/server/rate-limit";
import { httpsUrl, isCategory, isListingChain, normalizeAddress, optionalText, tokenName, tokenSymbol } from "@/lib/listings/model";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function GET(request: Request): Promise<NextResponse> {
  const limit = slidingWindow(`list:${clientAddress(request.headers)}`, 60, RATE_WINDOW_MS);
  if (!limit.allowed) return NextResponse.json({ ok: false, error: "too many listing reads" }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(limit.retryAfterSec) } });
  try {
    const listings = await listListings();
    return NextResponse.json({ ok: true, listings }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 180) : "listings failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const limit = slidingWindow(`list-write:${clientAddress(request.headers)}`, LIST_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) return NextResponse.json({ ok: false, error: "too many listing writes" }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(limit.retryAfterSec) } });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "the listing body was not JSON" }, { status: 400 });
  }
  const row = asRecord(body);
  const chain = typeof row?.chain === "string" ? row.chain : "";
  if (!isListingChain(chain)) return NextResponse.json({ ok: false, error: "that chain is not listed" }, { status: 400 });
  const address = typeof row?.address === "string" ? normalizeAddress(chain, row.address) : null;
  if (!address) return NextResponse.json({ ok: false, error: "that address was rejected" }, { status: 400 });
  const category = typeof row?.category === "string" && isCategory(row.category) ? row.category : null;
  if (!category) return NextResponse.json({ ok: false, error: "choose a category" }, { status: 400 });
  const description = optionalText(row?.description, 280);
  const website = httpsUrl(row?.website);
  if (description === null || website === null) return NextResponse.json({ ok: false, error: "the description or website was rejected" }, { status: 400 });
  const listedBy = typeof row?.listedBy === "string" && normalizeAddress(chain, row.listedBy) ? normalizeAddress(chain, row.listedBy) : "";
  const paymentTx = typeof row?.paymentTx === "string" ? row.paymentTx.trim() : "";
  try {
    const facts = await inspectToken(chain, address, {
      name: tokenName(row?.name),
      symbol: tokenSymbol(row?.symbol),
    });
    if (!facts.found) return NextResponse.json({ ok: false, error: "no token was found at that address" }, { status: 400 });
    const boosted = Boolean(paymentTx && listedBy && (await paymentBoosts(chain, paymentTx, listedBy)));
    await saveListing({
      chain,
      address,
      name: facts.name,
      symbol: facts.symbol,
      decimals: facts.decimals,
      supply: facts.supply,
      category,
      description,
      website,
      safety: facts.safety,
      listedBy: listedBy ?? "",
      boosted,
    });
    return NextResponse.json({ ok: true, boosted, path: `/token/${chain}/${address}`, token: facts });
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 180) : "listing failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
