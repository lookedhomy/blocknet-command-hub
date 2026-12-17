import type { VersionedTransaction } from "@solana/web3.js";

export type Eip1193 = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

export type SolanaSigner = {
  signTransaction: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
};

export type WalletSession = {
  family: "solana" | "evm" | "bitcoin";
  address: string;
  source: string;
  lookup: () => unknown;
};

export function asEip1193(value: unknown): Eip1193 | null {
  if (!value || typeof value !== "object" || !("request" in value)) return null;
  const request = (value as { request?: unknown }).request;
  if (typeof request !== "function") return null;
  return { request: request as Eip1193["request"] };
}

export function asSolanaSigner(value: unknown): SolanaSigner | null {
  if (!value || typeof value !== "object" || !("signTransaction" in value)) return null;
  const signTransaction = (value as { signTransaction?: unknown }).signTransaction;
  if (typeof signTransaction !== "function") return null;
  return { signTransaction: signTransaction as SolanaSigner["signTransaction"] };
}

export const EVM_CHAINS: Record<number, { chainId: string; chainName: string; nativeCurrency: { name: string; symbol: string; decimals: number }; rpcUrls: string[]; blockExplorerUrls: string[] }> = {
  1: { chainId: "0x1", chainName: "Ethereum", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://ethereum.publicnode.com"], blockExplorerUrls: ["https://etherscan.io"] },
  10: { chainId: "0xa", chainName: "Optimism", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://mainnet.optimism.io"], blockExplorerUrls: ["https://optimistic.etherscan.io"] },
  56: { chainId: "0x38", chainName: "BNB Chain", nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 }, rpcUrls: ["https://bsc-dataseed.binance.org"], blockExplorerUrls: ["https://bscscan.com"] },
  137: { chainId: "0x89", chainName: "Polygon", nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 }, rpcUrls: ["https://polygon-rpc.com"], blockExplorerUrls: ["https://polygonscan.com"] },
  8453: { chainId: "0x2105", chainName: "Base", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://mainnet.base.org"], blockExplorerUrls: ["https://basescan.org"] },
  42161: { chainId: "0xa4b1", chainName: "Arbitrum", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://arb1.arbitrum.io/rpc"], blockExplorerUrls: ["https://arbiscan.io"] },
};

export async function sendEvmCall(provider: Eip1193, from: string, call: { to: string; data: string; value: string; chainId: number }): Promise<string> {
  const hexChain = `0x${call.chainId.toString(16)}`;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexChain }] });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? Number((error as { code: unknown }).code) : 0;
    const known = EVM_CHAINS[call.chainId];
    if (code === 4902 && known) await provider.request({ method: "wallet_addEthereumChain", params: [known] });
    else throw error;
  }
  const value = `0x${BigInt(call.value).toString(16)}`;
  const hash = await provider.request({
    method: "eth_sendTransaction",
    params: [{ from, to: call.to, data: call.data, value }],
  });
  if (typeof hash !== "string" || !hash.startsWith("0x")) throw new Error("the wallet did not return a transaction hash");
  return hash;
}
