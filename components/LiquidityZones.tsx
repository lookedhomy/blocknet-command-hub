import { formatPrice, formatUsd } from "@/lib/format";
import { liquidityReadout } from "@/lib/liquidity-zones";
import type { Level } from "@/lib/types";

function money(value: number | null, digits = 2): string {
  return value === null ? "—" : formatUsd(value, digits);
}

export function LiquidityZones({
  bids,
  asks,
  last,
  mid,
  emitted,
}: {
  bids: Level[];
  asks: Level[];
  last: number | null;
  mid: number | null;
  emitted: number | null;
}) {
  const book = liquidityReadout({ bids, asks, last, mid, emitted });
  const low = book.bidMarketCap;
  const high = book.askMarketCap;
  const span = low !== null && high !== null && high > low ? high - low : null;
  const spotAt = span !== null && book.spotMarketCap !== null ? Math.max(0, Math.min(100, ((book.spotMarketCap - (low ?? 0)) / span) * 100)) : null;

  return (
    <section className="panel" data-testid="liquidity-zones">
      <div className="panel-h">
        <div>
          <p className="kicker">Visible book × emitted supply</p>
          <h2>Liquidity-zone adjusted market cap</h2>
        </div>
      </div>
      <p className="sub">Each cap is a live SafeTrade price times emitted BNT. Bid and ask prices are depth-weighted across the levels the exchange returned. A dash means that zone is not in the book.</p>
      <div className="outputs">
        <article className="out"><p>Bid-support zone MC</p><strong data-testid="mcap-bid">{money(book.bidMarketCap)}</strong></article>
        <article className="out"><p>Spot / midpoint MC</p><strong data-testid="mcap-spot">{money(book.spotMarketCap)}</strong></article>
        <article className="out"><p>Ask-clearing zone MC</p><strong data-testid="mcap-ask">{money(book.askMarketCap)}</strong></article>
        <article className="out"><p>Visible bid depth</p><strong>{money(book.bidUsdt)}</strong></article>
        <article className="out"><p>Visible ask depth</p><strong>{money(book.askUsdt)}</strong></article>
      </div>
      <div className="zone-band" aria-hidden="true">
        {span !== null ? <i style={{ left: "0%", width: "100%" }} /> : null}
        {spotAt !== null ? <span className="zone-mark" style={{ left: `${spotAt}%` }} /> : null}
      </div>
      <p className="sub">The band runs from bid-support MC to ask-clearing MC. The mark is spot MC. Visible USDT depth is only the returned book, so a thin print stays small.</p>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Zone</th>
              <th>VWAP</th>
              <th>USDT depth</th>
              <th>Market cap</th>
            </tr>
          </thead>
          <tbody>
            {book.zones.map((zone) => (
              <tr key={zone.id} data-testid={`zone-${zone.id}`}>
                <td>{zone.label}</td>
                <td>{zone.price === null ? "—" : formatPrice(zone.price)}</td>
                <td>{money(zone.usdt)}</td>
                <td>{money(zone.marketCap)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
