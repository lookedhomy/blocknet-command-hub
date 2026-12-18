"use client";

import { useState } from "react";
import { sendListingFee, switchEvmChain, waitEvmReceipt } from "@/components/launch/evm-tx";
import { signLister, signPayer } from "@/components/launch/wallet-sign";
import { asEip1193, type WalletSession } from "@/components/trade/session";
import { fixedSupplyDeployData } from "@/lib/evm/deploy";
import { DEFAULT_EVM_FEE_WALLET } from "@/lib/fees";
import { CHAIN_META } from "@/lib/listings/chains";
import { CATEGORIES, tokenName, tokenSymbol, type Category, type ListingChain } from "@/lib/listings/model";

const CHAINS: ListingChain[] = ["base", "ethereum", "arbitrum"];

export function CreateEvm({ session }: { session: WalletSession | null }) {
  const [chain, setChain] = useState<ListingChain>("base");
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [supply, setSupply] = useState("1000000");
  const [boost, setBoost] = useState(false);
  const [category, setCategory] = useState<Category>("Other");
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const ready = session?.family === "evm";

  async function create() {
    if (!session || session.family !== "evm") {
      setNote("Connect an EVM wallet. The deployment is signed there. This page does not hold a key.");
      return;
    }
    const provider = asEip1193(session.lookup());
    const meta = CHAIN_META[chain];
    const cleanName = tokenName(name);
    const cleanSymbol = tokenSymbol(symbol);
    if (!provider || meta.chainId === null || !meta.rpc || !cleanName || !cleanSymbol) {
      setNote("Use a name and a symbol of letters and numbers.");
      return;
    }
    let data: `0x${string}`;
    try {
      data = fixedSupplyDeployData(cleanName, cleanSymbol, supply);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "that supply was rejected");
      return;
    }
    setPending(true);
    setNote(boost
      ? `Your wallet will first send 0.0005 ETH to ${DEFAULT_EVM_FEE_WALLET}, then deploy the token. Gas is shown by the wallet.`
      : "Your wallet shows the gas for this deployment. There is no launch fee unless you checked the boost.");
    let chainSent = false;
    try {
      let paymentTx = "";
      if (boost) paymentTx = await sendListingFee(provider, session.address, chain);
      await switchEvmChain(provider, meta.chainId);
      const hash = await provider.request({ method: "eth_sendTransaction", params: [{ from: session.address, data }] });
      if (typeof hash !== "string" || !hash.startsWith("0x")) throw new Error("the wallet did not return a transaction hash");
      const receipt = await waitEvmReceipt(meta.rpc, hash);
      if (!receipt.contractAddress) throw new Error("the deployment receipt had no contract address");
      chainSent = true;
      setNote("Sign the message to attach this wallet. The address alone is not saved.");
      const proof = paymentTx
        ? await signPayer(session, { chain, tx: paymentTx, tier: "boost", tokenChain: chain, token: receipt.contractAddress, project: "", category, description: "", website: "" })
        : await signLister(session, chain, receipt.contractAddress, { category, description: "", website: "" });
      const response = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chain,
          address: receipt.contractAddress,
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
      if (!row.ok || !row.path) throw new Error(row.error ?? "the token deployed, but the listing was not saved");
      window.location.assign(row.path);
    } catch (error) {
      const message = error instanceof Error ? error.message : "the token was not deployed";
      setNote(chainSent ? `${message} The deployment may already be on chain. The listing was not saved.` : message);
      setPending(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-h"><div><p className="kicker">Base / EVM</p><h2>Create a fixed-supply token</h2></div></div>
      <p className="sub">The bytecode is the fixed-supply contract in this repository. The whole supply goes to your wallet. There is no owner and no later mint.</p>
      <div className="presets">
        {CHAINS.map((item) => <button key={item} className="preset" type="button" onClick={() => setChain(item)}>{CHAIN_META[item].name}</button>)}
      </div>
      <div className="outputs">
        <label className="field"><span>Name</span><input value={name} maxLength={32} onChange={(event) => setName(event.target.value)} /></label>
        <label className="field"><span>Symbol</span><input value={symbol} maxLength={12} onChange={(event) => setSymbol(event.target.value)} /></label>
        <label className="field"><span>Total supply</span><input value={supply} onChange={(event) => setSupply(event.target.value)} /></label>
      </div>
      <label className="field" style={{ maxWidth: 220, marginTop: 12 }}>
        <span>Category</span>
        <select value={category} onChange={(event) => setCategory(event.target.value as Category)}>
          {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label className="field"><span><input type="checkbox" checked={boost} onChange={(event) => setBoost(event.target.checked)} /> Optional boost: send 0.0005 ETH to {DEFAULT_EVM_FEE_WALLET}</span></label>
      <p className="note">Selected chain: {CHAIN_META[chain].name}. Decimals are 18. Gas is whatever your wallet quotes. This page does not invent a gas number.</p>
      <button className="refresh" type="button" disabled={pending || !ready} onClick={() => void create()}>{pending ? "Waiting for wallet" : "Deploy token"}</button>
      {note ? <p className="note">{note}</p> : null}
    </section>
  );
}
