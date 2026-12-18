export function listingProofMessage(input: {
  chain: string;
  token: string;
  lister: string;
  category: string;
  description: string;
  website: string;
}): string {
  return [
    "Blocknet Command Hub",
    "action: list",
    `chain: ${input.chain}`,
    `token: ${input.token}`,
    `lister: ${input.lister}`,
    `category: ${input.category}`,
    `description: ${input.description}`,
    `website: ${input.website}`,
  ].join("\n");
}

export function paymentProofMessage(input: {
  chain: string;
  payer: string;
  tx: string;
  tier: string;
  tokenChain: string;
  token: string;
  project: string;
  category: string;
  description: string;
  website: string;
}): string {
  return [
    "Blocknet Command Hub",
    "action: pay",
    `chain: ${input.chain}`,
    `payer: ${input.payer}`,
    `tx: ${input.tx}`,
    `tier: ${input.tier}`,
    `tokenChain: ${input.tokenChain}`,
    `token: ${input.token}`,
    `project: ${input.project}`,
    `category: ${input.category}`,
    `description: ${input.description}`,
    `website: ${input.website}`,
  ].join("\n");
}
