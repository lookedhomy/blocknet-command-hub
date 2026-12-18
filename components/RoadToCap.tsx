"use client";

import { useState } from "react";
import { downloadShareCard } from "@/components/share-card";
import { formatCoins, formatFixed, formatPrice, formatUsd } from "@/lib/format";
import { liquidityReadout } from "@/lib/liquidity-zones";
import { milestoneRows, sellWall } from "@/lib/milestones";
import type { Level } from "@/lib/types";

export function RoadToCap({
  price,
  mid,
  impliedCap,
  emitted,
  bids,
  asks,
  faradayBlocks,
  faradayWhen,
}: {
  price: number | null;
  mid: number | null;
  impliedCap: number | null;
  emitted: number | null;
  bids: Level[];
  asks: Level[];
  faradayBlocks: number | null;
  faradayWhen: string;
}) {
  const [ready, setReady] = useState(false);
  const rows = milestoneRows(impliedCap, emitted);
  const walls = sellWall(asks, price);
  const zones = liquidityReadout({ bids, asks, last: price, mid, emitted });
  const reference = price === null ? "—" : formatPrice(price);
  const zoneLine = `Bid ${zones.bidMarketCap === null ? "—" : formatUsd(zones.bidMarketCap, 0)} · Ask ${zones.askMarketCap === null ? "—" : formatUsd(zones.askMarketCap, 0)}`;

  async function download() {
    const five = rows.find((row) => row.cap === 5_000_000);
    const ok = await downloadShareCard("BLOCKNET PRIVACY · ROAD TO $5M", [
      reference === "—" ? "Price —" : `Price ${reference} USDT`,
      impliedCap === null ? "Spot MC —" : `Spot MC ${formatUsd(impliedCap, 0)}`,
      zoneLine,
      five?.price === null || five?.price === undefined ? "$5M price —" : `$5M price ${formatPrice(five.price)}`,
      faradayBlocks === null ? "Faraday —" : `Faraday ${formatFixed(faradayBlocks, 0)} blocks`,
      faradayWhen,
    ], "bnt-milestone-card.png");
    if (ok) setReady(true);
  }

  return (
    <section className="panel" data-testid="road-mcap">
      <div className="panel-h">
        <div>
          <p className="kicker">SafeTrade × explorer supply</p>
          <h2>Road to $5M market cap</h2>
        </div>
      </div>
      <p className="sub">Milestone progress uses the live last price times emitted supply. Bid-support and ask-clearing caps use the depth-weighted visible book. A target price is that milestone divided by the same supply.</p>
      <p className="price" data-testid="road-cap">{impliedCap === null ? "—" : formatUsd(impliedCap)} <span className="unit">spot</span></p>
      <div className="meta-row">
        <span data-testid="road-bid">Bid-support {zones.bidMarketCap === null ? "—" : formatUsd(zones.bidMarketCap)}</span>
        <span data-testid="road-ask">Ask-clearing {zones.askMarketCap === null ? "—" : formatUsd(zones.askMarketCap)}</span>
        <span>Bid depth {zones.bidUsdt === null ? "—" : formatUsd(zones.bidUsdt)}</span>
        <span>Ask depth {zones.askUsdt === null ? "—" : formatUsd(zones.askUsdt)}</span>
      </div>
      <div className="stack">
        {rows.map((row) => {
          const width = row.progress === null ? 0 : Math.max(0, Math.min(100, row.progress * 100));
          return (
            <div key={row.cap}>
              <div className="meta-row" style={{ marginTop: 8 }}>
                <span>{formatUsd(row.cap, 0)}</span>
                <span data-testid={row.cap === 5_000_000 ? "road-price-5m" : undefined}>Target {row.price === null ? "—" : `${formatPrice(row.price)} USDT`}</span>
                <span>{row.progress === null ? "—" : `${formatFixed(row.progress * 100, 2)}%`}</span>
              </div>
              <div className="meter" aria-hidden="true"><span className="meter-fill" style={{ width: `${width}%` }} /></div>
            </div>
          );
        })}
      </div>
      <h3>Live SafeTrade sell wall</h3>
      <p className="sub">USDT to buy every visible ask up to that percent above the last price. A dash means the returned book does not reach the price, so the figure is not guessed.</p>
      <div className="outputs" data-testid="sell-wall">
        {walls.map((wall) => (
          <article className="out" key={wall.liftPct}>
            <p>+{formatFixed(wall.liftPct, 0)}%</p>
            <strong>{wall.usdt === null ? "—" : formatUsd(wall.usdt, 2)}</strong>
          </article>
        ))}
      </div>
      <p className="note">Emitted supply {emitted === null ? "—" : formatCoins(emitted, 2)}. Last price {reference} USDT.</p>
      <button className="preset" type="button" data-testid="milestone-card" data-card={ready ? "ready" : "idle"} onClick={() => void download()}>Download BNT milestone card (PNG)</button>
    </section>
  );
}
