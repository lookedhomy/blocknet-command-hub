export const LISTING_CHAINS = ["solana", "ethereum", "base", "arbitrum"] as const;
export const CATEGORIES = ["AI", "PoW", "Privacy", "DeFi", "Other"] as const;

export type ListingChain = (typeof LISTING_CHAINS)[number];
export type Category = (typeof CATEGORIES)[number];
export type NameSource = "evm-call" | "dex" | "lister";

export type SafetyCheck = {
  id: string;
  ok: boolean;
  label: string;
};

export type SafetyReport = {
  checks: SafetyCheck[];
  warnings: string[];
  nameSource: NameSource;
};

export type TokenFacts = {
  chain: ListingChain;
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  supply: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  found: boolean;
  safety: SafetyReport;
  spot: SpotQuote;
};

export type SpotQuote = {
  priceUsd: number | null;
  change24h: number | null;
  volume24h: number | null;
  liquidityUsd: number | null;
  fdv: number | null;
  marketCap: number | null;
  dex: string | null;
  pairAddress: string | null;
  quoteSymbol: string | null;
};

export type StoredListing = {
  chain: ListingChain;
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  supply: string | null;
  category: Category;
  description: string;
  website: string;
  safety: SafetyReport;
  listedBy: string;
  boosted: boolean;
  createdAt: string;
};

export function isListingChain(value: string): value is ListingChain {
  return (LISTING_CHAINS as readonly string[]).includes(value);
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

export function emptySpot(): SpotQuote {
  return {
    priceUsd: null,
    change24h: null,
    volume24h: null,
    liquidityUsd: null,
    fdv: null,
    marketCap: null,
    dex: null,
    pairAddress: null,
    quoteSymbol: null,
  };
}

const EVM = /^0x[a-fA-F0-9]{40}$/;
const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function normalizeAddress(chain: ListingChain, raw: string): string | null {
  const value = raw.trim();
  if (chain === "solana") return SOL.test(value) ? value : null;
  return EVM.test(value) ? value.toLowerCase() : null;
}

export function plainText(raw: unknown, max: number): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.replace(/[\u0000-\u001f\u007f<>]/g, "").trim();
  if (!value || value.length > max) return null;
  return value;
}

export function optionalText(raw: unknown, max: number): string | null {
  if (raw === undefined || raw === null || raw === "") return "";
  return plainText(raw, max);
}

export function httpsUrl(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === "") return "";
  if (typeof raw !== "string" || raw.length > 200) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function tokenSymbol(raw: unknown): string | null {
  const value = plainText(raw, 12);
  if (!value || !/^[A-Za-z0-9]{1,12}$/.test(value)) return null;
  return value;
}

export function tokenName(raw: unknown): string | null {
  const value = plainText(raw, 32);
  if (!value || !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,31}$/.test(value)) return null;
  return value;
}
