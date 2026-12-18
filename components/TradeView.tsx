"use client";

import { VersionedTransaction } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { ReownConnect } from "@/components/trade/ReownConnect";
import { asEip1193, asSolanaSigner, sendEvmCall, type Eip1193, type WalletSession } from "@/components/trade/session";
import { fillAsks } from "@/lib/bnt-fill";
import { ASSETS, BUY_USDT_PRESETS, assetById, formatBaseUnits, quoteRail } from "@/lib/dex/catalog";
import type { DexQuote } from "@/lib/dex/types";
import { formatFixed, formatPrice, formatUsd } from "@/lib/format";
import { safeTradeUrl, walletConnectProjectId } from "@/lib/fees";
import type { Level } from "@/lib/types";

type InjectedWindow = Window & {
  phantom?: { solana?: SolanaInjected; ethereum?: Eip1193 };
  solana?: SolanaInjected;
  ethereum?: Eip1193 & { isMetaMask?: boolean; isPhantom?: boolean };
  solflare?: SolanaInjected;
  backpack?: SolanaInjected;
};

type SolanaInjected = {
  isPhantom?: boolean;
  connect: () => Promise<{ publicKey: { toString(): string } }>;
  disconnect?: () => Promise<void>;
  signTransaction: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
};

const PROJECT_ID = walletConnectProjectId(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID);
const SAFETRADE = safeTradeUrl(process.env.NEXT_PUBLIC_SAFETRADE_REF_URL);

function bytesFromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function isQuotePayload(value: unknown): value is { ok: true; quote: DexQuote } {
  if (!value || typeof value !== "object") return false;
  const row = value as { ok?: unknown; quote?: unknown };
  return row.ok === true && !!row.quote && typeof row.quote === "object" && "outAmount" in row.quote;
}

async function connectSolana(provider: SolanaInjected, source: string): Promise<WalletSession> {
  const result = await provider.connect();
  return { family: "solana", address: result.publicKey.toString(), source, lookup: () => provider };
}

async function connectEvm(provider: Eip1193, source: string): Promise<WalletSession> {
  const accounts = await provider.request({ method: "eth_requestAccounts" });
  const first = Array.isArray(accounts) && typeof accounts[0] === "string" ? accounts[0] : "";
  if (!first) throw new Error("the wallet did not return an account");
  return { family: "evm", address: first, source, lookup: () => provider };
}

export function TradeView({ active, asks }: { active: boolean; asks: Level[] }) {
  const [fromId, setFromId] = useState("sol-sol");
  const [toId, setToId] = useState("sol-usdc");
  const [amount, setAmount] = useState("0.1");
  const [usdt, setUsdt] = useState("100");
  const [session, setSession] = useState<WalletSession | null>(null);
  const [quote, setQuote] = useState<DexQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [signNote, setSignNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [injected, setInjected] = useState<InjectedWindow | null>(null);

  const from = assetById(fromId);
  const to = assetById(toId);
  const rail = from && to ? quoteRail(from, to) : null;
  const canBuild = Boolean(session && from && session.family === from.family);
  const usdtAmount = Number(usdt);
  const fill = fillAsks(asks, usdtAmount);

  useEffect(() => {
    setInjected(window as InjectedWindow);
  }, []);

  useEffect(() => {
    if (!active || !from || !to || !rail) return;
    const controller = new AbortController();
    const handle = window.setTimeout(() => {
      const params = new URLSearchParams({ from: from.id, to: to.id, amount });
      setPending(true);
      void fetch(`/api/dex/quote?${params.toString()}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          const body: unknown = await response.json();
          if (!isQuotePayload(body)) {
            const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "quote failed";
            setQuote(null);
            setQuoteError(message);
            return;
          }
          setQuote(body.quote);
          setQuoteError(null);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setQuote(null);
          setQuoteError(error instanceof Error ? error.message : "quote failed");
        })
        .finally(() => {
          if (!controller.signal.aborted) setPending(false);
        });
    }, 400);
    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [active, from, to, rail, amount]);

  async function sign() {
    if (!session || !from || !to) return;
    setSignNote(null);
    const taker = session.family === from.family ? session.address : null;
    const dest = session.family === to.family && session.family !== from.family ? session.address : null;
    const params = new URLSearchParams({ from: from.id, to: to.id, amount });
    if (taker) params.set("taker", taker);
    if (dest) params.set("dest", dest);
    let built: DexQuote;
    try {
      const response = await fetch(`/api/dex/quote?${params.toString()}`, { cache: "no-store" });
      const body: unknown = await response.json();
      if (!isQuotePayload(body)) {
        const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "quote failed";
        throw new Error(message);
      }
      built = body.quote;
      setQuote(built);
    } catch (error) {
      setSignNote(error instanceof Error ? error.message : "the build quote failed");
      return;
    }
    try {
      if (built.execution === "jupiter" && built.solanaTransaction && built.requestId) {
        const signer = asSolanaSigner(session.lookup());
        if (!signer || session.family !== "solana") throw new Error("connect the Solana wallet that should sign this swap");
        const transaction = VersionedTransaction.deserialize(bytesFromBase64(built.solanaTransaction));
        const signed = await signer.signTransaction(transaction);
        const response = await fetch("/api/dex/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ signedTransaction: bytesToBase64(signed.serialize()), requestId: built.requestId }),
        });
        const body: unknown = await response.json();
        const row = body && typeof body === "object" ? (body as { ok?: boolean; signature?: string; error?: string }) : {};
        if (!row.ok) throw new Error(row.error ?? "Jupiter did not land the transaction");
        setSignNote(row.signature ? `Landed ${row.signature}` : "The wallet signed and Jupiter accepted the transaction.");
        return;
      }
      if (built.execution === "evm" && built.evmCall) {
        const provider = asEip1193(session.lookup());
        if (!provider || session.family !== "evm") throw new Error("connect the EVM wallet that should sign this swap");
        const hash = await sendEvmCall(provider, session.address, built.evmCall);
        setSignNote(`Submitted ${hash}. The wallet broadcast this exact quote transaction.`);
        return;
      }
      if (built.btcPsbt) {
        setSignNote("Native BTC quote. Copy the unchanged PSBT below. This hub does not broadcast it.");
        return;
      }
      throw new Error("this quote has no transaction for the connected wallet");
    } catch (error) {
      setSignNote(error instanceof Error ? error.message : "the wallet rejected the request");
    }
  }

  return (
    <div className="stack">
      <section className="callout" data-testid="bnt-warning">
        <strong>Native Blocknet Privacy (BNT) is its own chain.</strong>
        <p>
          It is not an ERC-20 and not an SPL token. Do not buy a token named BNT on Ethereum, Solana, or any other network. Those contracts are not this coin. This page is also not Bancor, which uses the same ticker.
        </p>
      </section>

      <section className="panel">
        <div className="panel-h">
          <div>
            <p className="kicker">Zero custody</p>
            <h2>Wallets</h2>
          </div>
          {session ? <button className="refresh" type="button" onClick={() => setSession(null)}>Disconnect</button> : null}
        </div>
        <p className="sub">Private keys and seed phrases stay in the wallet. You can read quotes before connecting. Nothing here is a custom token contract.</p>
        <div className="presets" style={{ marginTop: 12 }}>
          <button
            className="preset"
            type="button"
            onClick={() => {
              const provider = injected?.phantom?.solana ?? injected?.solana;
              if (!provider) {
                setSignNote("Phantom is not available in this browser");
                return;
              }
              void connectSolana(provider, "Phantom").then(setSession).catch(showSign(setSignNote));
            }}
          >
            Phantom Solana
          </button>
          <button className="preset" type="button" onClick={() => void connectIf(injected?.phantom?.ethereum, "Phantom EVM", setSession, setSignNote)}>
            Phantom EVM
          </button>
          <button className="preset" type="button" onClick={() => void connectIf(injected?.ethereum, injected?.ethereum?.isMetaMask ? "MetaMask" : "Injected EVM", setSession, setSignNote)}>
            {injected?.ethereum?.isMetaMask ? "MetaMask" : "Injected EVM"}
          </button>
          {injected?.solflare ? <button className="preset" type="button" onClick={() => void connectSolana(injected.solflare as SolanaInjected, "Solflare").then(setSession).catch(showSign(setSignNote))}>Solflare</button> : null}
          {injected?.backpack ? <button className="preset" type="button" onClick={() => void connectSolana(injected.backpack as SolanaInjected, "Backpack").then(setSession).catch(showSign(setSignNote))}>Backpack</button> : null}
        </div>
        {PROJECT_ID ? <div style={{ marginTop: 10 }}><ReownConnect projectId={PROJECT_ID} onSession={setSession} /></div> : <p className="note">WalletConnect is off until NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is a 32-character project id. Phantom and other injected wallets still connect.</p>}
        <p className="meta-row" style={{ marginTop: 10 }}>{session ? `${session.source} · ${session.family} · ${session.address}` : "No wallet connected"}</p>
      </section>

      <section className="panel">
        <div className="panel-h">
          <div>
            <p className="kicker">Step 1</p>
            <h2>Swap to USDT, or any allowlisted pair</h2>
          </div>
          <p className="sub">{pending ? "Quoting" : rail === "jupiter" ? "Jupiter" : rail === "lifi" ? "LI.FI" : "Choose a pair"}</p>
        </div>
        <p className="sub">Solana and EVM prices load before a wallet connects. Native BTC waits for a Bitcoin wallet, because LI.FI quotes from that wallet&apos;s UTXOs. This page does not substitute another address.</p>
        <div className="presets">
          {BUY_USDT_PRESETS.map((preset) => (
            <button key={preset.id} className="preset" type="button" onClick={() => { setFromId(preset.from); setToId(preset.to); setAmount(preset.amount); }}>
              {preset.label}
            </button>
          ))}
        </div>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <label className="field">
            <span>From</span>
            <select value={fromId} onChange={(event) => setFromId(event.target.value)}>
              {ASSETS.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.chainName}</option>)}
            </select>
          </label>
          <label className="field">
            <span>To</span>
            <select value={toId} onChange={(event) => setToId(event.target.value)}>
              {ASSETS.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.chainName}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Amount</span>
            <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </label>
        </div>
        {quoteError ? <p className="warn">{quoteError}</p> : null}
        {quote ? (
          <div className="quote-box" data-testid="dex-quote">
            <p className="price" data-testid="dex-out">{formatBaseUnits(quote.outAmount, quote.outDecimals)} <span className="unit">{quote.outSymbol}</span></p>
            <p className="badge" data-testid="fee-badge">{quote.integratorLabel}</p>
            <div className="meta-row">
              <span>In {formatBaseUnits(quote.inAmount, quote.inDecimals)} {quote.inSymbol}</span>
              <span>Rail {quote.rail}</span>
              <span>Impact {quote.priceImpact === null ? "—" : quote.priceImpact}</span>
              <span>Route {quote.routeLabels.join(" → ") || "—"}</span>
              <span>Integrator {quote.integratorBps} bps</span>
              <span>Recipient {quote.integratorRecipient ?? "none"}</span>
            </div>
            {quote.upstreamFees.length > 0 ? (
              <ul className="fee-list">
                {quote.upstreamFees.map((fee) => <li key={`${fee.name}-${fee.detail}`}>{fee.name}{fee.detail ? ` · ${fee.detail}` : ""}</li>)}
              </ul>
            ) : null}
            {quote.note ? <p className="note">{quote.note}</p> : null}
            {quote.btcPsbt ? (
              <button
                className="refresh"
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(quote.btcPsbt?.data ?? "").then(() => setCopied(true));
                }}
              >
                {copied ? "PSBT copied" : "Copy unchanged BTC PSBT"}
              </button>
            ) : null}
          </div>
        ) : null}
        {canBuild ? <button className="refresh" type="button" onClick={() => void sign()}>Build and sign in wallet</button> : null}
        {signNote ? <p className="note">{signNote}</p> : null}
      </section>

      <section className="panel">
        <div className="panel-h">
          <div>
            <p className="kicker">Step 2</p>
            <h2>SafeTrade BNT/USDT fill</h2>
          </div>
        </div>
        <p className="sub">This walks the live ask side of the hub&apos;s SafeTrade book. It is an estimate of buying BNT with USDT, not an order this site can place.</p>
        <label className="field" style={{ maxWidth: 220, marginTop: 12 }}>
          <span>USDT to spend</span>
          <input inputMode="decimal" value={usdt} onChange={(event) => setUsdt(event.target.value)} />
        </label>
        <div className="outputs" style={{ marginTop: 12 }}>
          <article className="out"><p>Est. BNT</p><strong data-testid="bnt-fill">{fill && fill.bnt > 0 ? formatFixed(fill.bnt, 4) : "—"}</strong></article>
          <article className="out"><p>Average ask</p><strong>{fill?.averagePrice === null || fill?.averagePrice === undefined ? "—" : formatPrice(fill.averagePrice)}</strong></article>
          <article className="out"><p>Price impact</p><strong>{fill?.impactPct === null || fill?.impactPct === undefined ? "—" : `${formatFixed(fill.impactPct, 2)}%`}</strong></article>
          <article className="out"><p>Unfilled USDT</p><strong>{fill ? formatUsd(fill.unfilledUsdt, 2) : "—"}</strong></article>
        </div>
        <p className="note">Deposit USDT to SafeTrade only with the memo shown on your own SafeTrade deposit page. A transfer without that memo can be lost. This hub never creates or stores the memo.</p>
        <p><a href={SAFETRADE} target="_blank" rel="noreferrer noopener">Trade BNT/USDT on SafeTrade</a></p>
      </section>

      <section className="banner">
        <h2>Coming with Faraday: native post-quantum VEIL atomic swaps</h2>
        <p>Faraday is the planned upgrade that adds PQ VEIL atomic swaps on Blocknet itself. Until that ships, native BNT still settles on SafeTrade. This tab does not wrap BNT into an IOU on another chain.</p>
        <p><a href="https://blocknetcrypto.com/#faraday">Faraday notes</a></p>
      </section>
    </div>
  );
}

function showSign(setSignNote: (value: string) => void) {
  return (error: unknown) => setSignNote(error instanceof Error ? error.message : "the wallet rejected the request");
}

async function connectIf(provider: Eip1193 | undefined, source: string, setSession: (session: WalletSession) => void, setSignNote: (value: string) => void) {
  try {
    if (!provider) throw new Error(`${source} is not available in this browser`);
    setSession(await connectEvm(provider, source));
    setSignNote("");
  } catch (error) {
    showSign(setSignNote)(error);
  }
}
