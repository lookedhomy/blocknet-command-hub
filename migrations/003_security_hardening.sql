-- Normalized payment identity for boost, featured, and launch-kit transfers.
-- EVM hashes are stored lowercase. Solana signatures are stored unchanged.
-- One transaction hash can be claimed once per chain.

create table if not exists payment_claims (
  chain text not null,
  tx text not null,
  kind text not null check (kind in ('boost', 'featured', 'kit')),
  created_at timestamptz not null default now(),
  primary key (chain, tx)
);

delete from featured_orders as newer
using featured_orders as older
where newer.chain = older.chain
  and newer.chain <> 'solana'
  and lower(newer.tx) = lower(older.tx)
  and newer.id > older.id;

update featured_orders
set tx = lower(tx)
where chain <> 'solana'
  and tx ~ '^0x[0-9a-fA-F]{64}$'
  and tx <> lower(tx);

insert into payment_claims (chain, tx, kind, created_at)
select chain, tx, tier, created_at
from featured_orders
where tier in ('boost', 'featured', 'kit')
on conflict (chain, tx) do nothing;
