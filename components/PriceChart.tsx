"use client";

import { useState } from "react";
import { formatFixed, formatPrice, formatUtcDate } from "@/lib/format";
import type { Candle } from "@/lib/types";

const WIDTH = 800;
const HEIGHT = 360;
const PAD_L = 58;
const PAD_R = 12;
const PAD_T = 16;
const PRICE_BOTTOM = 248;
const VOL_TOP = 272;
const VOL_BOTTOM = 340;

function tone(candle: Candle, previous: number): "up" | "down" | "flat" {
  if (candle.close > previous) return "up";
  if (candle.close < previous) return "down";
  return "flat";
}

export function PriceChart({ candles }: { candles: Candle[] }) {
  const [index, setIndex] = useState<number | null>(null);
  if (candles.length < 2) {
    return <p className="sub">Daily candles have not arrived yet.</p>;
  }

  const lows = candles.map((candle) => candle.low);
  const highs = candles.map((candle) => candle.high);
  const volumes = candles.map((candle) => candle.volume);
  const minPrice = Math.min(...lows);
  const maxPrice = Math.max(...highs);
  const maxVolume = Math.max(...volumes, 1);
  const span = maxPrice - minPrice || maxPrice * 0.02 || 1;
  const yMin = minPrice - span * 0.06;
  const yMax = maxPrice + span * 0.06;
  const innerW = WIDTH - PAD_L - PAD_R;
  const xAt = (i: number) => PAD_L + (candles.length === 1 ? innerW / 2 : (i / (candles.length - 1)) * innerW);
  const yAt = (price: number) => PAD_T + ((yMax - price) / (yMax - yMin)) * (PRICE_BOTTOM - PAD_T);
  const line = candles
    .map((candle, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(candle.close).toFixed(1)}`)
    .join(" ");
  const area = `${line} L${xAt(candles.length - 1).toFixed(1)} ${PRICE_BOTTOM} L${xAt(0).toFixed(1)} ${PRICE_BOTTOM} Z`;
  const active = index !== null ? candles[index] : candles[candles.length - 1];
  const first = candles[0];
  const last = candles[candles.length - 1];

  function pick(clientX: number, bounds: DOMRect) {
    const ratio = (clientX - bounds.left) / bounds.width;
    const next = Math.round(ratio * (candles.length - 1));
    setIndex(Math.min(candles.length - 1, Math.max(0, next)));
  }

  return (
    <div>
      <svg
        className="chart"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={
          last
            ? `BNT USDT daily closes from ${formatUtcDate(first?.time ?? 0)} to ${formatUtcDate(last.time)}, last close ${formatPrice(last.close)}`
            : "BNT price chart"
        }
        tabIndex={0}
        onPointerMove={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setIndex(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const current = index ?? candles.length - 1;
          const delta = event.key === "ArrowRight" ? 1 : -1;
          setIndex(Math.min(candles.length - 1, Math.max(0, current + delta)));
        }}
      >
        {[0, 0.5, 1].map((step) => {
          const price = yMin + (yMax - yMin) * (1 - step);
          const y = yAt(price);
          return (
            <g key={step}>
              <line x1={PAD_L} x2={WIDTH - PAD_R} y1={y} y2={y} stroke="rgba(170,255,0,0.12)" />
              <text x={PAD_L - 8} y={y + 4} textAnchor="end" fill="#8b9a86" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                {formatPrice(price)}
              </text>
            </g>
          );
        })}
        {candles.map((candle, i) => {
          const previous = candles[i - 1]?.close ?? candle.open;
          const color = tone(candle, previous) === "down" ? "#ff5c39" : "#aaff00";
          const barW = Math.max(2, innerW / candles.length - 2);
          const h = ((candle.volume / maxVolume) * (VOL_BOTTOM - VOL_TOP));
          return (
            <g key={candle.time}>
              <line x1={xAt(i)} x2={xAt(i)} y1={yAt(candle.high)} y2={yAt(candle.low)} stroke={color} strokeOpacity="0.45" />
              <rect x={xAt(i) - barW / 2} y={VOL_BOTTOM - h} width={barW} height={h} fill={color} opacity="0.35" />
            </g>
          );
        })}
        <path d={area} fill="rgba(170,255,0,0.08)" />
        <path d={line} fill="none" stroke="#aaff00" strokeWidth="2" />
        {index !== null ? <line x1={xAt(index)} x2={xAt(index)} y1={PAD_T} y2={VOL_BOTTOM} stroke="#f4f7f1" strokeOpacity="0.45" /> : null}
      </svg>
      <p className="chart-tip">
        {active
          ? `${formatUtcDate(active.time)}  close ${formatPrice(active.close)}  vol ${formatFixed(active.volume, 0)} BNT`
          : "Hover the chart"}
      </p>
      <details className="data-dump">
        <summary>Daily candle table ({candles.length} sessions, SafeTrade limit 90)</summary>
        <div className="scroll">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Close</th>
                <th>Volume BNT</th>
              </tr>
            </thead>
            <tbody>
              {[...candles].reverse().map((candle) => (
                <tr key={candle.time}>
                  <td>{formatUtcDate(candle.time)}</td>
                  <td>{formatPrice(candle.close)}</td>
                  <td>{formatFixed(candle.volume, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
