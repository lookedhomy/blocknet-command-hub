const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const ZERO_ADDRESS = /^0x0{40}$/i;
const SOL_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const PLACEHOLDER = /your|change.?me|placeholder|example|todo|wallet.?here|0xabc/i;

const KNOWN_MINTS = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

export const DEFAULT_FEE_BPS = 100;
/** Published EVM fee recipient. Used when NEXT_PUBLIC_EVM_FEE_WALLET is unset. */
export const DEFAULT_EVM_FEE_WALLET = "0xf13a411b288a584D6A4181903857Ba971232D6E3";
/** Plain SOL recipient for the optional listing boost. This is not a Jupiter referral account. */
export const LISTING_FEE_SOL_WALLET = "hBamFv4w33vxdRY2HrsqeK39GKUtge8APzGpnyqAMWd";
export const LISTING_FEE_SOL_LAMPORTS = 5_000_000;
export const LISTING_FEE_EVM_WEI = 500_000_000_000_000n;
/** Featured market slot. Paid only when the visitor checks the disclosure and signs. */
export const FEATURED_SOL_LAMPORTS = 10_000_000;
export const FEATURED_EVM_WEI = 1_000_000_000_000_000n;
/** Launch-in-a-box kit. Larger disclosed transfer to the same public wallets. */
export const KIT_SOL_LAMPORTS = 30_000_000;
export const KIT_EVM_WEI = 3_000_000_000_000_000n;
export const DEFAULT_INTEGRATOR = "blocknet-command-hub";
export const DEFAULT_SAFETRADE_URL = "https://safetrade.com/crypto/bnt";
export const AUDIT_REPO_URL = "https://github.com/lookedhomy/blocknet-command-hub";

export type FeeEnv = {
  feeBps?: string;
  evmWallet?: string;
  solWallet?: string;
  integrator?: string;
  safeTradeUrl?: string;
  walletConnectProjectId?: string;
};

export type FeeKind = "jupiter" | "lifi-evm" | "lifi-other";

export type FeePlan = {
  bps: number;
  recipient: string | null;
  label: string;
};

function clean(raw: string | undefined): string {
  return (raw ?? "").trim();
}

export function configuredFeeBps(raw: string | undefined): number {
  const value = clean(raw);
  if (!/^\d{1,4}$/.test(value)) return DEFAULT_FEE_BPS;
  return Math.min(DEFAULT_FEE_BPS, Number(value));
}

export function evmFeeWallet(raw: string | undefined): string | null {
  const value = clean(raw);
  if (!value) return DEFAULT_EVM_FEE_WALLET;
  if (PLACEHOLDER.test(value) || !EVM_ADDRESS.test(value) || ZERO_ADDRESS.test(value)) return null;
  return value;
}

export function solFeeWallet(raw: string | undefined): string | null {
  const value = clean(raw);
  if (!value || PLACEHOLDER.test(value) || !SOL_ADDRESS.test(value) || KNOWN_MINTS.has(value)) return null;
  return value;
}

export function integratorName(raw: string | undefined): string {
  const value = clean(raw);
  if (/^[a-z0-9-]{1,40}$/.test(value)) return value;
  return DEFAULT_INTEGRATOR;
}

export function walletConnectProjectId(raw: string | undefined): string | null {
  const value = clean(raw);
  if (!/^[a-fA-F0-9]{32}$/.test(value)) return null;
  return value;
}

export function safeTradeUrl(raw: string | undefined): string {
  const value = clean(raw);
  if (!value) return DEFAULT_SAFETRADE_URL;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || (host !== "safetrade.com" && host !== "safe.trade")) return DEFAULT_SAFETRADE_URL;
    return url.toString();
  } catch {
    return DEFAULT_SAFETRADE_URL;
  }
}

export function formatFeePercent(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}

export function feePlan(kind: FeeKind, env: FeeEnv): FeePlan {
  const bps = configuredFeeBps(env.feeBps);
  const evm = evmFeeWallet(env.evmWallet);
  const sol = solFeeWallet(env.solWallet);
  switch (kind) {
    case "jupiter":
      if (!sol) return { bps: 0, recipient: null, label: "0% fee — integrator wallet not configured yet" };
      if (bps < 50) {
        return {
          bps: 0,
          recipient: null,
          label: "0% fee — Jupiter referral fees start at 50 bps, so a lower setting is not attached",
        };
      }
      return { bps, recipient: sol, label: `${formatFeePercent(bps)} (${bps} bps) referral fee to ${sol}` };
    case "lifi-evm":
      if (!evm || bps <= 0) return { bps: 0, recipient: null, label: "0% fee — integrator wallet not configured yet" };
      return { bps, recipient: evm, label: `${formatFeePercent(bps)} (${bps} bps) of the source amount to ${evm}` };
    case "lifi-other":
      return {
        bps: 0,
        recipient: null,
        label: "0% fee — this source chain cannot pay the configured EVM fee wallet on the quote",
      };
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

export function readFeeEnv(env: Record<string, string | undefined>): FeeEnv {
  return {
    feeBps: env.NEXT_PUBLIC_FEE_BPS,
    evmWallet: env.NEXT_PUBLIC_EVM_FEE_WALLET,
    solWallet: env.NEXT_PUBLIC_SOL_FEE_WALLET,
    integrator: env.NEXT_PUBLIC_LIFI_INTEGRATOR,
    safeTradeUrl: env.NEXT_PUBLIC_SAFETRADE_REF_URL,
    walletConnectProjectId: env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,
  };
}
