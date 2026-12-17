/**
 * Block reward and emitted supply, ported from blocknetprivacy/core miner.go
 * (GetBlockReward and TotalEmittedSupply).
 *
 * reward(month) = (InitialReward - Tail) * exp(-0.75 * month / 12) + Tail
 * month = floor(height / 8640), for months 0..47. From month 48 (height 414720)
 * the reward is the permanent 2 BNT tail. The float reward is truncated to the
 * atomic unit (1e-8 BNT). Height 0 is genesis and emits nothing.
 */

const INITIAL_ATOMIC = 72_325_093_035n;
const TAIL_ATOMIC = 200_000_000n;
const ATOMIC = 100_000_000n;
const BLOCKS_PER_MONTH_BI = 8640n;
const MONTHS_TO_TAIL = 48n;

export const BLOCK_SECONDS = 300;
export const BLOCKS_PER_DAY = 86400 / BLOCK_SECONDS;
export const BLOCKS_PER_MONTH = 8640;
export const TARGET_SUPPLY = 100_000_000;
export const FARADAY_HEIGHT = 103_680;
export const TAIL_HEIGHT = 414_720;

export function getBlockRewardAtomic(height: bigint): bigint {
  const month = height / BLOCKS_PER_MONTH_BI;
  if (month >= MONTHS_TO_TAIL) return TAIL_ATOMIC;
  const years = Number(month) / 12;
  const decay = Math.exp(-0.75 * years);
  const reward = Number(INITIAL_ATOMIC - TAIL_ATOMIC) * decay + Number(TAIL_ATOMIC);
  if (reward < Number(TAIL_ATOMIC)) return TAIL_ATOMIC;
  return BigInt(Math.floor(reward));
}

export function totalEmittedAtomic(height: bigint): bigint {
  let emitted = 0n;
  let cursor = 1n;
  while (cursor <= height) {
    const month = cursor / BLOCKS_PER_MONTH_BI;
    let monthEnd = (month + 1n) * BLOCKS_PER_MONTH_BI - 1n;
    if (monthEnd > height) monthEnd = height;
    emitted += (monthEnd - cursor + 1n) * getBlockRewardAtomic(month * BLOCKS_PER_MONTH_BI);
    cursor = monthEnd + 1n;
  }
  return emitted;
}

export function atomicToCoins(atomic: bigint): number {
  const negative = atomic < 0n;
  const abs = negative ? -atomic : atomic;
  const coins = Number(abs / ATOMIC) + Number(abs % ATOMIC) / 1e8;
  return negative ? -coins : coins;
}

export function blockRewardBnt(height: number): number {
  const whole = BigInt(Math.max(0, Math.floor(height)));
  return atomicToCoins(getBlockRewardAtomic(whole));
}

export function emittedSupplyBnt(height: number): number {
  const whole = BigInt(Math.max(0, Math.floor(height)));
  return atomicToCoins(totalEmittedAtomic(whole));
}

export function monthIndex(height: number): number {
  return Math.floor(Math.max(0, height) / BLOCKS_PER_MONTH);
}

export function blocksUntilNextStep(height: number): number {
  const month = monthIndex(height);
  if (month >= 48) return 0;
  const monthEnd = (month + 1) * BLOCKS_PER_MONTH - 1;
  return Math.max(0, monthEnd - Math.floor(height));
}

export const PRE_TAIL_SUPPLY = atomicToCoins(totalEmittedAtomic(BigInt(TAIL_HEIGHT - 1)));

export type EmissionPoint = {
  month: number;
  reward: number;
};

export function emissionSeries(lastMonth = 56): EmissionPoint[] {
  const points: EmissionPoint[] = [];
  for (let month = 0; month <= lastMonth; month += 1) {
    points.push({ month, reward: blockRewardBnt(month * BLOCKS_PER_MONTH) });
  }
  return points;
}

export function smoothSchedule(month: number): number {
  if (month >= 48) return 2;
  const decay = Math.exp(-0.75 * (month / 12));
  const coins = ((Number(INITIAL_ATOMIC) - Number(TAIL_ATOMIC)) / 1e8) * decay + 2;
  return Math.round(coins * 1e6) / 1e6;
}
