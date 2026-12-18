import { EVM_CHAINS, type Eip1193 } from "@/components/trade/session";
import { CHAIN_META } from "@/lib/listings/chains";
import { DEFAULT_EVM_FEE_WALLET, LISTING_FEE_EVM_WEI } from "@/lib/fees";
import type { ListingChain } from "@/lib/listings/model";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function switchEvmChain(provider: Eip1193, chainId: number): Promise<void> {
  const hexChain = `0x${chainId.toString(16)}`;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexChain }] });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? Number((error as { code: unknown }).code) : 0;
    const known = EVM_CHAINS[chainId];
    if (code === 4902 && known) {
      await provider.request({ method: "wallet_addEthereumChain", params: [known] });
      return;
    }
    throw error;
  }
}

export async function waitEvmReceipt(rpcUrl: string, hash: string): Promise<{ contractAddress: string | null }> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getTransactionReceipt", params: [hash] }),
    });
    const body: unknown = await response.json();
    const receipt = asRecord(asRecord(body)?.result);
    const status = typeof receipt?.status === "string" ? receipt.status : "";
    if (status === "0x0") throw new Error("the transaction reverted");
    if (status === "0x1") {
      return { contractAddress: typeof receipt?.contractAddress === "string" ? receipt.contractAddress : null };
    }
    await new Promise((resolve) => setTimeout(resolve, 1_500));
  }
  throw new Error("the transaction was not confirmed in this browser");
}

export async function sendEvmValue(provider: Eip1193, from: string, chain: ListingChain, wei: bigint): Promise<string> {
  const meta = CHAIN_META[chain];
  if (meta.chainId === null || !meta.rpc) throw new Error("this chain does not take an EVM transfer");
  await switchEvmChain(provider, meta.chainId);
  const hash = await provider.request({
    method: "eth_sendTransaction",
    params: [{ from, to: DEFAULT_EVM_FEE_WALLET, value: `0x${wei.toString(16)}` }],
  });
  if (typeof hash !== "string" || !hash.startsWith("0x")) throw new Error("the wallet did not return a transaction hash");
  await waitEvmReceipt(meta.rpc, hash);
  return hash;
}

export async function sendListingFee(provider: Eip1193, from: string, chain: ListingChain): Promise<string> {
  return sendEvmValue(provider, from, chain, LISTING_FEE_EVM_WEI);
}
