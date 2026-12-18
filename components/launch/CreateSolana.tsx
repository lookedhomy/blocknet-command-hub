"use client";

import { useState } from "react";
import {
  AuthorityType,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createInitializeMint2Instruction,
  createMintToInstruction,
  createSetAuthorityInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { signLister, signPayer } from "@/components/launch/wallet-sign";
import type { WalletSession } from "@/components/trade/session";
import { toBaseUnits } from "@/lib/dex/catalog";
import { LISTING_FEE_SOL_LAMPORTS, LISTING_FEE_SOL_WALLET } from "@/lib/fees";
import { SOLANA_RPC } from "@/lib/listings/chains";
import { CATEGORIES, tokenName, tokenSymbol, type Category } from "@/lib/listings/model";

type LegacySigner = {
  signTransaction: (tx: Transaction) => Promise<Transaction>;
};

function legacySigner(value: unknown): LegacySigner | null {
  if (!value || typeof value !== "object" || !("signTransaction" in value)) return null;
  const signTransaction = (value as { signTransaction?: unknown }).signTransaction;
  if (typeof signTransaction !== "function") return null;
  return { signTransaction: signTransaction as LegacySigner["signTransaction"] };
}

export function CreateSolana({ session }: { session: WalletSession | null }) {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [decimals, setDecimals] = useState("9");
  const [supply, setSupply] = useState("1000000");
  const [revokeMint, setRevokeMint] = useState(true);
  const [revokeFreeze, setRevokeFreeze] = useState(true);
  const [boost, setBoost] = useState(false);
  const [category, setCategory] = useState<Category>("Other");
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const ready = session?.family === "solana";

  async function create() {
    if (!session || session.family !== "solana") {
      setNote("Connect a Solana wallet. The mint key is created in this browser and never sent to the server.");
      return;
    }
    const cleanName = tokenName(name);
    const cleanSymbol = tokenSymbol(symbol);
    const places = Number(decimals);
    if (!cleanName || !cleanSymbol || !Number.isInteger(places) || places < 0 || places > 9) {
      setNote("Use a name, a symbol of letters and numbers, and 0 to 9 decimals.");
      return;
    }
    const amount = toBaseUnits(supply, places);
    if (!amount || BigInt(amount) > 18446744073709551615n) {
      setNote("That supply does not fit a Solana mint.");
      return;
    }
    const signer = legacySigner(session.lookup());
    if (!signer) {
      setNote("This Solana wallet cannot sign the mint transaction.");
      return;
    }
    setPending(true);
    setNote(boost ? `Your wallet will also send 0.005 SOL to ${LISTING_FEE_SOL_WALLET}. Decline the prompt to cancel.` : "Your wallet pays the Solana network fee. Decline the prompt to cancel.");
    let chainSent = false;
    try {
      const connection = new Connection(SOLANA_RPC, "confirmed");
      const payer = new PublicKey(session.address);
      const mint = Keypair.generate();
      const ata = getAssociatedTokenAddressSync(mint.publicKey, payer);
      const rent = await connection.getMinimumBalanceForRentExemption(MINT_SIZE);
      const tx = new Transaction().add(
        SystemProgram.createAccount({ fromPubkey: payer, newAccountPubkey: mint.publicKey, space: MINT_SIZE, lamports: rent, programId: TOKEN_PROGRAM_ID }),
        createInitializeMint2Instruction(mint.publicKey, places, payer, payer),
        createAssociatedTokenAccountInstruction(payer, ata, payer, mint.publicKey),
        createMintToInstruction(mint.publicKey, ata, payer, BigInt(amount)),
      );
      if (revokeMint) tx.add(createSetAuthorityInstruction(mint.publicKey, payer, AuthorityType.MintTokens, null));
      if (revokeFreeze) tx.add(createSetAuthorityInstruction(mint.publicKey, payer, AuthorityType.FreezeAccount, null));
      if (boost) tx.add(SystemProgram.transfer({ fromPubkey: payer, toPubkey: new PublicKey(LISTING_FEE_SOL_WALLET), lamports: LISTING_FEE_SOL_LAMPORTS }));
      const latest = await connection.getLatestBlockhash("confirmed");
      tx.feePayer = payer;
      tx.recentBlockhash = latest.blockhash;
      tx.partialSign(mint);
      const signed = await signer.signTransaction(tx);
      const signature = await connection.sendRawTransaction(signed.serialize());
      await connection.confirmTransaction({ signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }, "confirmed");
      chainSent = true;
      const mintAddress = mint.publicKey.toBase58();
      setNote("Sign the message to attach this wallet. The address alone is not saved.");
      const proof = boost
        ? await signPayer(session, { chain: "solana", tx: signature, tier: "boost", tokenChain: "solana", token: mintAddress, project: "", category, description: "", website: "" })
        : await signLister(session, "solana", mintAddress, { category, description: "", website: "" });
      const response = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chain: "solana",
          address: mintAddress,
          name: cleanName,
          symbol: cleanSymbol,
          category,
          listedBy: "payer" in proof ? proof.payer : proof.lister,
          listerSignature: "listerSignature" in proof ? proof.listerSignature : "",
          paymentTx: "tx" in proof ? proof.tx : "",
          paymentSignature: "paymentSignature" in proof ? proof.paymentSignature : "",
        }),
      });
      const body: unknown = await response.json();
      const row = body && typeof body === "object" ? (body as { ok?: boolean; error?: string; path?: string }) : {};
      if (!row.ok || !row.path) throw new Error(row.error ?? "the mint landed, but the listing was not saved");
      window.location.assign(row.path);
    } catch (error) {
      const message = error instanceof Error ? error.message : "the mint was not created";
      setNote(chainSent ? `${message} The mint transaction may already be sent. The listing was not saved.` : message);
      setPending(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-h"><div><p className="kicker">Solana</p><h2>Create an SPL token</h2></div></div>
      <p className="sub">Standard Token program instructions. You sign them in Phantom. This page does not keep the mint key.</p>
      <div className="outputs">
        <label className="field"><span>Name</span><input value={name} maxLength={32} onChange={(event) => setName(event.target.value)} /></label>
        <label className="field"><span>Symbol</span><input value={symbol} maxLength={12} onChange={(event) => setSymbol(event.target.value)} /></label>
        <label className="field"><span>Decimals</span><input value={decimals} onChange={(event) => setDecimals(event.target.value)} /></label>
        <label className="field"><span>Initial supply</span><input value={supply} onChange={(event) => setSupply(event.target.value)} /></label>
      </div>
      <label className="field" style={{ maxWidth: 220, marginTop: 12 }}>
        <span>Category</span>
        <select value={category} onChange={(event) => setCategory(event.target.value as Category)}>
          {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label className="field"><span><input type="checkbox" checked={revokeMint} onChange={(event) => setRevokeMint(event.target.checked)} /> Revoke mint authority</span></label>
      <label className="field"><span><input type="checkbox" checked={revokeFreeze} onChange={(event) => setRevokeFreeze(event.target.checked)} /> Revoke freeze authority</span></label>
      <label className="field"><span><input type="checkbox" checked={boost} onChange={(event) => setBoost(event.target.checked)} /> Optional boost: send 0.005 SOL to {LISTING_FEE_SOL_WALLET}</span></label>
      <button className="refresh" type="button" disabled={pending || !ready} onClick={() => void create()}>{pending ? "Waiting for wallet" : "Create token"}</button>
      {note ? <p className="note">{note}</p> : null}
    </section>
  );
}
