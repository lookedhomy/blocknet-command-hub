"use client";

import type { AppKit } from "@reown/appkit";
import type { AppKitNetwork } from "@reown/appkit/networks";
import { useEffect, useRef, useState } from "react";
import type { WalletSession } from "@/components/trade/session";

let modalPromise: Promise<AppKit> | null = null;

async function loadModal(projectId: string): Promise<AppKit> {
  if (modalPromise) return modalPromise;
  modalPromise = (async () => {
    const [{ createAppKit }, { WagmiAdapter }, { SolanaAdapter }, networks] = await Promise.all([
      import("@reown/appkit/react"),
      import("@reown/appkit-adapter-wagmi"),
      import("@reown/appkit-adapter-solana"),
      import("@reown/appkit/networks"),
    ]);
    // AppKit ships its own viem types. The chain objects are the ones it exports; the cast only bridges the duplicate type identity.
    const list = [networks.mainnet, networks.base, networks.arbitrum, networks.polygon, networks.optimism, networks.bsc, networks.solana] as unknown as [AppKitNetwork, ...AppKitNetwork[]];
    const wagmi = new WagmiAdapter({ projectId, networks: [...list] });
    const solana = new SolanaAdapter();
    const modal = createAppKit({
      adapters: [wagmi, solana],
      networks: list,
      projectId,
      metadata: {
        name: "Blocknet Command Hub",
        description: "Non-custodial quotes for Blocknet Privacy",
        url: window.location.origin,
        icons: [`${window.location.origin}/icon.svg`],
      },
      features: {
        analytics: false,
        swaps: false,
        onramp: false,
        email: false,
        socials: false,
        receive: false,
        send: false,
        history: false,
      },
    });
    return modal;
  })().catch((error: unknown) => {
    modalPromise = null;
    throw error;
  });
  return modalPromise;
}

export function ReownConnect({ projectId, onSession }: { projectId: string; onSession: (session: WalletSession | null) => void }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const modalRef = useRef<AppKit | null>(null);
  const onSessionRef = useRef(onSession);
  onSessionRef.current = onSession;

  useEffect(() => {
    let unsub = () => {};
    let cancelled = false;
    void loadModal(projectId)
      .then((modal) => {
        if (cancelled) return;
        modalRef.current = modal;
        unsub = modal.subscribeAccount((state) => {
          if (!state.isConnected || !state.address) {
            onSessionRef.current(null);
            return;
          }
          const caip = state.caipAddress ?? "";
          const family = caip.startsWith("solana:") ? "solana" : caip.startsWith("bip122:") ? "bitcoin" : "evm";
          onSessionRef.current({
            family,
            address: state.address,
            source: "WalletConnect",
            lookup: () => modal.getWalletProvider(),
          });
        });
        setReady(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "WalletConnect did not start");
      });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [projectId]);

  return (
    <div>
      <button className="preset" type="button" disabled={!ready} onClick={() => void modalRef.current?.open({ view: "Connect" })}>
        WalletConnect
      </button>
      {error ? <p className="warn">{error}</p> : null}
      {!projectId ? null : <p className="sub">MetaMask, Coinbase Wallet, Rainbow, Trust, Ledger, Solflare, and Backpack open through WalletConnect when a project id is set.</p>}
    </div>
  );
}
