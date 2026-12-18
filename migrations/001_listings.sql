create table if not exists listings (
  chain text not null,
  address text not null,
  name text not null,
  symbol text not null,
  decimals integer,
  supply text,
  category text not null,
  description text not null default '',
  website text not null default '',
  safety text not null,
  listed_by text not null default '',
  boosted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (chain, address)
);
