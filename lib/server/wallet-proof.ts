import { createPublicKey, verify as verifyEd25519 } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { verifyMessage } from "viem";
import type { ListingChain } from "@/lib/listings/model";

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

function verifySolana(address: string, message: string, signature: string): boolean {
  let rawKey: Uint8Array;
  try {
    rawKey = new PublicKey(address).toBytes();
  } catch {
    return false;
  }
  let signatureBytes: Buffer;
  try {
    signatureBytes = Buffer.from(signature, "base64");
  } catch {
    return false;
  }
  if (signatureBytes.length !== 64 || rawKey.length !== 32) return false;
  const key = createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(rawKey)]),
    format: "der",
    type: "spki",
  });
  return verifyEd25519(null, Buffer.from(message, "utf8"), key, signatureBytes);
}

export async function signatureMatches(chain: ListingChain, address: string, message: string, signature: string): Promise<boolean> {
  if (signature.length < 64 || signature.length > 200) return false;
  try {
    if (chain === "solana") return verifySolana(address, message, signature);
    if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) return false;
    return await verifyMessage({
      address: address as `0x${string}`,
      message,
      signature: signature as `0x${string}`,
    });
  } catch {
    return false;
  }
}
