export type AssetFamily = "solana" | "evm" | "bitcoin";

export type Asset = {
  id: string;
  symbol: string;
  chainName: string;
  family: AssetFamily;
  decimals: number;
  jupiterMint: string | null;
  lifiChain: string | null;
  lifiToken: string | null;
};

const SOL = "So11111111111111111111111111111111111111112";
const SOL_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const SOL_JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

export const ASSETS: readonly Asset[] = [
  { id: "sol-sol", symbol: "SOL", chainName: "Solana", family: "solana", decimals: 9, jupiterMint: SOL, lifiChain: "SOL", lifiToken: SOL },
  { id: "sol-usdc", symbol: "USDC", chainName: "Solana", family: "solana", decimals: 6, jupiterMint: SOL_USDC, lifiChain: "SOL", lifiToken: SOL_USDC },
  { id: "sol-usdt", symbol: "USDT", chainName: "Solana", family: "solana", decimals: 6, jupiterMint: SOL_USDT, lifiChain: "SOL", lifiToken: SOL_USDT },
  { id: "sol-jup", symbol: "JUP", chainName: "Solana", family: "solana", decimals: 6, jupiterMint: SOL_JUP, lifiChain: "SOL", lifiToken: SOL_JUP },
  { id: "eth-eth", symbol: "ETH", chainName: "Ethereum", family: "evm", decimals: 18, jupiterMint: null, lifiChain: "1", lifiToken: "ETH" },
  { id: "eth-usdc", symbol: "USDC", chainName: "Ethereum", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "1", lifiToken: "USDC" },
  { id: "eth-usdt", symbol: "USDT", chainName: "Ethereum", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "1", lifiToken: "USDT" },
  { id: "base-eth", symbol: "ETH", chainName: "Base", family: "evm", decimals: 18, jupiterMint: null, lifiChain: "8453", lifiToken: "ETH" },
  { id: "base-usdc", symbol: "USDC", chainName: "Base", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "8453", lifiToken: "USDC" },
  { id: "arb-eth", symbol: "ETH", chainName: "Arbitrum", family: "evm", decimals: 18, jupiterMint: null, lifiChain: "42161", lifiToken: "ETH" },
  { id: "arb-usdc", symbol: "USDC", chainName: "Arbitrum", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "42161", lifiToken: "USDC" },
  { id: "arb-usdt", symbol: "USDT", chainName: "Arbitrum", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "42161", lifiToken: "USDT" },
  { id: "op-eth", symbol: "ETH", chainName: "Optimism", family: "evm", decimals: 18, jupiterMint: null, lifiChain: "10", lifiToken: "ETH" },
  { id: "op-usdc", symbol: "USDC", chainName: "Optimism", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "10", lifiToken: "USDC" },
  { id: "op-usdt", symbol: "USDT", chainName: "Optimism", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "10", lifiToken: "USDT" },
  { id: "pol-pol", symbol: "POL", chainName: "Polygon", family: "evm", decimals: 18, jupiterMint: null, lifiChain: "137", lifiToken: "POL" },
  { id: "pol-usdc", symbol: "USDC", chainName: "Polygon", family: "evm", decimals: 6, jupiterMint: null, lifiChain: "137", lifiToken: "USDC" },
  { id: "bnb-bnb", symbol: "BNB", chainName: "BNB Chain", family: "evm", decimals: 18, jupiterMint: null, lifiChain: "56", lifiToken: "BNB" },
  { id: "bnb-usdt", symbol: "USDT", chainName: "BNB Chain", family: "evm", decimals: 18, jupiterMint: null, lifiChain: "56", lifiToken: "USDT" },
  { id: "btc-btc", symbol: "BTC", chainName: "Bitcoin", family: "bitcoin", decimals: 8, jupiterMint: null, lifiChain: "BTC", lifiToken: "bitcoin" },
];

export const BUY_USDT_PRESETS = [
  { id: "sol", label: "SOL → USDT", from: "sol-sol", to: "sol-usdt", amount: "0.1" },
  { id: "eth", label: "ETH → USDT", from: "eth-eth", to: "eth-usdt", amount: "0.01" },
  { id: "btc", label: "BTC → USDT", from: "btc-btc", to: "eth-usdt", amount: "0.001" },
  { id: "usdc", label: "USDC → USDT", from: "eth-usdc", to: "eth-usdt", amount: "25" },
] as const;

const BY_ID = new Map(ASSETS.map((asset) => [asset.id, asset]));

export function assetById(id: string): Asset | null {
  return BY_ID.get(id) ?? null;
}

export function quoteRail(from: Asset, to: Asset): "jupiter" | "lifi" | null {
  if (from.id === to.id) return null;
  if (from.jupiterMint && to.jupiterMint) return "jupiter";
  if (from.lifiChain && from.lifiToken && to.lifiChain && to.lifiToken) return "lifi";
  return null;
}

export function toBaseUnits(amount: string, decimals: number): string | null {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const [whole = "0", frac = ""] = trimmed.split(".");
  if (whole.length > 12 || frac.length > decimals) return null;
  const padded = `${whole}${frac.padEnd(decimals, "0")}`.replace(/^0+/, "");
  return padded.length > 0 ? padded : null;
}

export function formatBaseUnits(raw: string, decimals: number, maxFrac = 6): string {
  if (!/^\d+$/.test(raw)) return "—";
  const padded = raw.padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals).replace(/^0+/, "") || "0";
  const frac = padded.slice(padded.length - decimals, padded.length - decimals + maxFrac).replace(/0+$/, "");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac ? `${grouped}.${frac}` : grouped;
}
