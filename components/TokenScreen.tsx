"use client";

import { useEffect, useState } from "react";
import { ListingCardButton } from "@/components/ListingCardButton";
import { asEip1193, asSolanaSigner, sendEvmCall, type WalletSession } from "@/components/trade/session";
import { WalletBar } from "@/components/trade/WalletBar";
import { poolLinks } from "@/lib/listings/chains";
import type { StoredListing, TokenFacts } from "@/lib/listings/model";
import type { DexQuote } from "@/lib/dex/types";
import { formatBaseUnits } from "@/lib/dex/catalog";
import { AUDIT_REPO_URL } from "@/lib/fees";
import { formatFixed, formatUsd } from "@/lib/format";
import type { Level, MarketData } from "@/lib/types";
import { VersionedTransaction } from "@solana/web3.js";

type Model =
  | { kind: "bnt"; market: MarketData | null }
  | { kind: "token"; facts: TokenFacts; listing: StoredListing | null };

function dash(value: number | null | undefined, digits = 2): string {
  return value === null || value === undefined ? "—" : formatUsd(value, digits);
}

function Book({ bids, asks }: { bids: Level[]; asks: Level[] }) {
  if (bids.length === 0 && asks.length === 0) return <p className="sub">No public bid/ask ladder was found. An AMM pool does not publish an order book.</p>;
  return (
    <div className="split">
      <div>
        <p className="kicker">Bids</p>
        <ul className="fee-list">{bids.slice(0, 8).map((level) => <li key={`b-${level.price}`}>{formatFixed(level.price, 6)} · {formatFixed(level.amount, 4)}</li>)}</ul>
      </div>
      <div>
        <p className="kicker">Asks</p>
        <ul className="fee-list">{asks.slice(0, 8).map((level) => <li key={`a-${level.price}`}>{formatFixed(level.price, 6)} · {formatFixed(level.amount, 4)}</li>)}</ul>
      </div>
    </div>
  );
}

function SwapBox({ facts }: { facts: TokenFacts }) {
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [quote, setQuote] = useState<"native" | "usdc">("usdc");
  const [amount, setAmount] = useState("1");
  const [result, setResult] = useState<DexQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<WalletSession | null>(null);
  const canQuote = facts.decimals !== null && facts.found;
  const canBuild = Boolean(session && ((facts.chain === "solana" && session.family === "solana") || (facts.chain !== "solana" && session.family === "evm")));

  useEffect(() => {
    if (!canQuote || facts.decimals === null) return;
    const handle = window.setTimeout(() => {
      const params = new URLSearchParams({
        chain: facts.chain,
        token: facts.address,
        side,
        quote,
        amount,
        decimals: String(facts.decimals),
        symbol: facts.symbol,
      });
      void fetch(`/api/dex/quote/listed?${params.toString()}`, { cache: "no-store" })
        .then(async (response) => {
          const body: unknown = await response.json();
          const row = body && typeof body === "object" ? (body as { ok?: boolean; quote?: DexQuote; error?: string }) : {};
          if (!row.ok || !row.quote) {
            setResult(null);
            setError(row.error ?? "quote failed");
            return;
          }
          setResult(row.quote);
          setError(null);
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "quote failed"));
    }, 500);
    return () => window.clearTimeout(handle);
  }, [amount, canQuote, facts.address, facts.chain, facts.decimals, facts.symbol, quote, side]);

  async function sign() {
    if (!session || facts.decimals === null) return;
    const params = new URLSearchParams({
      chain: facts.chain,
      token: facts.address,
      side,
      quote,
      amount,
      decimals: String(facts.decimals),
      symbol: facts.symbol,
      taker: session.address,
    });
    let built: DexQuote;
    try {
      const response = await fetch(`/api/dex/quote/listed?${params.toString()}`, { cache: "no-store" });
      const body: unknown = await response.json();
      const row = body && typeof body === "object" ? (body as { ok?: boolean; quote?: DexQuote; error?: string }) : {};
      if (!row.ok || !row.quote) throw new Error(row.error ?? "quote failed");
      built = row.quote;
      setResult(built);
    } catch (err) {
      setError(err instanceof Error ? err.message : "the build quote failed");
      return;
    }
    try {
      if (built.execution === "jupiter" && built.solanaTransaction && built.requestId) {
        const signer = asSolanaSigner(session.lookup());
        if (!signer) throw new Error("connect the Solana wallet that should sign");
        const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(built.solanaTransaction), (char) => char.charCodeAt(0)));
        const signed = await signer.signTransaction(tx);
        let binary = "";
        for (const byte of signed.serialize()) binary += String.fromCharCode(byte);
        const response = await fetch("/api/dex/execute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ signedTransaction: btoa(binary), requestId: built.requestId }) });
        const body: unknown = await response.json();
        const row = body && typeof body === "object" ? (body as { ok?: boolean; error?: string; signature?: string }) : {};
        if (!row.ok) throw new Error(row.error ?? "Jupiter did not land the swap");
        setError(row.signature ? `Landed ${row.signature}` : "Signed and submitted.");
        return;
      }
      if (built.execution === "evm" && built.evmCall) {
        const provider = asEip1193(session.lookup());
        if (!provider || session.family !== "evm") throw new Error("connect the EVM wallet that should sign");
        const hash = await sendEvmCall(provider, session.address, built.evmCall);
        setError(`Submitted ${hash}`);
        return;
      }
      throw new Error("connect a wallet before a transaction is built");
    } catch (err) {
      setError(err instanceof Error ? err.message : "the wallet rejected the request");
    }
  }

  return (
    <section className="panel">
      <div className="panel-h"><div><p className="kicker">Swap</p><h2>Non-custodial quote</h2></div></div>
      <p className="sub">Solana uses Jupiter. EVM uses LI.FI. The integrator fee is the same rule as the Trade tab, and it is shown on the quote.</p>
      <div className="presets">
        <button className="preset" type="button" onClick={() => setSide("buy")}>Buy</button>
        <button className="preset" type="button" onClick={() => setSide("sell")}>Sell</button>
        <button className="preset" type="button" onClick={() => setQuote("native")}>Native</button>
        <button className="preset" type="button" onClick={() => setQuote("usdc")}>USDC</button>
      </div>
      <label className="field" style={{ maxWidth: 220, marginTop: 12 }}>
        <span>Amount</span>
        <input value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label>
      <WalletBar session={session} onSession={setSession} />
      {error ? <p className="warn">{error}</p> : null}
      {result ? (
        <div data-testid="token-quote">
          <p className="price">{formatBaseUnits(result.outAmount, result.outDecimals)} <span className="unit">{result.outSymbol}</span></p>
          <p className="badge" data-testid="token-fee">{result.integratorLabel}</p>
          {canBuild ? <button className="refresh" type="button" onClick={() => void sign()}>Build and sign in wallet</button> : null}
        </div>
      ) : null}
      {!canQuote ? <p className="warn">Decimals were not read from the chain, so this page will not build a swap.</p> : null}
    </section>
  );
}

export function TokenScreen({ model }: { model: Model }) {
  if (model.kind === "bnt") {
    const market = model.market;
    return (
      <main className="shell" data-testid="token-page">
        <p className="kicker">Flagship</p>
        <h1 data-testid="token-symbol">BNT</h1>
        <p className="identity">Native Blocknet Privacy. Its own chain. Not an ERC-20. Not an SPL token. Not Bancor.</p>
        <p className="price" data-testid="token-price">{market?.price === null || market?.price === undefined ? "—" : market.price.toFixed(6)} <span className="unit">USDT</span></p>
        <div className="meta-row">
          <span>24h {market?.changePct === null || market?.changePct === undefined ? "—" : `${formatFixed(market.changePct, 2)}%`}</span>
          <span>Volume {dash(market?.volumeQuote ?? null)}</span>
          <span>High {market?.high ?? "—"}</span>
          <span>Low {market?.low ?? "—"}</span>
        </div>
        <section className="panel"><h2>SafeTrade book</h2><Book bids={market?.bids ?? []} asks={market?.asks ?? []} /></section>
        <ListingCardButton symbol="BNT" name="Blocknet Privacy" chain="blocknet" path="/token/blocknet/bnt" flagship />
        <p><a href="/#market">Back to the hub</a> · <a href="https://safetrade.com/crypto/bnt">Trade on SafeTrade</a></p>
      </main>
    );
  }
  const { facts, listing } = model;
  const links = poolLinks(facts.chain, facts.address);
  return (
    <main className="shell" data-testid="token-page">
      <p className="kicker">{listing ? listing.category : "Unlisted view"} · {facts.chain}</p>
      <h1 data-testid="token-symbol">{facts.symbol}</h1>
      <p className="identity">{facts.name}. Community page. Not native Blocknet (BNT).</p>
      {listing?.description ? <p>{listing.description}</p> : null}
      {listing?.website && listing.website.startsWith("https://") ? <p><a href={listing.website}>{listing.website}</a></p> : null}
      <p className="price" data-testid="token-price">{dash(facts.spot.priceUsd, 6)} <span className="unit">USD</span></p>
      <div className="meta-row">
        <span>24h {facts.spot.change24h === null ? "—" : `${formatFixed(facts.spot.change24h, 2)}%`}</span>
        <span>Volume {dash(facts.spot.volume24h)}</span>
        <span>Liquidity {dash(facts.spot.liquidityUsd)}</span>
        <span>FDV {dash(facts.spot.fdv)}</span>
        <span>Mcap {dash(facts.spot.marketCap)}</span>
      </div>
      <section className="panel" data-testid="safety-summary">
        <h2>Safety check</h2>
        <ul className="safety">
          {facts.safety.checks.map((check) => <li key={check.id} className={check.ok ? "ok" : "bad"}>{check.label}</li>)}
        </ul>
        {facts.safety.warnings.map((warning) => <p key={warning} className="note">{warning}</p>)}
        <p><a href={AUDIT_REPO_URL}>Source audit</a></p>
      </section>
      <SwapBox facts={facts} />
      <section className="panel">
        <h2>Order book and pool seeding</h2>
        <Book bids={[]} asks={[]} />
        <div className="presets">
          {links.map((link) => <a key={link.href} className="preset" href={link.href} target="_blank" rel="noreferrer noopener">{link.label}</a>)}
        </div>
      </section>
      <ListingCardButton symbol={facts.symbol} name={facts.name} chain={facts.chain} path={`/token/${facts.chain}/${facts.address}`} flagship={false} />
      <p><a href="/#markets">Markets</a> · <a href="/#launch">Launch & List</a></p>
    </main>
  );
}
