import { sql } from "@/lib/server/db";
import { isCategory, isListingChain, type Category, type SafetyReport, type StoredListing } from "@/lib/listings/model";

type Row = {
  chain: string;
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  supply: string | null;
  category: string;
  description: string;
  website: string;
  safety: string;
  listed_by: string;
  boosted: boolean;
  created_at: string | Date;
};

function report(raw: string): SafetyReport {
  try {
    const parsed = JSON.parse(raw) as SafetyReport;
    if (!parsed || !Array.isArray(parsed.checks) || !Array.isArray(parsed.warnings)) {
      return { checks: [], warnings: ["The stored safety report could not be read."], nameSource: "lister" };
    }
    return parsed;
  } catch {
    return { checks: [], warnings: ["The stored safety report could not be read."], nameSource: "lister" };
  }
}

function toListing(row: Row): StoredListing | null {
  if (!isListingChain(row.chain) || !isCategory(row.category)) return null;
  const created = row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at);
  return {
    chain: row.chain,
    address: row.address,
    name: row.name,
    symbol: row.symbol,
    decimals: row.decimals,
    supply: row.supply,
    category: row.category,
    description: row.description,
    website: row.website,
    safety: report(row.safety),
    listedBy: row.listed_by,
    boosted: Boolean(row.boosted),
    createdAt: created,
  };
}

export async function countListings(): Promise<number> {
  const rows = await sql<{ total: number | string }>("select count(*)::int as total from listings");
  const total = rows[0]?.total;
  const parsed = typeof total === "number" ? total : typeof total === "string" ? Number(total) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 0) throw new Error("the listing count could not be read");
  return parsed;
}

export async function listListings(): Promise<StoredListing[]> {
  const rows = await sql<Row>("select chain, address, name, symbol, decimals, supply, category, description, website, safety, listed_by, boosted, created_at from listings order by boosted desc, created_at desc limit 500");
  return rows.flatMap((row) => {
    const listing = toListing(row);
    return listing ? [listing] : [];
  });
}

export async function getListing(chain: string, address: string): Promise<StoredListing | null> {
  const rows = await sql<Row>("select chain, address, name, symbol, decimals, supply, category, description, website, safety, listed_by, boosted, created_at from listings where chain = $1 and address = $2", [chain, address]);
  const row = rows[0];
  return row ? toListing(row) : null;
}

export async function saveListing(input: {
  chain: string;
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  supply: string | null;
  category: Category;
  description: string;
  website: string;
  safety: SafetyReport;
  listedBy: string;
  boosted: boolean;
}): Promise<"created" | "exists"> {
  const rows = await sql<{ address: string }>(
    `insert into listings (chain, address, name, symbol, decimals, supply, category, description, website, safety, listed_by, boosted)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     on conflict (chain, address) do nothing
     returning address`,
    [
      input.chain,
      input.address,
      input.name,
      input.symbol,
      input.decimals,
      input.supply,
      input.category,
      input.description,
      input.website,
      JSON.stringify(input.safety),
      input.listedBy,
      input.boosted,
    ],
  );
  return rows.length > 0 ? "created" : "exists";
}

export async function claimBlankListing(input: {
  chain: string;
  address: string;
  category: Category;
  description: string;
  website: string;
  listedBy: string;
}): Promise<boolean> {
  const rows = await sql<{ address: string }>(
    `update listings
     set category = $3, description = $4, website = $5, listed_by = $6
     where chain = $1 and address = $2
       and listed_by = ''
       and description = ''
       and website = ''
     returning address`,
    [input.chain, input.address, input.category, input.description, input.website, input.listedBy],
  );
  return rows.length > 0;
}

export async function markListingBoosted(chain: string, address: string): Promise<void> {
  await sql("update listings set boosted = true where chain = $1 and address = $2", [chain, address]);
}
