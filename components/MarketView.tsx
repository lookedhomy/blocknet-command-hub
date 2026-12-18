import { DepthChart } from "@/components/DepthChart";
import { EmissionChart } from "@/components/EmissionChart";
import { FeedMark } from "@/components/FeedMark";
import { LiquidityZones } from "@/components/LiquidityZones";
import { PriceChart } from "@/components/PriceChart";
import { RoadToCap } from "@/components/RoadToCap";
import { formatCoins, formatFixed, formatHashrate, formatPrice, formatSignedPct, formatUtc, formatUtcDate, formatUsd, shortHash } from "@/lib/format";
import type { Derived, Feed, MarketData, NodeData, PoolData, ChainData } from "@/lib/types";

function Kpi({ label, value, sub, testId }: { label: string; value: string; sub: string; testId?: string }) {
  return (
    <article className="kpi" data-testid={testId}>
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">{value}</p>
      <p className="kpi-sub">{sub}</p>
    </article>
  );
}

export function MarketView({
  market,
  pool,
  nodes,
  chain,
  derived,
}: {
  market: Feed<MarketData>;
  pool: Feed<PoolData>;
  nodes: Feed<NodeData>;
  chain: Feed<ChainData>;
  derived: Derived;
}) {
  const quote = market.data;
  const book = chain.data;
  const change = quote?.changePct ?? null;
  const tone = change === null ? "flat" : change > 0 ? "up" : change < 0 ? "down" : "flat";
  const share = derived.poolSharePct;
  const firstCandle = quote?.candles[0];
  const lastCandle = quote?.candles[quote.candles.length - 1];

  return (
    <div>
      <section className="panel hero">
        <div className="panel-h">
          <div>
            <p className="kicker">BNT / USDT</p>
            <h2>Live market</h2>
          </div>
          <FeedMark status={market.status} via={market.via} />
        </div>
        <div className="price-row">
          <p className="price" data-testid="price">
            {quote?.price !== null && quote?.price !== undefined ? formatPrice(quote.price) : "—"}
            <span className="unit">USDT</span>
          </p>
          <p className={`change ${tone}`} data-testid="change">
            {change === null ? "—" : formatSignedPct(change)}
          </p>
        </div>
        <div className="meta-row">
          <span>Bid {quote?.bestBid !== null && quote?.bestBid !== undefined ? formatPrice(quote.bestBid) : "—"}</span>
          <span>Ask {quote?.bestAsk !== null && quote?.bestAsk !== undefined ? formatPrice(quote.bestAsk) : "—"}</span>
          <span>Spread {quote?.spreadPct !== null && quote?.spreadPct !== undefined ? formatFixed(quote.spreadPct, 2) + "%" : "—"}</span>
          <span>High {quote?.high !== null && quote?.high !== undefined ? formatPrice(quote.high) : "—"}</span>
          <span>Low {quote?.low !== null && quote?.low !== undefined ? formatPrice(quote.low) : "—"}</span>
          <span>Fetched {market.fetchedAt ? formatUtc(market.fetchedAt) : "—"}</span>
          <span>Exchange {quote?.quotedAt ? formatUtc(quote.quotedAt) : "—"}</span>
        </div>
        {market.via === "relay" ? (
          <p className="note">
            SafeTrade&apos;s Cloudflare blocked a direct server read. These figures came back through the public Jina reader, and the relay URL was checked against the SafeTrade endpoint before display.
          </p>
        ) : null}
        {market.status === "stale" ? <p className="note">Showing the last good SafeTrade read. {market.error ?? "Refresh failed."}</p> : null}
        {market.status === "unavailable" ? <p className="note">{market.error ?? "SafeTrade is unavailable."}</p> : null}
      </section>

      <RoadToCap
        price={quote?.price ?? null}
        mid={quote?.mid ?? null}
        impliedCap={derived.impliedMarketCap}
        emitted={book?.emitted ?? null}
        bids={quote?.bids ?? []}
        asks={quote?.asks ?? []}
        faradayBlocks={derived.blocksRemaining}
        faradayWhen={derived.faradayAt ? formatUtcDate(derived.faradayAt) : "Faraday date —"}
      />
      <LiquidityZones
        bids={quote?.bids ?? []}
        asks={quote?.asks ?? []}
        last={quote?.price ?? null}
        mid={quote?.mid ?? null}
        emitted={book?.emitted ?? null}
      />

      <div className="kpis">
        <Kpi label="24h change" value={change === null ? "—" : formatSignedPct(change)} sub="Versus the SafeTrade open" />
        <Kpi label="24h volume" value={quote?.volumeBase !== null && quote?.volumeBase !== undefined ? formatCoins(quote.volumeBase, 0) : "—"} sub="Base, ticker amount" />
        <Kpi label="24h volume" value={quote?.volumeQuote !== null && quote?.volumeQuote !== undefined ? formatUsd(quote.volumeQuote) : "—"} sub="Quote, ticker volume" />
        <Kpi
          label="Spot MC"
          value={derived.impliedMarketCap === null ? "—" : formatUsd(derived.impliedMarketCap)}
          sub="Last price × emitted supply"
          testId="kpi-mcap"
        />
        <Kpi
          label="Emitted supply"
          value={book ? formatCoins(book.emitted, 2) : "—"}
          sub={book ? `${formatFixed(book.emittedPctOfTarget, 2)}% of 100M target` : "Waiting for explorer height"}
          testId="kpi-supply"
        />
        <Kpi
          label="Daily emission"
          value={derived.dailyEmissionUsd === null ? "—" : formatUsd(derived.dailyEmissionUsd)}
          sub={derived.dailyEmissionBnt === null ? "288 blocks × reward × price" : `${formatCoins(derived.dailyEmissionBnt, 0)} at 288 blocks/day`}
        />
        <Kpi
          label="Network hashrate"
          value={derived.networkHashrate === null ? "—" : formatHashrate(derived.networkHashrate)}
          sub={pool.data ? `bntpool chain · fetched ${pool.fetchedAt ? formatUtc(pool.fetchedAt) : "—"}` : "Waiting for bntpool"}
          testId="kpi-hashrate"
        />
        <Kpi
          label="Block height"
          value={book ? formatFixed(book.height, 0) : "—"}
          sub={book?.block ? `Tip ${formatUtc(book.block.timestamp)}` : "Explorer stats"}
          testId="kpi-height"
        />
        <Kpi
          label="Block reward"
          value={derived.blockReward === null ? "—" : formatCoins(derived.blockReward, 2)}
          sub={book ? `Month ${book.monthIndex} · ${formatFixed(book.blocksUntilStep, 0)} blocks to step-down` : "From the chain tip"}
          testId="kpi-reward"
        />
        <Kpi
          label="Active nodes"
          value={nodes.data ? formatFixed(nodes.data.active, 0) : "—"}
          sub={nodes.data?.lastCrawl ? `Map crawled ${formatUtc(nodes.data.lastCrawl)}` : "Node map"}
          testId="kpi-nodes"
        />
        <Kpi
          label="Countries"
          value={nodes.data ? formatFixed(nodes.data.countries, 0) : "—"}
          sub={nodes.data ? `${formatFixed(nodes.data.recent, 0)} recent · ${nodes.data.total === null ? "—" : formatFixed(nodes.data.total, 0)} seen` : "Node map"}
        />
        <article className="kpi" data-testid="kpi-share">
          <p className="kpi-label">bntpool share</p>
          <p className="kpi-value">{share === null ? "—" : formatFixed(share, 1) + "%"}</p>
          <div className={derived.poolConcentrated ? "meter is-hot" : "meter"} aria-hidden="true">
            <span className="meter-fill" style={{ width: `${Math.max(0, Math.min(100, share ?? 0))}%` }} />
            <span className="meter-tick" />
          </div>
          <p className="kpi-sub">
            {derived.poolConcentrated === true
              ? "Above half the network. One pool currently holds a majority of reported hashrate."
              : derived.poolConcentrated === false
                ? "Under the 50% line on reported hashrate."
                : "Waiting for pool and network hashrate."}
          </p>
        </article>
      </div>

      <div className="split split-2">
        <section className="panel">
          <div className="panel-h">
            <h2>Daily price and volume</h2>
            <p className="sub">
              {firstCandle && lastCandle ? `${formatUtc(firstCandle.time).slice(0, 10)} → ${formatUtc(lastCandle.time).slice(0, 10)} · ${quote?.candles.length ?? 0} sessions` : "SafeTrade k-line · 1440m · limit 90"}
            </p>
          </div>
          <div className="legend">
            <span><i className="swatch bid" /> Close</span>
            <span><i className="swatch vol" /> Volume</span>
          </div>
          <PriceChart candles={quote?.candles ?? []} />
        </section>
        <section className="panel">
          <div className="panel-h">
            <h2>Latest block</h2>
            <FeedMark status={chain.status} via={chain.via} />
          </div>
          {book?.block ? (
            <div className="meta-row" style={{ marginTop: 0 }}>
              <span>Height {formatFixed(book.block.height, 0)}</span>
              <span>Reward {formatCoins(book.block.reward, 4)}</span>
              <span>Formula {formatCoins(book.formulaReward, 4)}</span>
              <span>{book.rewardAgrees ? "Matches miner.go" : "Check reward"}</span>
              <span>Fees {formatCoins(book.block.fees, 8)}</span>
              <span>Difficulty {formatFixed(book.block.difficulty, 0)}</span>
              <span>Inputs {formatFixed(book.block.inputs, 0)}</span>
              <span>Outputs {formatFixed(book.block.outputs, 0)}</span>
              <span>Time {formatUtc(book.block.timestamp)}</span>
              <span>Solved in {book.block.blockTime === null ? "—" : `${formatFixed(book.block.blockTime, 0)}s`}</span>
              <span>
                Hash{" "}
                <a href={`https://explorer.blocknetcrypto.com/block/${book.block.height}`}>{shortHash(book.block.hash)}</a>
              </span>
            </div>
          ) : (
            <p className="note">{chain.error ?? chain.warning ?? "Block payload is not in yet."}</p>
          )}
          {chain.warning ? <p className="sub">{chain.warning}</p> : null}
          <div className="meta-row">
            <span>Explorer hashrate {book?.hashrate === null || book?.hashrate === undefined ? "—" : formatHashrate(book.hashrate)}</span>
            <span>Avg block {book?.averageBlockTime === null || book?.averageBlockTime === undefined ? "—" : `${formatFixed(book.averageBlockTime, 0)}s`}</span>
            <span>Peers {book?.peers === null || book?.peers === undefined ? "—" : formatFixed(book.peers, 0)}</span>
            <span>Fetched {chain.fetchedAt ? formatUtc(chain.fetchedAt) : "—"}</span>
          </div>
          {quote?.currency ? (
            <p className="sub">
              {quote.currency.name} · {quote.currency.status} · precision {formatFixed(quote.currency.precision, 0)} · withdraw fee {quote.currency.withdrawFee === null ? "—" : formatCoins(quote.currency.withdrawFee, 4)} · min deposit {quote.currency.minDeposit ?? "—"} · min withdraw {quote.currency.minWithdraw ?? "—"} · confirms {quote.currency.minConfirmations ?? "—"}
            </p>
          ) : null}
        </section>
      </div>

      <div className="split split-book">
        <section className="panel">
          <div className="panel-h">
            <h2>Order book</h2>
            <p className="sub">50 levels · liquidity inside 2% and 10% of mid</p>
          </div>
          <DepthChart bids={quote?.bids ?? []} asks={quote?.asks ?? []} mid={quote?.mid ?? null} bands={quote?.bands ?? []} />
        </section>
        <section className="panel">
          <div className="panel-h">
            <h2>Recent trades</h2>
            <p className="sub">{quote?.trades.length ?? 0} prints</p>
          </div>
          <div className="scroll">
            <table className="trades">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Side</th>
                  <th className="r">Price</th>
                  <th className="r">BNT</th>
                </tr>
              </thead>
              <tbody>
                {(quote?.trades ?? []).map((trade) => (
                  <tr key={trade.id}>
                    <td>{formatUtc(trade.time).slice(11, 19)}</td>
                    <td className={trade.side === "buy" ? "up" : "down"}>{trade.side}</td>
                    <td className="r">{formatPrice(trade.price)}</td>
                    <td className="r">{formatFixed(trade.amount, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 12 }}>
        <div className="panel-h">
          <h2>Emission curve</h2>
          <p className="sub">miner.go · 8,640 blocks per step · 2 BNT tail</p>
        </div>
        <EmissionChart monthIndex={book?.monthIndex ?? null} />
      </section>
    </div>
  );
}
