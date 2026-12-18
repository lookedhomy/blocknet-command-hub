create table if not exists featured_orders (
  id bigserial primary key,
  tier text not null,
  chain text not null,
  payer text not null,
  tx text not null,
  token_chain text not null default '',
  token_address text not null default '',
  project_name text not null,
  created_at timestamptz not null default now(),
  unique (chain, tx)
);
