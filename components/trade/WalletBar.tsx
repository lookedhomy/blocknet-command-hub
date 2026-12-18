"use client";

import { VersionedTransaction } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { ReownConnect } from "@/components/trade/ReownConnect";
import { type Eip1193, type WalletSession } from "@/components/trade/session";
import { walletConnectProjectId } from "@/lib/fees";

type SolanaInjected = {
  isPhantom?: boolean;
  connect: () => Promise<{ publicKey: { toString(): string } }>;
  signTransaction: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
};

type InjectedWindow = Window & {
  phantom?: { solana?: SolanaInjected; ethereum?: Eip1193 };
  solana?: SolanaInjected;
  ethereum?: Eip1193 & { isMetaMask?: boolean };
  solflare?: SolanaInjected;
  backpack?: SolanaInjected;
};

const PROJECT_ID = walletConnectProjectId(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID);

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

export function WalletBar({ session, onSession }: { session: WalletSession | null; onSession: (session: WalletSession | null) => void }) {
  const [injected, setInjected] = useState<InjectedWindow | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setInjected(window as InjectedWindow);
  }, []);

  async function run(job: Promise<WalletSession>) {
    try {
      onSession(await job);
      setNote(null);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "the wallet rejected the request");
    }
  }

  return (
    <div>
      <div className="presets">
        <button className="preset" type="button" onClick={() => void run(connectSolana(injected?.phantom?.solana ?? (injected?.solana as SolanaInjected), "Phantom"))} disabled={!injected?.phantom?.solana && !injected?.solana}>
          Phantom
        </button>
        <button className="preset" type="button" onClick={() => void run(connectEvm(injected?.phantom?.ethereum as Eip1193, "Phantom EVM"))} disabled={!injected?.phantom?.ethereum}>
          Phantom EVM
        </button>
        <button className="preset" type="button" onClick={() => void run(connectEvm(injected?.ethereum as Eip1193, injected?.ethereum?.isMetaMask ? "MetaMask" : "Injected EVM"))} disabled={!injected?.ethereum}>
          {injected?.ethereum?.isMetaMask ? "MetaMask" : "Injected EVM"}
        </button>
        {session ? <button className="refresh" type="button" onClick={() => onSession(null)}>Disconnect</button> : null}
      </div>
      {PROJECT_ID ? <div style={{ marginTop: 10 }}><ReownConnect projectId={PROJECT_ID} onSession={onSession} /></div> : <p className="note">WalletConnect is off until NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is a 32-character project id. Phantom and other injected wallets still connect.</p>}
      <p className="note">{session ? `${session.source} ${session.address}` : "No wallet connected. You can still check a token and read quotes."}</p>
      {note ? <p className="warn">{note}</p> : null}
    </div>
  );
}
