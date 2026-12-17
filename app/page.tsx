import { Hub } from "@/components/Hub";
import { loadOverview } from "@/lib/server/overview";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function Page() {
  const overview = await loadOverview();
  return <Hub initial={overview} />;
}
