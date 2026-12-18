import type { ListingChain } from "@/lib/listings/model";

export const SOLANA_RPC = "https://api.mainnet-beta.solana.com";

export const CHAIN_META: Record<
  ListingChain,
  { chainId: number | null; name: string; rpc: string | null; usdc: string | null; gecko: string }
> = {
  solana: { chainId: null, name: "Solana", rpc: SOLANA_RPC, usdc: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", gecko: "solana" },
  ethereum: { chainId: 1, name: "Ethereum", rpc: "https://ethereum.reth.rs/rpc", usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", gecko: "eth" },
  base: { chainId: 8453, name: "Base", rpc: "https://mainnet.base.org", usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", gecko: "base" },
  arbitrum: { chainId: 42161, name: "Arbitrum", rpc: "https://arb1.arbitrum.io/rpc", usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", gecko: "arbitrum" },
};

export function poolLinks(chain: ListingChain, address: string): { href: string; label: string }[] {
  if (chain === "solana") {
    return [
      { href: `https://jup.ag/swap/SOL-${address}`, label: "Swap on Jupiter" },
      { href: "https://raydium.io/liquidity-pools/", label: "Seed a Raydium pool" },
      { href: "https://app.meteora.ag/pools", label: "Seed a Meteora pool" },
      { href: "https://dex.openbook.ag/", label: "OpenBook markets" },
    ];
  }
  const network = chain === "ethereum" ? "ethereum" : chain;
  const links = [
    { href: `https://app.uniswap.org/explore/tokens/${network}/${address}`, label: "View on Uniswap" },
    { href: `https://app.uniswap.org/positions/create/v3?chain=${network}`, label: "Seed a Uniswap v3 pool" },
  ];
  if (chain === "base") links.push({ href: "https://aerodrome.finance/liquidity", label: "Seed an Aerodrome pool" });
  return links;
}
