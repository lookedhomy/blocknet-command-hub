"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useId, useState } from "react";
import { CrossChainView } from "@/components/CrossChainView";
import { DirectoryView } from "@/components/DirectoryView";
import { FaradayView } from "@/components/FaradayView";
import { MarketView } from "@/components/MarketView";
import { MarketsView } from "@/components/MarketsView";
import { MiningView } from "@/components/MiningView";
import { TradeView } from "@/components/TradeView";
import { TreasuryView } from "@/components/TreasuryView";

const LaunchView = dynamic(() => import("@/components/LaunchView").then((mod) => mod.LaunchView), {
  loading: () => <p className="note">Loading launch tools</p>,
});
import { formatUtc } from "@/lib/format";
import { AUDIT_REPO_URL } from "@/lib/fees";
import type { FeedStatus, Overview } from "@/lib/types";

const TABS = [
  { id: "market", label: "Market", index: "01" },
  { id: "trade", label: "Trade", index: "02" },
  { id: "launch", label: "Launch & List", index: "03" },
  { id: "markets", label: "Markets", index: "04" },
  { id: "treasury", label: "Treasury", index: "05" },
  { id: "mining", label: "Mining", index: "06" },
  { id: "faraday", label: "Faraday", index: "07" },
  { id: "directory", label: "Directory", index: "08" },
  { id: "chains", label: "Cross-chain", index: "09" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

function isOverview(value: unknown): value is Overview {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.generatedAt === "number" && "market" in record && "pool" in record && "nodes" in record && "chain" in record && "derived" in record;
}

function UtcClock() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return <time className="clock">{now === null ? "UTC" : formatUtc(now)}</time>;
}

function sourceLine(label: string, status: FeedStatus, at: number | null): string {
  const when = at ? formatUtc(at) : "no successful read";
  return `${label} ${status} ${when}`;
}

export function Hub({ initial }: { initial: Overview }) {
  const baseId = useId();
  const [tab, setTab] = useState<TabId>("market");
  const [overview, setOverview] = useState(initial);
  const [pending, setPending] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const pull = useCallback(async () => {
    setPending(true);
    try {
      const response = await fetch("/api/overview", { cache: "no-store" });
      if (!response.ok) throw new Error(`Refresh HTTP ${response.status}`);
      const body: unknown = await response.json();
      if (!isOverview(body)) throw new Error("Refresh payload was incomplete");
      setOverview(body);
      setRefreshError(null);
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : "Refresh failed");
    } finally {
      setPending(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      void pull();
    }, 45_000);
    return () => window.clearInterval(id);
  }, [pull]);

  useEffect(() => {
    const apply = () => {
      const next = window.location.hash.replace("#", "");
      if (isTab(next)) setTab(next);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  useEffect(() => {
    document.getElementById(`${baseId}-${tab}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [baseId, tab]);

  function choose(next: TabId) {
    setTab(next);
    const url = new URL(window.location.href);
    url.hash = next;
    window.history.replaceState(null, "", url);
  }

  function onTabsKey(event: React.KeyboardEvent<HTMLDivElement>) {
    const current = TABS.findIndex((item) => item.id === tab);
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    if (event.key === "Home") {
      const first = TABS[0];
      if (first) choose(first.id);
      return;
    }
    if (event.key === "End") {
      const last = TABS[TABS.length - 1];
      if (last) choose(last.id);
      return;
    }
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = TABS[(current + delta + TABS.length) % TABS.length];
    if (next) choose(next.id);
  }

  return (
    <div className="shell" data-testid="app-root" aria-busy={pending}>
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">BNT</div>
          <div>
            <p className="kicker">Privacy chain terminal</p>
            <h1>Blocknet Command Hub</h1>
            <p className="identity">Blocknet Privacy · BNT on SafeTrade · not Bancor · not Block DX</p>
          </div>
        </div>
        <div className="clockrow">
          <UtcClock />
          <a className="audit" href={AUDIT_REPO_URL} target="_blank" rel="noreferrer noopener">Open Source / AI Audit</a>
          <button className="refresh" type="button" onClick={() => void pull()} disabled={pending}>
            {pending ? "Reading" : "Refresh"}
          </button>
        </div>
      </header>
      {refreshError ? <p className="note">Last refresh failed: {refreshError}. Figures on screen stay at the previous read.</p> : null}
      <div className="tabs" role="tablist" aria-label="Command hub sections" onKeyDown={onTabsKey}>
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              id={`${baseId}-${item.id}`}
              className="tab"
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              data-testid={`tab-${item.id}`}
              onClick={() => choose(item.id)}
            >
              <span className="tab-index">{item.index}</span>
              {item.label}
            </button>
          );
        })}
      </div>
      <div id={`${baseId}-panel-market`} role="tabpanel" aria-labelledby={`${baseId}-market`} hidden={tab !== "market"}>
        <MarketView market={overview.market} pool={overview.pool} nodes={overview.nodes} chain={overview.chain} derived={overview.derived} />
      </div>
      <div id={`${baseId}-panel-trade`} role="tabpanel" aria-labelledby={`${baseId}-trade`} hidden={tab !== "trade"}>
        <TradeView active={tab === "trade"} asks={overview.market.data?.asks ?? []} />
      </div>
      <div id={`${baseId}-panel-launch`} role="tabpanel" aria-labelledby={`${baseId}-launch`} hidden={tab !== "launch"}>
        {tab === "launch" ? <LaunchView /> : null}
      </div>
      <div id={`${baseId}-panel-markets`} role="tabpanel" aria-labelledby={`${baseId}-markets`} hidden={tab !== "markets"}>
        {tab === "markets" ? <MarketsView bntPrice={overview.market.data?.price ?? null} /> : null}
      </div>
      <div id={`${baseId}-panel-treasury`} role="tabpanel" aria-labelledby={`${baseId}-treasury`} hidden={tab !== "treasury"}>
        {tab === "treasury" ? <TreasuryView /> : null}
      </div>
      <div id={`${baseId}-panel-mining`} role="tabpanel" aria-labelledby={`${baseId}-mining`} hidden={tab !== "mining"}>
        <MiningView pool={overview.pool} derived={overview.derived} height={overview.chain.data?.height ?? null} emitted={overview.chain.data?.emitted ?? null} />
      </div>
      <div id={`${baseId}-panel-faraday`} role="tabpanel" aria-labelledby={`${baseId}-faraday`} hidden={tab !== "faraday"}>
        <FaradayView derived={overview.derived} observedAt={overview.chain.fetchedAt} />
      </div>
      <div id={`${baseId}-panel-chains`} role="tabpanel" aria-labelledby={`${baseId}-chains`} hidden={tab !== "chains"}>
        {tab === "chains" ? <CrossChainView block={overview.chain.data?.block ?? null} trades={overview.market.data?.trades ?? []} /> : null}
      </div>
      <div id={`${baseId}-panel-directory`} role="tabpanel" aria-labelledby={`${baseId}-directory`} hidden={tab !== "directory"}>
        <DirectoryView />
      </div>
      <footer className="footer">
        <div className="sources">
          <span>{sourceLine("SafeTrade", overview.market.status, overview.market.fetchedAt)}</span>
          <span>{sourceLine("Explorer", overview.chain.status, overview.chain.fetchedAt)}</span>
          <span>{sourceLine("bntpool", overview.pool.status, overview.pool.fetchedAt)}</span>
          <span>{sourceLine("Node map", overview.nodes.status, overview.nodes.data?.lastCrawl ?? overview.nodes.fetchedAt)}</span>
        </div>
        <p>
          Community-built ecosystem hub for Blocknet Privacy (ticker BNT). Live figures are read from SafeTrade, the Blocknet Explorer, bntpool, and the Blocknet Node Map. Swap quotes come from Jupiter and LI.FI. Community token pages read Dexscreener, GeckoTerminal, and public chain RPCs. Liquidity-zone caps use only the visible SafeTrade book. Treasury balances are read from public chain RPCs. Missing numbers stay blank. A failed refresh keeps the last good read and marks it stale, with the time that read was fetched. The server cache is about 45 seconds, and the refresh button cannot skip that window. If Cloudflare blocks a direct SafeTrade read, the hub retries through the public Jina reader and checks that the document URL is the SafeTrade endpoint it asked for. Listings are permissionless and are not an endorsement. Aggregator JSON is at /api/v1/pairs, /api/v1/tickers, and /api/v1/orderbook. This site is not an official Blocknet, SafeTrade, or pool product. It is not Bancor (BNT) and not legacy Blocknet DX (BLOCK). Mining output is an estimate, not a payout. Wallets stay non-custodial.{" "}
          <a href={AUDIT_REPO_URL} target="_blank" rel="noreferrer noopener">Open Source / AI Audit</a>
        </p>
      </footer>
    </div>
  );
}
