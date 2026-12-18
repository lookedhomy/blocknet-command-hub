import { asEip1193, type WalletSession } from "@/components/trade/session";
import { normalizeAddress, type ListingChain } from "@/lib/listings/model";
import { normalizePaymentTx } from "@/lib/payments";
import { listingProofMessage, paymentProofMessage } from "@/lib/wallet-proof";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function signatureBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array && value.length === 64) return value;
  if (!value || typeof value !== "object" || !("signature" in value)) return null;
  const signature = (value as { signature?: unknown }).signature;
  return signature instanceof Uint8Array && signature.length === 64 ? signature : null;
}

export async function signWalletMessage(session: WalletSession, message: string): Promise<string> {
  if (session.family === "evm") {
    const provider = asEip1193(session.lookup());
    if (!provider) throw new Error("connect the EVM wallet that should sign this message");
    const signature = await provider.request({ method: "personal_sign", params: [message, session.address] });
    if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature)) throw new Error("the wallet did not return a signature");
    return signature;
  }
  if (session.family === "solana") {
    const wallet = session.lookup();
    const signMessage = wallet && typeof wallet === "object" && "signMessage" in wallet ? (wallet as { signMessage?: unknown }).signMessage : null;
    if (typeof signMessage !== "function") throw new Error("this Solana wallet cannot sign a message");
    const signed: unknown = await (signMessage as (message: Uint8Array) => Promise<unknown>)(new TextEncoder().encode(message));
    const bytes = signatureBytes(signed);
    if (!bytes) throw new Error("the wallet did not return a signature");
    return bytesToBase64(bytes);
  }
  throw new Error("connect a Solana or EVM wallet before a name is attached");
}

export async function signLister(session: WalletSession, chain: ListingChain, token: string, text: { category: string; description: string; website: string }): Promise<{ lister: string; listerSignature: string }> {
  const lister = normalizeAddress(chain, session.address);
  if (!lister) throw new Error("that wallet address was rejected");
  if ((chain === "solana") !== (session.family === "solana")) throw new Error("connect the wallet for this chain");
  const listerSignature = await signWalletMessage(session, listingProofMessage({ chain, token, lister, ...text }));
  return { lister, listerSignature };
}

export async function signPayer(session: WalletSession, input: {
  chain: ListingChain;
  tx: string;
  tier: string;
  tokenChain: string;
  token: string;
  project: string;
  category: string;
  description: string;
  website: string;
}): Promise<{ payer: string; tx: string; paymentSignature: string }> {
  const payer = normalizeAddress(input.chain, session.address);
  const tx = normalizePaymentTx(input.chain, input.tx);
  if (!payer || !tx) throw new Error("that wallet address or transaction hash was rejected");
  if ((input.chain === "solana") !== (session.family === "solana")) throw new Error("connect the wallet for this chain");
  const paymentSignature = await signWalletMessage(session, paymentProofMessage({ ...input, payer, tx }));
  return { payer, tx, paymentSignature };
}
