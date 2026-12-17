"use client";

import { useState } from "react";
import { formatFixed, formatPrice, formatUsd } from "@/lib/format";
import type { Level, LiquidityBand } from "@/lib/types";

const WIDTH = 800;
const HEIGHT = 280;
const PAD_L = 16;
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 28;

type Point = { price: number; cum: number };

function accumulate(levels: Level[], side: "bid" | "ask"): Point[] {
  const ordered = side === "bid" ? [...levels].sort((a, b) => b.price - a.price) : [...levels].sort((a, b) => a.price - b.price);
  let cum = 0;
  const points: Point[] = [];
  for (const level of ordered) {
    cum += level.amount;
    points.push({ price: level.price, cum });
  }
  return points.sort((a, b) => a.price - b.price);
}

function pathOf(points: Array<{ x: number; y: number }>): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
}

export function DepthChart({
  bids,
  asks,
  mid,
  bands,
}: {
  bids: Level[];
  asks: Level[];
  mid: number | null;
  bands: LiquidityBand[];
}) {
  const [hover, setHover] = useState<string | null>(null);
  const band2 = bands.find((band) => band.pct === 0.02);
  const band10 = bands.find((band) => band.pct === 0.1);
  if (mid === null || bids.length === 0 || asks.length === 0) {
    return <p className="sub">Order book has not arrived yet.</p>;
  }

  const windowBids = bids.filter((level) => level.price >= mid * 0.9);
  const windowAsks = asks.filter((level) => level.price <= mid * 1.1);
  const bidPts = accumulate(windowBids.length > 0 ? windowBids : bids.slice(0, 20), "bid");
  const askPts = accumulate(windowAsks.length > 0 ? windowAsks : asks.slice(0, 20), "ask");
  const prices = [...bidPts, ...askPts].map((point) => point.price);
  const cums = [...bidPts, ...askPts].map((point) => point.cum);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const maxCum = Math.max(...cums, 1);
  const innerW = WIDTH - PAD_L - PAD_R;
  const innerH = HEIGHT - PAD_T - PAD_B;
  const xAt = (price: number) => PAD_L + ((price - minPrice) / (maxPrice - minPrice || 1)) * innerW;
  const yAt = (cum: number) => PAD_T + (1 - cum / maxCum) * innerH;
  const toXY = (points: Point[]) => points.map((point) => ({ x: xAt(point.price), y: yAt(point.cum) }));
  const bidXY = toXY(bidPts);
  const askXY = toXY(askPts);
  const bidArea = bidXY.length > 0 ? `${pathOf(bidXY)} L${(bidXY[bidXY.length - 1]?.x ?? PAD_L).toFixed(1)} ${PAD_T + innerH} L${(bidXY[0]?.x ?? PAD_L).toFixed(1)} ${PAD_T + innerH} Z` : "";
  const askArea = askXY.length > 0 ? `${pathOf(askXY)} L${(askXY[askXY.length - 1]?.x ?? PAD_L).toFixed(1)} ${PAD_T + innerH} L${(askXY[0]?.x ?? PAD_L).toFixed(1)} ${PAD_T + innerH} Z` : "";

  return (
    <div>
      <div className="liq">
        <article>
          <p className="kpi-label">Within 2% of mid</p>
          <p className="num">Bids {formatFixed(band2?.bidBase ?? 0, 0)} BNT</p>
          <p className="sub">Asks {formatFixed(band2?.askBase ?? 0, 0)} · {formatUsd(band2?.bidQuote ?? 0)} / {formatUsd(band2?.askQuote ?? 0)}</p>
        </article>
        <article>
          <p className="kpi-label">Within 10% of mid</p>
          <p className="num">Bids {formatFixed(band10?.bidBase ?? 0, 0)} BNT</p>
          <p className="sub">Asks {formatFixed(band10?.askBase ?? 0, 0)} · {formatUsd(band10?.bidQuote ?? 0)} / {formatUsd(band10?.askQuote ?? 0)}</p>
        </article>
      </div>
      <svg
        className="chart"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Order book depth around mid ${formatPrice(mid)}`}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientX - bounds.left) / bounds.width;
          const price = minPrice + ratio * (maxPrice - minPrice);
          const pool = price <= mid ? bidPts : askPts;
          let nearest = pool[0];
          for (const point of pool) {
            if (!nearest || Math.abs(point.price - price) < Math.abs(nearest.price - price)) nearest = point;
          }
          setHover(nearest ? `${formatPrice(nearest.price)} · cum ${formatFixed(nearest.cum, 0)} BNT` : null);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <path d={bidArea} fill="rgba(170,255,0,0.18)" stroke="#aaff00" strokeWidth="1.5" />
        <path d={askArea} fill="rgba(255,92,57,0.16)" stroke="#ff5c39" strokeWidth="1.5" />
        <line x1={xAt(mid)} x2={xAt(mid)} y1={PAD_T} y2={PAD_T + innerH} stroke="#f4f7f1" strokeDasharray="3 3" strokeOpacity="0.5" />
        <text x={PAD_L} y={HEIGHT - 8} fill="#8b9a86" fontSize="11" fontFamily="IBM Plex Mono, monospace">{formatPrice(minPrice)}</text>
        <text x={WIDTH - PAD_R} y={HEIGHT - 8} textAnchor="end" fill="#8b9a86" fontSize="11" fontFamily="IBM Plex Mono, monospace">{formatPrice(maxPrice)}</text>
      </svg>
      <p className="chart-tip">{hover ?? `Mid ${formatPrice(mid)} · cumulative size within about 10%`}</p>
      <div className="ladders">
        <Ladder levels={bids.slice(0, 12)} side="bid" />
        <Ladder levels={asks.slice(0, 12)} side="ask" />
      </div>
    </div>
  );
}

function Ladder({ levels, side }: { levels: Level[]; side: "bid" | "ask" }) {
  const max = levels.reduce((peak, level) => Math.max(peak, level.amount), 0);
  return (
    <div className={`ladder ladder-${side}`} aria-label={side === "bid" ? "Bids" : "Asks"}>
      {levels.map((level, index) => (
        <div className="ladder-row" key={`${side}-${level.price}-${index}`}>
          <span className="bar" style={{ width: max > 0 ? `${(level.amount / max) * 100}%` : "0%" }} />
          <span>{formatPrice(level.price)}</span>
          <span style={{ textAlign: "right" }}>{formatFixed(level.amount, 2)}</span>
        </div>
      ))}
    </div>
  );
}
