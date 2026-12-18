"use client";

import { useEffect, useState } from "react";
import { DEFAULT_EVM_FEE_WALLET, LISTING_FEE_SOL_WALLET } from "@/lib/fees";
import { formatUtc } from "@/lib/format";
import { BURN_EVM, TREASURY_EVM, TREASURY_SOLANA } from "@/lib/treasury";

type Balance = { chain: string; asset: string; amount: string | null; explorer: string };

function CopyAddress({ value, testId }: { value: string; testId: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="preset"
      type="button"
      data-testid={testId}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => setCopied(true));
      }}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function TreasuryView() {
  const [balances, setBalances] = useState<Balance[] | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/treasury", { cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json();
        const row = body && typeof body === "object" ? (body as { ok?: boolean; balances?: Balance[]; fetchedAt?: number; error?: string }) : {};
        if (!row.ok || !row.balances) throw new Error(row.error ?? "treasury read failed");
        setBalances(row.balances);
        setFetchedAt(typeof row.fetchedAt === "number" ? row.fetchedAt : null);
        setError(null);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "treasury read failed"));
  }, []);

  return (
    <div className="stack" data-testid="treasury">
      <section className="panel">
        <div className="panel-h">
          <div>
            <p className="kicker">Public balances</p>
            <h2>Community listing and marketing treasury</h2>
          </div>
        </div>
        <p className="sub">These addresses hold funds for exchange listings and marketing. They are not the DEX fee wallet {DEFAULT_EVM_FEE_WALLET} and not the Solana boost wallet {LISTING_FEE_SOL_WALLET}. A figure is the balance the public RPC returned. A dash means that read failed. Zero is a verified zero.</p>
        <p className="note">EVM treasury {TREASURY_EVM}</p>
        <div className="presets">
          <CopyAddress value={TREASURY_EVM} testId="copy-treasury-evm" />
          <a className="preset" href={`https://etherscan.io/address/${TREASURY_EVM}`}>Etherscan</a>
          <a className="preset" href={`https://basescan.org/address/${TREASURY_EVM}`}>Basescan</a>
          <a className="preset" href={`https://arbiscan.io/address/${TREASURY_EVM}`}>Arbiscan</a>
        </div>
        <p className="note">Solana treasury {TREASURY_SOLANA}</p>
        <div className="presets">
          <CopyAddress value={TREASURY_SOLANA} testId="copy-treasury-sol" />
          <a className="preset" href={`https://solscan.io/account/${TREASURY_SOLANA}`}>Solscan</a>
        </div>
        {error ? <p className="warn">{error}</p> : null}
        <p className="sub">{fetchedAt ? `Read ${formatUtc(fetchedAt)}` : "Reading public RPCs"}</p>
        <div className="table-wrap">
          <table className="data" data-testid="treasury-balances">
            <thead>
              <tr>
                <th>Chain</th>
                <th>Asset</th>
                <th>Balance</th>
                <th>Explorer</th>
              </tr>
            </thead>
            <tbody>
              {(balances ?? []).map((row) => (
                <tr key={`${row.chain}-${row.asset}`} data-testid={`treasury-${row.chain}-${row.asset}`}>
                  <td>{row.chain}</td>
                  <td>{row.asset}</td>
                  <td>{row.amount === null ? "—" : row.amount}</td>
                  <td><a href={row.explorer}>View</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel" data-testid="burn-tracker">
        <p className="kicker">Separate from the treasury</p>
        <h2>Verifiable burn address</h2>
        <p>The EVM burn address is {BURN_EVM}. Coins sent there are permanently destroyed and cannot be spent. Exchange-listing and marketing funds go to the treasury above, not to this address.</p>
        <p className="sub">Blocknet Privacy is its own chain. This address does not hold or burn BNT, and this page does not print a burned BNT supply.</p>
        <div className="presets">
          <CopyAddress value={BURN_EVM} testId="copy-burn" />
          <a className="preset" href={`https://etherscan.io/address/${BURN_EVM}`}>Etherscan</a>
          <a className="preset" href={`https://basescan.org/address/${BURN_EVM}`}>Basescan</a>
          <a className="preset" href={`https://arbiscan.io/address/${BURN_EVM}`}>Arbiscan</a>
        </div>
      </section>
    </div>
  );
}
