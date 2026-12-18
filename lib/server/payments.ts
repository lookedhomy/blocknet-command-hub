import { sql } from "@/lib/server/db";

export type PaymentKind = "boost" | "featured" | "kit";

export async function claimPayment(chain: string, tx: string, kind: PaymentKind): Promise<boolean> {
  const rows = await sql<{ tx: string }>(
    `insert into payment_claims (chain, tx, kind)
     values ($1, $2, $3)
     on conflict (chain, tx) do nothing
     returning tx`,
    [chain, tx, kind],
  );
  return rows.length > 0;
}
