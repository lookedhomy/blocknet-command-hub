import { listingBookFull, LISTING_CAP } from "@/lib/chain-monitor";
import { paymentBoosts, inspectToken } from "@/lib/server/token-read";
import { claimBlankListing, countListings, getListing, listListings, markListingBoosted, saveListing } from "@/lib/server/listings-store";
import { claimPayment } from "@/lib/server/payments";
import { signatureMatches } from "@/lib/server/wallet-proof";
import { gate } from "@/lib/server/gate";
import { LIST_LIMIT } from "@/lib/server/rate-limit";
import { normalizePaymentTx } from "@/lib/payments";
import { listingProofMessage, paymentProofMessage } from "@/lib/wallet-proof";
import { httpsUrl, isCategory, isListingChain, normalizeAddress, optionalText, tokenName, tokenSymbol } from "@/lib/listings/model";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function GET(request: Request): Promise<NextResponse> {
  const limited = gate(request, "listings-read", 60);
  if (limited) return limited;
  try {
    const url = new URL(request.url);
    const chain = url.searchParams.get("chain") ?? "";
    const rawAddress = url.searchParams.get("address") ?? "";
    if (chain || rawAddress) {
      if (!isListingChain(chain)) return NextResponse.json({ ok: false, error: "that chain is not listed" }, { status: 400 });
      const address = normalizeAddress(chain, rawAddress);
      if (!address) return NextResponse.json({ ok: false, error: "that address was rejected" }, { status: 400 });
      const listing = await getListing(chain, address);
      return NextResponse.json({ ok: true, listing }, { headers: { "Cache-Control": "no-store" } });
    }
    const listings = await listListings();
    const total = await countListings();
    return NextResponse.json({ ok: true, listings, total, cap: LISTING_CAP }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 180) : "listings failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const limited = gate(request, "listings-write", LIST_LIMIT);
  if (limited) return limited;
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
  const listerSignature = typeof row?.listerSignature === "string" ? row.listerSignature.trim() : "";
  const paymentSignature = typeof row?.paymentSignature === "string" ? row.paymentSignature.trim() : "";
  try {
    const facts = await inspectToken(chain, address, {
      name: tokenName(row?.name),
      symbol: tokenSymbol(row?.symbol),
    });
    if (!facts.found) return NextResponse.json({ ok: false, error: "no token was found at that address" }, { status: 400 });
    const existing = await getListing(chain, address);
    const filled = Boolean(existing && (existing.listedBy || existing.description || existing.website));
    if (filled) {
      return NextResponse.json({ ok: false, error: "that token is already listed", listing: existing }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (!existing && listingBookFull(await countListings())) {
      return NextResponse.json({ ok: false, error: `the community listing book is full at ${LISTING_CAP}. This token was not saved.` }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const textNeedsSignature = description !== "" || website !== "" || category !== "Other" || listedBy !== "";
    let attributed = "";
    let boosted = false;
    if (paymentTx) {
      const tx = normalizePaymentTx(chain, paymentTx);
      if (!tx || !listedBy) return NextResponse.json({ ok: false, error: "a wallet signature is required before a payment can name a payer" }, { status: 400 });
      const signed = await signatureMatches(chain, listedBy, paymentProofMessage({
        chain,
        payer: listedBy,
        tx,
        tier: "boost",
        tokenChain: chain,
        token: address,
        project: "",
        category,
        description,
        website,
      }), paymentSignature);
      if (!signed) return NextResponse.json({ ok: false, error: "the wallet signature does not match the paying address" }, { status: 400 });
      attributed = listedBy;
      if (await paymentBoosts(chain, tx, listedBy)) {
        const claimed = await claimPayment(chain, tx, "boost");
        if (!claimed) return NextResponse.json({ ok: false, error: "that transaction was already used" }, { status: 409, headers: { "Cache-Control": "no-store" } });
        boosted = true;
      }
    } else if (textNeedsSignature) {
      if (!listedBy) return NextResponse.json({ ok: false, error: "a wallet signature is required before a category, description, or website can be saved" }, { status: 400 });
      const signed = await signatureMatches(chain, listedBy, listingProofMessage({ chain, token: address, lister: listedBy, category, description, website }), listerSignature);
      if (!signed) return NextResponse.json({ ok: false, error: "the wallet signature does not match this listing" }, { status: 400 });
      attributed = listedBy;
    }
    const storedCategory = attributed ? category : "Other";
    const storedDescription = attributed ? description : "";
    const storedWebsite = attributed ? website : "";
    if (existing) {
      const claimed = attributed ? await claimBlankListing({ chain, address, category: storedCategory, description: storedDescription, website: storedWebsite, listedBy: attributed }) : false;
      if (!claimed) {
        const listing = await getListing(chain, address);
        return NextResponse.json({ ok: false, error: "that token is already listed", listing }, { status: 409, headers: { "Cache-Control": "no-store" } });
      }
      if (boosted) await markListingBoosted(chain, address);
      return NextResponse.json({ ok: true, boosted, path: `/token/${chain}/${address}`, token: facts });
    }
    const saved = await saveListing({
      chain,
      address,
      name: facts.name,
      symbol: facts.symbol,
      decimals: facts.decimals,
      supply: facts.supply,
      category: storedCategory,
      description: storedDescription,
      website: storedWebsite,
      safety: facts.safety,
      listedBy: attributed,
      boosted,
    });
    if (saved === "exists") {
      if (boosted) await markListingBoosted(chain, address);
      const listing = await getListing(chain, address);
      return NextResponse.json({ ok: false, error: "that token is already listed", listing }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ ok: true, boosted, path: `/token/${chain}/${address}`, token: facts });
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 180) : "listing failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
