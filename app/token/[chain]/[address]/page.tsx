import { TokenScreen } from "@/components/TokenScreen";
import { isListingChain } from "@/lib/listings/model";
import { getListing } from "@/lib/server/listings-store";
import { loadOverview } from "@/lib/server/overview";
import { inspectToken } from "@/lib/server/token-read";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function TokenPage({ params }: { params: Promise<{ chain: string; address: string }> }) {
  const { chain, address } = await params;
  if (chain === "blocknet" && address.toLowerCase() === "bnt") {
    const overview = await loadOverview(false);
    return <TokenScreen model={{ kind: "bnt", market: overview.market.data }} />;
  }
  if (!isListingChain(chain)) notFound();
  try {
    const facts = await inspectToken(chain, address);
    const listing = await getListing(chain, facts.address);
    return <TokenScreen model={{ kind: "token", facts, listing }} />;
  } catch {
    notFound();
  }
}
