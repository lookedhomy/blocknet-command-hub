import { BLOCKS_PER_DAY, BLOCKS_PER_MONTH, FARADAY_HEIGHT, blockRewardBnt } from "@/lib/emission";

export type HardwarePreset = {
  id: string;
  name: string;
  hashrate: number | null;
  watts: number | null;
  measured: boolean;
};

export const HARDWARE_PRESETS: readonly HardwarePreset[] = [
  { id: "epyc-zen5", name: "AMD EPYC Zen 5", hashrate: 97.1, watts: 400, measured: true },
  { id: "m4-max", name: "Apple M4 Max", hashrate: 30.9, watts: 60, measured: true },
  { id: "xeon-8488c", name: "Intel Xeon 8488C", hashrate: 26.0, watts: 330, measured: true },
  { id: "custom", name: "Custom H/s", hashrate: 10, watts: 120, measured: false },
  { id: "single-gpu", name: "Single GPU", hashrate: null, watts: null, measured: false },
  { id: "multi-gpu", name: "Multi-GPU Rig", hashrate: null, watts: null, measured: false },
  { id: "octominer", name: "Octominer", hashrate: null, watts: null, measured: false },
];

export type YieldInput = {
  hashrate: number;
  watts: number;
  kwh: number;
  feePct: number;
  networkHashrate: number;
  price: number | null;
  reward: number;
};

export type YieldResult = {
  share: number;
  bntPerDay: number;
  grossUsd: number | null;
  powerUsd: number;
  netUsd: number | null;
  netMonth: number | null;
  breakEven: number | null;
};

export function dailyYield(input: YieldInput): YieldResult | null {
  if (!(input.hashrate > 0) || !(input.networkHashrate > 0) || !(input.reward > 0)) return null;
  if (input.watts < 0 || input.kwh < 0 || input.feePct < 0 || input.feePct > 100) return null;
  const share = input.hashrate / input.networkHashrate;
  const keep = 1 - input.feePct / 100;
  const bntPerDay = share * BLOCKS_PER_DAY * input.reward * keep;
  const grossUsd = input.price !== null && input.price >= 0 ? bntPerDay * input.price : null;
  const powerUsd = (input.watts / 1000) * 24 * input.kwh;
  const netUsd = grossUsd === null ? null : grossUsd - powerUsd;
  const netMonth = netUsd === null ? null : netUsd * 30;
  const breakEven = bntPerDay > 0 ? powerUsd / bntPerDay : null;
  return { share, bntPerDay, grossUsd, powerUsd, netUsd, netMonth, breakEven };
}

export type YieldSegment = {
  month: number;
  fromHeight: number;
  toHeight: number;
  days: number;
  reward: number;
  bntPerDay: number;
  bnt: number;
  grossUsd: number | null;
  powerUsd: number;
  netUsd: number | null;
  crossesFaraday: boolean;
};

export function projectYield(input: YieldInput, height: number, days = 180): YieldSegment[] {
  const spot = dailyYield(input);
  if (!spot) return [];
  const keep = 1 - input.feePct / 100;
  let cursor = height;
  let left = days;
  const segments: YieldSegment[] = [];
  for (let guard = 0; left > 1e-8 && guard < 24; guard += 1) {
    const next = Math.floor(cursor) + 1;
    const month = Math.floor(next / BLOCKS_PER_MONTH);
    const monthEnd = (month + 1) * BLOCKS_PER_MONTH - 1;
    const blocksAvailable = monthEnd - cursor;
    if (blocksAvailable <= 1e-9) {
      cursor = monthEnd + 1;
      continue;
    }
    const daysAvailable = blocksAvailable / BLOCKS_PER_DAY;
    const spanDays = Math.min(left, daysAvailable);
    const blocks = spanDays * BLOCKS_PER_DAY;
    const endHeight = cursor + blocks;
    const reward = blockRewardBnt(next);
    const bnt = spot.share * blocks * reward * keep;
    const bntPerDay = spanDays > 0 ? bnt / spanDays : 0;
    const grossUsd = input.price !== null && input.price >= 0 ? bnt * input.price : null;
    const powerUsd = spot.powerUsd * spanDays;
    segments.push({
      month,
      fromHeight: cursor,
      toHeight: endHeight,
      days: spanDays,
      reward,
      bntPerDay,
      bnt,
      grossUsd,
      powerUsd,
      netUsd: grossUsd === null ? null : grossUsd - powerUsd,
      crossesFaraday: cursor < FARADAY_HEIGHT && endHeight >= FARADAY_HEIGHT,
    });
    cursor = endHeight;
    left -= spanDays;
  }
  return segments;
}
