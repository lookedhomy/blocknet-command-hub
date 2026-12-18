"use client";

import { useEffect, useState } from "react";
import { downloadShareCard } from "@/components/share-card";
import type { BntBlockRow, ForeignChainRow } from "@/lib/chain-monitor";
import { DEFAULT_SAFETRADE_URL } from "@/lib/fees";
import { formatCoins, formatFixed, formatPrice, formatUtc, shortHash } from "@/lib/format";
import type { ChainBlock, Trade } from "@/lib/types";

function dash(value: string | null | undefined): string {
  return value ? value : "—";
}

export function CrossChainView({ block, trades }: { block: ChainBlock | null; trades: Trade[] }) {
  const [bnt, setBnt] = useState<BntBlockRow[]>([]);
  const [chains, setChains] = useState<ForeignChainRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cardReady, setCardReady] = useState(false);

  useEffect(() => {
    void fetch("/api/chains", { cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json();
        const row = body && typeof body === "object" ? (body as { ok?: boolean; bnt?: BntBlockRow[]; chains?: ForeignChainRow[]; error?: string }) : {};
        if (!row.ok || !row.bnt || !row.chains) throw new Error(row.error ?? "chain monitor failed");
        setBnt(row.bnt);
        setChains(row.chains);
        setError(null);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "chain monitor failed"));
  }, []);

  const tip = bnt[0] ?? (block ? {
    height: block.height,
    time: block.timestamp,
    hash: block.hash || null,
    reward: block.reward,
    txCount: block.txCount,
    href: `https://explorer.blocknetcrypto.com/block/${block.height}`,
    sample: [],
  } satisfies BntBlockRow : null);
  const foreign = (id: ForeignChainRow["id"]) => chains.find((row) => row.id === id) ?? null;

  async function download() {
    const line = (label: string, row: { height: number | null; hash: string | null } | null) => {
      if (!row || row.height === null) return `${label} —`;
      return `${label} ${formatFixed(row.height, 0)}${row.hash ? ` ${shortHash(row.hash)}` : ""}`;
    };
    const ok = await downloadShareCard("LIVE CHAIN MONITOR", [
      tip ? `BNT ${formatFixed(tip.height, 0)} ${tip.hash ? shortHash(tip.hash) : "—"}` : "BNT —",
      tip?.time ? formatUtc(tip.time) : "BNT time —",
      line("SOL", foreign("solana")),
      line("ETH", foreign("ethereum")),
      line("Base", foreign("base")),
      line("Arb", foreign("arbitrum")),
    ], "bnt-chain-monitor.png");
    if (ok) setCardReady(true);
  }

  return (
    <div className="stack" data-testid="cross-chain">
      <section className="panel">
        <p className="kicker">Side-by-side reads</p>
        <h2>Cross-chain monitor</h2>
        <p data-testid="chain-monitor-note">This is a side-by-side live monitor. It is not a bridge, an atomic swap, or wrapped BNT. Native Blocknet Privacy stays on its own chain. A DEX route that LI.FI already prices is on the <a href="#trade">Trade tab</a>.</p>
        {error ? <p className="warn">{error}. Blocknet figures already on this page stay. Other chains stay blank.</p> : null}
        <button className="preset" type="button" data-testid="chain-card" data-card={cardReady ? "ready" : "idle"} onClick={() => void download()}>
          Download chain monitor card (PNG)
        </button>
      </section>
      <section className="panel">
        <h2>Blocknet blocks</h2>
        <div className="table-wrap">
          <table className="data" data-testid="bnt-blocks">
            <thead>
              <tr><th>Height</th><th>Time</th><th>Hash</th><th>Reward</th><th>Txs</th></tr>
            </thead>
            <tbody>
              {bnt.length === 0 && !tip ? (
                <tr><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>
              ) : null}
              {(bnt.length > 0 ? bnt : tip ? [tip] : []).map((row) => (
                <tr key={row.height}>
                  <td><a href={row.href}>{formatFixed(row.height, 0)}</a></td>
                  <td>{row.time ? formatUtc(row.time) : "—"}</td>
                  <td>{row.hash ? <a href={row.href}>{shortHash(row.hash)}</a> : "—"}</td>
                  <td>{row.reward === null ? "—" : formatCoins(row.reward, 4)}</td>
                  <td>{row.txCount === null ? "—" : formatFixed(row.txCount, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tip?.sample.length ? (
          <p className="sub">
            Recent Blocknet transactions: {tip.sample.map((item) => <a key={item.hash} href={item.href}>{shortHash(item.hash)} </a>)}
          </p>
        ) : null}
      </section>
      <section className="panel">
        <h2>SafeTrade BNT/USDT prints</h2>
        <p className="sub">These are the same public trades already read for the market page. <a href={DEFAULT_SAFETRADE_URL}>SafeTrade BNT market</a></p>
        <div className="table-wrap">
          <table className="data" data-testid="bnt-trades">
            <thead><tr><th>Time</th><th>Side</th><th>Price</th><th>Amount</th></tr></thead>
            <tbody>
              {trades.length === 0 ? (
                <tr><td>—</td><td>—</td><td>—</td><td>—</td></tr>
              ) : null}
              {trades.slice(0, 8).map((trade) => (
                <tr key={trade.id}>
                  <td>{formatUtc(trade.time)}</td>
                  <td>{trade.side}</td>
                  <td>{formatPrice(trade.price)}</td>
                  <td>{formatCoins(trade.amount, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h2>Solana, Ethereum, Base, and Arbitrum</h2>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Chain</th><th>Height</th><th>Time</th><th>Hash</th><th>Txs</th></tr></thead>
            <tbody>
              {(["solana", "ethereum", "base", "arbitrum"] as const).map((id) => {
                const row = foreign(id);
                return (
                  <tr key={id} data-testid={`chain-${id}`}>
                    <td>{row?.name ?? id}</td>
                    <td>{row?.height === null || row?.height === undefined ? "—" : row.explorer ? <a href={row.explorer}>{formatFixed(row.height, 0)}</a> : formatFixed(row.height, 0)}</td>
                    <td>{row?.time ? formatUtc(row.time) : "—"}</td>
                    <td>{dash(row?.hash ? shortHash(row.hash) : null)}</td>
                    <td>{row?.txCount === null || row?.txCount === undefined ? "—" : formatFixed(row.txCount, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {chains.flatMap((row) => row.sample.slice(0, 2).map((item) => (
          <p className="sub" key={`${row.id}-${item.hash}`}>{row.name} <a href={item.href}>{shortHash(item.hash)}</a></p>
        )))}
      </section>
    </div>
  );
}
