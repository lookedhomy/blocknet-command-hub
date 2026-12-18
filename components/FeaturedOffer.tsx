"use client";

import { Connection, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { useState } from "react";
import { sendEvmValue } from "@/components/launch/evm-tx";
import { signPayer } from "@/components/launch/wallet-sign";
import { asEip1193, type WalletSession } from "@/components/trade/session";
import { WalletBar } from "@/components/trade/WalletBar";
import { DEFAULT_EVM_FEE_WALLET, FEATURED_EVM_WEI, FEATURED_SOL_LAMPORTS, KIT_EVM_WEI, KIT_SOL_LAMPORTS, LISTING_FEE_SOL_WALLET } from "@/lib/fees";
import { SOLANA_RPC } from "@/lib/listings/chains";
import { CATEGORIES, LISTING_CHAINS, normalizeAddress, tokenName, type Category, type ListingChain } from "@/lib/listings/model";

type Tier = "featured" | "kit";

function weiLabel(wei: bigint): string {
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

const PRICES: Record<Tier, { sol: number; evm: bigint; title: string; detail: string }> = {
  featured: {
    sol: FEATURED_SOL_LAMPORTS,
    evm: FEATURED_EVM_WEI,
    title: "Featured Market Slot",
    detail: "A verified payment marks an existing checked token as boosted, so it sorts above unpaid community listings.",
  },
  kit: {
    sol: KIT_SOL_LAMPORTS,
    evm: KIT_EVM_WEI,
    title: "Full Launch-in-a-Box Kit",
    detail: "The same pin, plus a text pack you copy into your own CoinGecko and MiningPoolStats forms. This hub does not submit those forms.",
  },
};

type LegacySigner = { signTransaction: (tx: Transaction) => Promise<Transaction> };

async function sendSol(session: WalletSession, lamports: number): Promise<string> {
  const lookup = session.lookup();
  const signTransaction = lookup && typeof lookup === "object" && "signTransaction" in lookup ? (lookup as { signTransaction?: unknown }).signTransaction : null;
  if (typeof signTransaction !== "function") throw new Error("this Solana wallet cannot sign the transfer");
  const signer: LegacySigner = { signTransaction: signTransaction as LegacySigner["signTransaction"] };
  const connection = new Connection(SOLANA_RPC, "confirmed");
  const from = new PublicKey(session.address);
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(LISTING_FEE_SOL_WALLET), lamports }));
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = from;
  tx.recentBlockhash = latest.blockhash;
  const signed = await signer.signTransaction(tx);
  const signature = await connection.sendRawTransaction(signed.serialize());
  await connection.confirmTransaction({ signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }, "confirmed");
  return signature;
}

function kitText(name: string, chain: string, address: string): string {
  return [
    `Project: ${name}`,
    `Chain: ${chain || "—"}`,
    `Address: ${address || "—"}`,
    "CoinGecko: submit the name, symbol, contract, and chain from your own explorer page. This hub does not file the form.",
    "MiningPoolStats: only a proof-of-work chain with a public pool belongs there. ERC-20 and SPL tokens are not Blocknet miners.",
    "Graphics: use the listing card on the token page. It is drawn in the browser.",
    "Blocknet Seine commands stay on the Mining tab. They mine BNT, not this token.",
  ].join("\n");
}

export function FeaturedOffer() {
  const [session, setSession] = useState<WalletSession | null>(null);
  const [tier, setTier] = useState<Tier>("featured");
  const [chain, setChain] = useState<ListingChain>("base");
  const [tokenChain, setTokenChain] = useState<ListingChain>("solana");
  const [tokenAddress, setTokenAddress] = useState("");
  const [projectName, setProjectName] = useState("");
  const [category, setCategory] = useState<Category>("AI");
  const [agreed, setAgreed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pack, setPack] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const price = PRICES[tier];
  const solText = `${price.sol / 1_000_000_000} SOL`;
  const ethText = `${weiLabel(price.evm)} ETH`;

  async function pay() {
    if (!agreed) {
      setNote("Read the amount and the recipient, then check the disclosure. The wallet still has to confirm.");
      return;
    }
    if (!session) {
      setNote("Connect the wallet that will pay. The transfer leaves that wallet directly.");
      return;
    }
    const cleanProject = tokenName(projectName);
    if (!cleanProject) {
      setNote("Enter a project name of letters and numbers.");
      return;
    }
    setPending(true);
    setNote(chain === "solana"
      ? `Your wallet will send ${solText} to ${LISTING_FEE_SOL_WALLET}. Decline the prompt to cancel. This page cannot refund it.`
      : `Your wallet will send ${ethText} to ${DEFAULT_EVM_FEE_WALLET}. Decline the prompt to cancel. Gas is shown by the wallet. This page cannot refund it.`);
    let transferSent = false;
    try {
      let tx = "";
      if (chain === "solana") {
        if (session.family !== "solana") throw new Error("Connect a Solana wallet for this SOL transfer.");
        tx = await sendSol(session, price.sol);
      } else {
        const provider = asEip1193(session.lookup());
        if (!provider || session.family !== "evm") throw new Error("Connect an EVM wallet for this ETH transfer.");
        tx = await sendEvmValue(provider, session.address, chain, price.evm);
      }
      transferSent = true;
      const cleanToken = tokenAddress ? normalizeAddress(tokenChain, tokenAddress) : "";
      if (tokenAddress && !cleanToken) throw new Error("that token address was rejected");
      setNote("Sign the message that names this wallet as the payer. The address alone is not accepted.");
      const proof = await signPayer(session, {
        chain,
        tx,
        tier,
        tokenChain: cleanToken ? tokenChain : "",
        token: cleanToken ?? "",
        project: cleanProject,
        category,
        description: "",
        website: "",
      });
      const response = await fetch("/api/listings/feature", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier,
          chain,
          payer: proof.payer,
          tx: proof.tx,
          signature: proof.paymentSignature,
          projectName: cleanProject,
          tokenChain: cleanToken ? tokenChain : "",
          tokenAddress: cleanToken ?? "",
          category,
        }),
      });
      const body: unknown = await response.json();
      const row = body && typeof body === "object" ? (body as { ok?: boolean; error?: string; pinned?: boolean; path?: string | null }) : {};
      if (!row.ok) throw new Error(row.error ?? "the payment was not recorded");
      setNote(row.pinned && row.path ? `Payment verified. The token is pinned at ${row.path}.` : "Payment verified. No token was pinned because the address was empty or the chain read failed.");
      if (tier === "kit") setPack(kitText(projectName, tokenAddress ? tokenChain : "", tokenAddress));
    } catch (error) {
      const message = error instanceof Error ? error.message : "the payment was not sent";
      setNote(transferSent ? `${message} The transfer may already be sent. It was not recorded, and that transaction was not claimed.` : message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel" data-testid="featured-offer">
      <div className="panel-h">
        <div>
          <p className="kicker">Disclosed price</p>
          <h2>Featured Market and Launch-in-a-Box</h2>
        </div>
      </div>
      <p className="sub">These are flat transfers from your wallet to the published fee address. A listing without this payment stays free. Nothing here is held by the hub.</p>
      <div className="presets">
        {(Object.keys(PRICES) as Tier[]).map((item) => (
          <button key={item} className="preset" type="button" onClick={() => setTier(item)}>{PRICES[item].title}</button>
        ))}
      </div>
      <p>{price.detail}</p>
      <p className="note">{price.title}: {solText} to {LISTING_FEE_SOL_WALLET}, or {ethText} to {DEFAULT_EVM_FEE_WALLET}.</p>
      <WalletBar session={session} onSession={setSession} />
      <div className="presets">
        {LISTING_CHAINS.map((item) => <button key={item} className="preset" type="button" onClick={() => setChain(item)}>Pay on {item}</button>)}
      </div>
      <label className="field"><span>Project name</span><input value={projectName} maxLength={32} onChange={(event) => setProjectName(event.target.value)} /></label>
      <label className="field"><span>Token address to pin, optional</span><input value={tokenAddress} onChange={(event) => setTokenAddress(event.target.value)} /></label>
      <div className="presets">
        {LISTING_CHAINS.map((item) => <button key={item} className="preset" type="button" onClick={() => setTokenChain(item)}>Token on {item}</button>)}
      </div>
      <label className="field" style={{ maxWidth: 220 }}>
        <span>Category</span>
        <select value={category} onChange={(event) => setCategory(event.target.value as Category)}>
          {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label className="field">
        <span>
          <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
          {" "}I will sign a transfer of {chain === "solana" ? solText : ethText} to {chain === "solana" ? LISTING_FEE_SOL_WALLET : DEFAULT_EVM_FEE_WALLET}. The hub cannot reverse it.
        </span>
      </label>
      <button className="refresh" type="button" disabled={pending || !agreed} onClick={() => void pay()}>{pending ? "Waiting for wallet" : `Pay ${price.title}`}</button>
      {note ? <p className="note">{note}</p> : null}
      {pack ? <pre className="sub" data-testid="launch-pack">{pack}</pre> : null}
    </section>
  );
}
