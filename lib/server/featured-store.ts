import { sql } from "@/lib/server/db";

export async function saveFeaturedOrder(input: {
  tier: string;
  chain: string;
  payer: string;
  tx: string;
  tokenChain: string;
  tokenAddress: string;
  projectName: string;
}): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `insert into featured_orders (tier, chain, payer, tx, token_chain, token_address, project_name)
     values ($1,$2,$3,$4,$5,$6,$7)
     on conflict (chain, tx) do nothing
     returning id`,
    [input.tier, input.chain, input.payer, input.tx, input.tokenChain, input.tokenAddress, input.projectName],
  );
  return rows.length > 0;
}
