import { listingBookFull, LISTING_CAP } from "@/lib/chain-monitor";
import { saveFeaturedOrder } from "@/lib/server/featured-store";
import { claimBlankListing, countListings, getListing, markListingBoosted, saveListing } from "@/lib/server/listings-store";
import { claimPayment } from "@/lib/server/payments";
import { signatureMatches } from "@/lib/server/wallet-proof";
import { gate } from "@/lib/server/gate";
import { paymentBoosts, inspectToken } from "@/lib/server/token-read";
import { FEATURED_EVM_WEI, FEATURED_SOL_LAMPORTS, KIT_EVM_WEI, KIT_SOL_LAMPORTS } from "@/lib/fees";
import { normalizePaymentTx } from "@/lib/payments";
import { paymentProofMessage } from "@/lib/wallet-proof";
import { isCategory, isListingChain, normalizeAddress, tokenName } from "@/lib/listings/model";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TIERS = {
  featured: { solLamports: FEATURED_SOL_LAMPORTS, evmWei: FEATURED_EVM_WEI },
  kit: { solLamports: KIT_SOL_LAMPORTS, evmWei: KIT_EVM_WEI },
} as const;

type TierName = keyof typeof TIERS;

function isTier(value: string): value is TierName {
  return value === "featured" || value === "kit";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function POST(request: Request): Promise<NextResponse> {
  const limited = gate(request, "listings-feature", 6);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "the payment body was not JSON" }, { status: 400 });
  }
  const row = asRecord(body);
  const tier = typeof row?.tier === "string" ? row.tier : "";
  const chain = typeof row?.chain === "string" ? row.chain : "";
  if (!isTier(tier) || !isListingChain(chain)) return NextResponse.json({ ok: false, error: "that tier or chain was rejected" }, { status: 400 });
  const payer = typeof row?.payer === "string" ? normalizeAddress(chain, row.payer) : null;
  const tx = typeof row?.tx === "string" ? normalizePaymentTx(chain, row.tx) : null;
  const projectName = tokenName(row?.projectName);
  const signature = typeof row?.signature === "string" ? row.signature.trim() : "";
  if (!payer || !tx || !projectName) return NextResponse.json({ ok: false, error: "payer, transaction, and project name are required" }, { status: 400 });
  const tokenChain = typeof row?.tokenChain === "string" && isListingChain(row.tokenChain) ? row.tokenChain : "";
  const tokenAddress = tokenChain && typeof row?.tokenAddress === "string" ? normalizeAddress(tokenChain, row.tokenAddress) : "";
  if (tokenChain && !tokenAddress) return NextResponse.json({ ok: false, error: "that token address was rejected" }, { status: 400 });
  const category = typeof row?.category === "string" && isCategory(row.category) ? row.category : "";
  const signed = await signatureMatches(chain, payer, paymentProofMessage({
    chain,
    payer,
    tx,
    tier,
    tokenChain,
    token: tokenAddress ?? "",
    project: projectName,
    category,
    description: "",
    website: "",
  }), signature);
  if (!signed) return NextResponse.json({ ok: false, error: "the wallet signature does not match the paying address" }, { status: 400 });
  if (tokenChain && tokenAddress) {
    const current = await getListing(tokenChain, tokenAddress);
    let total: number;
    try {
      total = current ? 0 : await countListings();
    } catch {
      return NextResponse.json({ ok: false, error: "the listing count could not be read" }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    if (!current && listingBookFull(total)) {
      return NextResponse.json({ ok: false, error: `the community listing book is full at ${LISTING_CAP}. The payment was not recorded.` }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
  }
  const paid = await paymentBoosts(chain, tx, payer, TIERS[tier]);
  if (!paid) return NextResponse.json({ ok: false, error: "the transaction did not pay this tier to the published wallet" }, { status: 400 });
  const claimed = await claimPayment(chain, tx, tier);
  if (!claimed) return NextResponse.json({ ok: false, error: "that transaction was already used" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  const saved = await saveFeaturedOrder({ tier, chain, payer, tx, tokenChain, tokenAddress: tokenAddress ?? "", projectName });
  if (!saved) return NextResponse.json({ ok: false, error: "that transaction was already used" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  let pinned = false;
  if (tokenChain && tokenAddress && category) {
    try {
      const facts = await inspectToken(tokenChain, tokenAddress, { name: projectName, symbol: null });
      if (facts.found) {
        const created = await saveListing({
          chain: tokenChain,
          address: facts.address,
          name: facts.name,
          symbol: facts.symbol,
          decimals: facts.decimals,
          supply: facts.supply,
          category,
          description: "",
          website: "",
          safety: facts.safety,
          listedBy: payer,
          boosted: true,
        });
        if (created === "exists") {
          await claimBlankListing({ chain: tokenChain, address: facts.address, category, description: "", website: "", listedBy: payer });
          await markListingBoosted(tokenChain, facts.address);
        }
        pinned = true;
      }
    } catch {
      pinned = false;
    }
  }
  return NextResponse.json({ ok: true, pinned, path: pinned && tokenChain && tokenAddress ? `/token/${tokenChain}/${tokenAddress}` : null });
}
