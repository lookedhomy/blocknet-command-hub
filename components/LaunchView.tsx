"use client";

import { Connection, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { useState } from "react";
import { FeaturedOffer } from "@/components/FeaturedOffer";
import { CreateEvm } from "@/components/launch/CreateEvm";
import { CreateSolana } from "@/components/launch/CreateSolana";
import { sendListingFee } from "@/components/launch/evm-tx";
import { signLister, signPayer } from "@/components/launch/wallet-sign";
import { asEip1193, type WalletSession } from "@/components/trade/session";
import { WalletBar } from "@/components/trade/WalletBar";
import { LISTING_FEE_SOL_LAMPORTS, LISTING_FEE_SOL_WALLET } from "@/lib/fees";
import { SOLANA_RPC } from "@/lib/listings/chains";
import { CATEGORIES, httpsUrl, LISTING_CHAINS, optionalText, type Category, type ListingChain, type TokenFacts } from "@/lib/listings/model";

type LegacySigner = {
  signTransaction: (tx: Transaction) => Promise<Transaction>;
};

function isFacts(value: unknown): value is TokenFacts {
  if (!value || typeof value !== "object") return false;
  const row = value as { address?: unknown; safety?: unknown; symbol?: unknown };
  return typeof row.address === "string" && typeof row.symbol === "string" && !!row.safety && typeof row.safety === "object";
}

async function paySolBoost(session: WalletSession): Promise<string> {
  const lookup = session.lookup();
  const signTransaction = lookup && typeof lookup === "object" && "signTransaction" in lookup ? (lookup as { signTransaction?: unknown }).signTransaction : null;
  if (typeof signTransaction !== "function") throw new Error("this Solana wallet cannot sign the boost transfer");
  const signer: LegacySigner = { signTransaction: signTransaction as LegacySigner["signTransaction"] };
  const connection = new Connection(SOLANA_RPC, "confirmed");
  const from = new PublicKey(session.address);
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(LISTING_FEE_SOL_WALLET), lamports: LISTING_FEE_SOL_LAMPORTS }));
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = from;
  tx.recentBlockhash = latest.blockhash;
  const signed = await signer.signTransaction(tx);
  const signature = await connection.sendRawTransaction(signed.serialize());
  await connection.confirmTransaction({ signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }, "confirmed");
  return signature;
}

export function LaunchView() {
  const [session, setSession] = useState<WalletSession | null>(null);
  const [chain, setChain] = useState<ListingChain>("solana");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState<Category>("DeFi");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [boost, setBoost] = useState(false);
  const [facts, setFacts] = useState<TokenFacts | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function verify() {
    setPending(true);
    setNote(null);
    try {
      const response = await fetch("/api/listings/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chain, address }),
      });
      const body: unknown = await response.json();
      const row = body && typeof body === "object" ? (body as { ok?: boolean; token?: unknown; error?: string }) : {};
      if (!row.ok || !isFacts(row.token)) throw new Error(row.error ?? "the check failed");
      setFacts(row.token);
    } catch (error) {
      setFacts(null);
      setNote(error instanceof Error ? error.message : "the check failed");
    } finally {
      setPending(false);
    }
  }

  async function listToken() {
    if (!facts) {
      setNote("Check the token before saving a listing.");
      return;
    }
    setPending(true);
    let transferSent = false;
    try {
      const prior = await fetch(`/api/listings?chain=${encodeURIComponent(chain)}&address=${encodeURIComponent(facts.address)}`, { cache: "no-store" });
      const priorBody: unknown = await prior.json();
      const priorRow = priorBody && typeof priorBody === "object" ? (priorBody as { listing?: { listedBy?: string; description?: string; website?: string } | null }) : {};
      const priorListing = priorRow.listing ?? null;
      if (priorListing && (priorListing.listedBy || priorListing.description || priorListing.website)) {
        throw new Error("That token is already listed. A second save cannot replace it.");
      }
      const cleanDescription = optionalText(description, 280);
      const cleanWebsite = httpsUrl(website);
      if (cleanDescription === null || cleanWebsite === null) throw new Error("The description or website was rejected.");
      const text = { category, description: cleanDescription, website: cleanWebsite };
      const textNeedsSignature = cleanDescription !== "" || cleanWebsite !== "" || category !== "Other";
      let paymentTx = "";
      let listedBy = "";
      let listerSignature = "";
      let paymentSignature = "";
      if (boost) {
        if (!session) throw new Error("Connect the wallet that will pay the optional boost. Leave the box unchecked to list for free.");
        if (chain === "solana") {
          if (session.family !== "solana") throw new Error("Connect the Solana wallet that will send 0.005 SOL.");
          setNote(`Your wallet will send 0.005 SOL to ${LISTING_FEE_SOL_WALLET}. Decline the prompt to cancel.`);
          paymentTx = await paySolBoost(session);
          transferSent = true;
        } else {
          const provider = asEip1193(session.lookup());
          if (!provider || session.family !== "evm") throw new Error("Connect the EVM wallet that will send 0.0005 ETH.");
          setNote("Your wallet will send 0.0005 ETH to 0xf13a411b288a584D6A4181903857Ba971232D6E3. Decline the prompt to cancel.");
          paymentTx = await sendListingFee(provider, session.address, chain);
          transferSent = true;
        }
        setNote("Sign the message that names this wallet as the payer. The address alone is not accepted.");
        const proof = await signPayer(session, { chain, tx: paymentTx, tier: "boost", tokenChain: chain, token: facts.address, project: "", ...text });
        listedBy = proof.payer;
        paymentTx = proof.tx;
        paymentSignature = proof.paymentSignature;
      } else if (session && ((chain === "solana" && session.family === "solana") || (chain !== "solana" && session.family === "evm"))) {
        setNote(textNeedsSignature
          ? "Sign the message to save this category, description, and website."
          : "Sign the message to attach this wallet as the lister. Decline to file the token under Other with no text.");
        try {
          const proof = await signLister(session, chain, facts.address, text);
          listedBy = proof.lister;
          listerSignature = proof.listerSignature;
        } catch (error) {
          if (textNeedsSignature) throw error instanceof Error ? error : new Error("A wallet signature is required before a category, description, or website can be saved.");
          listedBy = "";
          listerSignature = "";
        }
      } else if (textNeedsSignature) {
        throw new Error("Connect the wallet for this chain and sign before a category, description, or website can be saved.");
      }
      const response = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chain,
          address: facts.address,
          category: text.category,
          description: text.description,
          website: text.website,
          listedBy,
          listerSignature,
          paymentTx,
          paymentSignature,
        }),
      });
      const body: unknown = await response.json();
      const row = body && typeof body === "object" ? (body as { ok?: boolean; error?: string; path?: string }) : {};
      if (!row.ok || !row.path) throw new Error(row.error ?? "the listing was not saved");
      window.location.assign(row.path);
    } catch (error) {
      const message = error instanceof Error ? error.message : "the listing was not saved";
      setNote(transferSent ? `${message} The transfer may already be sent. The listing was not saved, and that transaction was not claimed.` : message);
      setPending(false);
    }
  }

  return (
    <section data-testid="launch-root">
      <div className="panel">
        <div className="panel-h"><div><p className="kicker">Permissionless</p><h2>Launch & List</h2></div></div>
        <p className="sub">Paste an existing mint or contract, or create a new fixed supply. A standard listing is free. Saving a category other than Other, a description, or a website needs a signature from the wallet for that chain. The boost is a separate on-chain transfer you can leave off.</p>
        <WalletBar session={session} onSession={setSession} />
      </div>
      <section className="panel">
        <h2>List an existing token</h2>
        <div className="presets">
          {LISTING_CHAINS.map((item) => <button key={item} className="preset" type="button" onClick={() => setChain(item)}>{item}</button>)}
        </div>
        <label className="field"><span>Mint or contract</span><input value={address} onChange={(event) => setAddress(event.target.value)} placeholder={chain === "solana" ? "SPL mint" : "0x contract"} /></label>
        <button className="refresh" type="button" data-testid="launch-verify" disabled={pending} onClick={() => void verify()}>{pending ? "Checking" : "Check token"}</button>
        {facts ? (
          <div data-testid="safety-summary">
            <p className="price">{facts.symbol} <span className="unit">{facts.name}</span></p>
            <ul className="safety">
              {facts.safety.checks.map((check) => <li key={check.id} className={check.ok ? "ok" : "bad"}>{check.label}</li>)}
            </ul>
            {facts.safety.warnings.map((warning) => <p key={warning} className="note">{warning}</p>)}
          </div>
        ) : null}
        <label className="field" style={{ maxWidth: 220 }}>
          <span>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value as Category)}>
            {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="field"><span>Description</span><input value={description} maxLength={280} onChange={(event) => setDescription(event.target.value)} /></label>
        <label className="field"><span>HTTPS website</span><input value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://" /></label>
        <label className="field">
          <span>
            <input type="checkbox" checked={boost} onChange={(event) => setBoost(event.target.checked)} />
            {" "}Optional boost. Solana sends 0.005 SOL to {LISTING_FEE_SOL_WALLET}. EVM sends 0.0005 ETH to 0xf13a411b288a584D6A4181903857Ba971232D6E3.
          </span>
        </label>
        <button className="refresh" type="button" disabled={pending || !facts} onClick={() => void listToken()}>Save listing</button>
        {note ? <p className="note">{note}</p> : null}
      </section>
      <CreateSolana session={session} />
      <CreateEvm session={session} />
      <FeaturedOffer />
    </section>
  );
}
