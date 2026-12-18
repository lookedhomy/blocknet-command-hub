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

export async function listListings(): Promise<StoredListing[]> {
  const rows = await sql<Row>("select chain, address, name, symbol, decimals, supply, category, description, website, safety, listed_by, boosted, created_at from listings order by boosted desc, created_at desc limit 200");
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
}): Promise<void> {
  await sql(
    `insert into listings (chain, address, name, symbol, decimals, supply, category, description, website, safety, listed_by, boosted)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     on conflict (chain, address) do update set
       name = case when $13 = 'lister' then listings.name else excluded.name end,
       symbol = case when $13 = 'lister' then listings.symbol else excluded.symbol end,
       decimals = coalesce(excluded.decimals, listings.decimals),
       supply = coalesce(excluded.supply, listings.supply),
       category = excluded.category,
       description = case when excluded.description = '' then listings.description else excluded.description end,
       website = case when excluded.website = '' then listings.website else excluded.website end,
       safety = excluded.safety,
       listed_by = case when excluded.listed_by = '' then listings.listed_by else excluded.listed_by end,
       boosted = listings.boosted or excluded.boosted`,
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
      input.safety.nameSource,
    ],
  );
}
