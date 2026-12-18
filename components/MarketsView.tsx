"use client";

import { useEffect, useState } from "react";
import { FeaturedOffer } from "@/components/FeaturedOffer";
import { formatUsd } from "@/lib/format";
import { CATEGORIES, type ListingChain, type StoredListing } from "@/lib/listings/model";

const FILTERS = ["All", ...CATEGORIES] as const;
type Filter = (typeof FILTERS)[number];

function isListing(value: unknown): value is StoredListing {
  if (!value || typeof value !== "object") return false;
  const row = value as { chain?: unknown; address?: unknown; symbol?: unknown; name?: unknown; category?: unknown };
  return typeof row.chain === "string" && typeof row.address === "string" && typeof row.symbol === "string" && typeof row.name === "string" && typeof row.category === "string";
}

export function MarketsView({ bntPrice }: { bntPrice: number | null }) {
  const [rows, setRows] = useState<StoredListing[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Filter>("All");
  const [chain, setChain] = useState<"all" | ListingChain>("all");
  const [error, setError] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();

  useEffect(() => {
    void fetch("/api/listings", { cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json();
        const list = body && typeof body === "object" ? (body as { listings?: unknown }).listings : null;
        if (!Array.isArray(list)) throw new Error("the market list was empty");
        setRows(list.filter(isListing));
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "markets failed"));
  }, []);

  const showBnt = (category === "All" || category === "Privacy") && chain === "all" && (needle === "" || "blocknet privacy bnt".includes(needle));
  const visible = rows.filter((row) => {
    if (category !== "All" && row.category !== category) return false;
    if (chain !== "all" && row.chain !== chain) return false;
    if (!needle) return true;
    return `${row.symbol} ${row.name} ${row.chain} ${row.category}`.toLowerCase().includes(needle);
  });

  return (
    <section>
      <div className="panel">
        <div className="panel-h"><div><p className="kicker">Directory</p><h2>Markets</h2></div></div>
        <p className="sub">Blocknet Privacy stays pinned as the flagship market. Community listings are tokens other people added. They are not BNT.</p>
        <label className="field"><span>Search</span><input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="presets">
          {FILTERS.map((item) => <button key={item} className="preset" type="button" onClick={() => setCategory(item)}>{item}</button>)}
          <button className="preset" type="button" onClick={() => setChain("all")}>Any chain</button>
          {(["solana", "base", "ethereum", "arbitrum"] as const).map((item) => <button key={item} className="preset" type="button" onClick={() => setChain(item)}>{item}</button>)}
        </div>
        {error ? <p className="warn">{error}</p> : null}
        <div className="dir-grid">
          {showBnt ? (
            <a className="panel" href="/token/blocknet/bnt">
              <p className="kicker">Flagship · Privacy</p>
              <h3>BNT</h3>
              <p>Blocknet Privacy. Native chain, not an ERC-20 or SPL token.</p>
              <p className="price">{bntPrice === null ? "—" : formatUsd(bntPrice, 6)} <span className="unit">USDT</span></p>
            </a>
          ) : null}
          {visible.map((row) => (
            <a key={`${row.chain}-${row.address}`} className="panel" href={`/token/${row.chain}/${row.address}`}>
              <p className="kicker">{row.chain} · {row.category}{row.boosted ? " · boosted" : ""}</p>
              <h3>{row.symbol}</h3>
              <p>{row.name}</p>
            </a>
          ))}
        </div>
        {visible.length === 0 ? <p className="note">No community listing matches this filter.</p> : null}
      </div>
      <FeaturedOffer />
      <section className="panel" data-testid="api-docs">
        <h2>API / Aggregators</h2>
        <p className="sub">Read-only JSON. A ticker is included only when a live price exists. Order-book depth is the SafeTrade BNT/USDT book. Other markets return empty bids and asks.</p>
        <ul className="fee-list">
          <li><a href="/api/v1/pairs">GET /api/v1/pairs</a></li>
          <li><a href="/api/v1/tickers">GET /api/v1/tickers</a></li>
          <li><a href="/api/v1/orderbook?ticker_id=BNT_USDT">GET /api/v1/orderbook?ticker_id=BNT_USDT</a></li>
        </ul>
      </section>
    </section>
  );
}
