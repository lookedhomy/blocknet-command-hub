import { BLOCKS_PER_DAY, FARADAY_HEIGHT, TARGET_SUPPLY } from "@/lib/emission";
import type { ChainData, Derived, MarketData, PoolData } from "@/lib/types";

function addOneYear(ms: number): number {
  const date = new Date(ms);
  const copy = new Date(date.getTime());
  copy.setUTCFullYear(date.getUTCFullYear() + 1);
  return copy.getTime();
}

export function derive(input: {
  market: MarketData | null;
  pool: PoolData | null;
  chain: ChainData | null;
  chainFetchedAt: number | null;
}): Derived {
  const price = input.market?.price ?? null;
  const emitted = input.chain?.emitted ?? null;
  const blockReward = input.chain?.block?.reward ?? input.chain?.formulaReward ?? null;
  const networkHashrate = input.pool?.networkHashrate ?? input.chain?.hashrate ?? null;
  const poolHash = input.pool?.hashrate ?? null;
  const poolSharePct =
    poolHash !== null && networkHashrate !== null && networkHashrate > 0 ? (poolHash / networkHashrate) * 100 : null;
  const height = input.chain?.height ?? null;
  const blocksRemaining = height === null ? null : Math.max(0, FARADAY_HEIGHT - height);
  const faradayAt =
    blocksRemaining === null || input.chainFetchedAt === null
      ? null
      : input.chainFetchedAt + blocksRemaining * 300 * 1000;
  return {
    impliedMarketCap: price !== null && emitted !== null ? price * emitted : null,
    dailyEmissionBnt: blockReward === null ? null : BLOCKS_PER_DAY * blockReward,
    dailyEmissionUsd: blockReward === null || price === null ? null : BLOCKS_PER_DAY * blockReward * price,
    blockReward,
    networkHashrate,
    poolSharePct,
    poolConcentrated: poolSharePct === null ? null : poolSharePct > 50,
    blocksPerDay: BLOCKS_PER_DAY,
    faradayHeight: FARADAY_HEIGHT,
    blocksRemaining,
    faradayAt,
    migrationAt: faradayAt === null ? null : addOneYear(faradayAt),
  };
}

export function emittedPct(emitted: number): number {
  return (emitted / TARGET_SUPPLY) * 100;
}
