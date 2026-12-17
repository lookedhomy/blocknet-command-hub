const APPROVE_SELECTOR = "095ea7b3";

/** True when calldata is ERC-20 approve(address,uint256) with a max-sized allowance. */
export function isUnlimitedErc20Approval(data: string): boolean {
  const hex = data.startsWith("0x") || data.startsWith("0X") ? data.slice(2) : data;
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length < 8 + 128) return false;
  if (!hex.toLowerCase().startsWith(APPROVE_SELECTOR)) return false;
  const amount = hex.slice(8 + 64, 8 + 128).toLowerCase();
  return /^f{16}/.test(amount);
}

export function isPsbtHex(data: string): boolean {
  const hex = data.startsWith("0x") || data.startsWith("0X") ? data.slice(2) : data;
  return hex.toLowerCase().startsWith("70736274");
}
