"use client";

import { emissionSeries, PRE_TAIL_SUPPLY, smoothSchedule, TAIL_HEIGHT } from "@/lib/emission";
import { formatFixed } from "@/lib/format";

const WIDTH = 800;
const HEIGHT = 300;
const PAD_L = 52;
const PAD_R = 12;
const PAD_T = 16;
const PAD_B = 32;
const LAST = 56;

export function EmissionChart({ monthIndex }: { monthIndex: number | null }) {
  const series = emissionSeries(LAST);
  const maxReward = 760;
  const innerW = WIDTH - PAD_L - PAD_R;
  const innerH = HEIGHT - PAD_T - PAD_B;
  const xAt = (month: number) => PAD_L + (month / LAST) * innerW;
  const yAt = (reward: number) => PAD_T + (1 - reward / maxReward) * innerH;
  const step: string[] = [];
  series.forEach((point, index) => {
    const x = xAt(point.month);
    const y = yAt(point.reward);
    const next = series[index + 1];
    if (index === 0) step.push(`M${x.toFixed(1)} ${y.toFixed(1)}`);
    if (next) {
      step.push(`L${xAt(next.month).toFixed(1)} ${y.toFixed(1)}`);
      step.push(`L${xAt(next.month).toFixed(1)} ${yAt(next.reward).toFixed(1)}`);
    } else {
      step.push(`L${xAt(LAST).toFixed(1)} ${y.toFixed(1)}`);
    }
  });
  const smooth: string[] = [];
  for (let month = 0; month <= 48; month += 1) {
    const x = xAt(month);
    const y = yAt(smoothSchedule(month));
    smooth.push(`${month === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  const current = series.find((point) => point.month === monthIndex);

  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Blocknet emission curve, block reward by month">
        {[2, 200, 400, 600, 723].map((reward) => (
          <g key={reward}>
            <line x1={PAD_L} x2={WIDTH - PAD_R} y1={yAt(reward)} y2={yAt(reward)} stroke="rgba(170,255,0,0.1)" />
            <text x={PAD_L - 8} y={yAt(reward) + 4} textAnchor="end" fill="#8b9a86" fontSize="11" fontFamily="IBM Plex Mono, monospace">
              {reward}
            </text>
          </g>
        ))}
        <path d={smooth.join(" ")} fill="none" stroke="#8b9a86" strokeDasharray="4 4" />
        <path d={step.join(" ")} fill="none" stroke="#aaff00" strokeWidth="2" />
        <line x1={xAt(48)} x2={xAt(48)} y1={PAD_T} y2={PAD_T + innerH} stroke="#f4f7f1" strokeOpacity="0.35" />
        {monthIndex !== null ? (
          <line x1={xAt(monthIndex)} x2={xAt(monthIndex)} y1={PAD_T} y2={PAD_T + innerH} stroke="#ffb020" />
        ) : null}
        {[0, 12, 24, 36, 48].map((month) => (
          <text key={month} x={xAt(month)} y={HEIGHT - 8} textAnchor="middle" fill="#8b9a86" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            m{month}
          </text>
        ))}
      </svg>
      <p className="chart-tip">
        {current ? `Month ${current.month} reward ${formatFixed(current.reward, 2)} BNT` : "Waiting for chain height"}
        {` · tail from height ${formatFixed(TAIL_HEIGHT, 0)} · pre-tail sum ${formatFixed(PRE_TAIL_SUPPLY, 0)} BNT · progress denominator 100M`}
      </p>
      <p className="sub">
        Steps are the chain rule: reward truncates to the atomic unit and holds for 8,640 blocks. The dashed line is the same exponential before the step and the truncation. Month 48 onward is the permanent 2 BNT tail.
      </p>
    </div>
  );
}
