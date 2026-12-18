import { PublicKey } from "@solana/web3.js";

export type SplMint = {
  supply: bigint;
  decimals: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
};

function u32(data: Uint8Array, offset: number): number {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getUint32(offset, true);
}

function u64(data: Uint8Array, offset: number): bigint {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getBigUint64(offset, true);
}

function key(data: Uint8Array, offset: number): string {
  return new PublicKey(data.subarray(offset, offset + 32)).toBase58();
}

/** SPL mint account layout. A zero authority option means that authority is revoked. */
export function parseSplMint(data: Uint8Array): SplMint | null {
  if (data.byteLength < 82) return null;
  const mintOption = u32(data, 0);
  const freezeOption = u32(data, 46);
  if ((mintOption !== 0 && mintOption !== 1) || (freezeOption !== 0 && freezeOption !== 1)) return null;
  if (data[45] !== 1) return null;
  const decimals = data[44] ?? 0;
  if (decimals > 18) return null;
  return {
    supply: u64(data, 36),
    decimals,
    mintAuthority: mintOption === 1 ? key(data, 4) : null,
    freezeAuthority: freezeOption === 1 ? key(data, 50) : null,
  };
}
