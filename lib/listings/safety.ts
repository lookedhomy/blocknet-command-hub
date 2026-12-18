import type { SafetyCheck, SafetyReport, SpotQuote } from "@/lib/listings/model";

const LOOKALIKE = /\b(bnt|blocknet|bancor)\b/i;

export function buildSafety(input: {
  chain: string;
  name: string;
  symbol: string;
  decimals: number | null;
  supply: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  nameSource: SafetyReport["nameSource"];
  spot: SpotQuote;
  accountFound: boolean;
}): SafetyReport {
  const checks: SafetyCheck[] = [];
  const warnings: string[] = [];
  if (input.chain === "solana") {
    checks.push({
      id: "mint-authority",
      ok: input.accountFound && input.mintAuthority === null,
      label: input.mintAuthority === null ? "Mint authority is revoked" : "Mint authority is still active",
    });
    checks.push({
      id: "freeze-authority",
      ok: input.accountFound && input.freezeAuthority === null,
      label: input.freezeAuthority === null ? "Freeze authority is revoked" : "Freeze authority is still active",
    });
  } else {
    checks.push({
      id: "fixed-read",
      ok: input.accountFound && input.decimals !== null && input.supply !== null,
      label: input.accountFound ? "name, symbol, decimals, and supply were read from the contract" : "The contract call did not return token metadata",
    });
    checks.push({
      id: "explorer-source",
      ok: false,
      label: "This hub does not treat a block explorer badge as verified source code",
    });
  }
  checks.push({
    id: "liquidity",
    ok: (input.spot.liquidityUsd ?? 0) > 0,
    label: (input.spot.liquidityUsd ?? 0) > 0 ? "A live liquidity pool was found" : "No live liquidity pool was found",
  });
  checks.push({
    id: "metadata",
    ok: input.nameSource !== "lister",
    label: input.nameSource === "lister" ? "Name and symbol were submitted by the lister" : "Name and symbol came from a public market or contract read",
  });
  if (!input.accountFound) warnings.push("No token account or contract metadata was found at this address.");
  if (input.chain === "solana" && input.mintAuthority) warnings.push("The mint authority can create more supply.");
  if (input.chain === "solana" && input.freezeAuthority) warnings.push("The freeze authority can freeze token accounts.");
  if ((input.spot.liquidityUsd ?? 0) <= 0) warnings.push("There is no indexed pool yet, so price and volume stay blank.");
  if (input.nameSource === "lister") warnings.push("No third-party source confirmed this name. Read the mint before you trade it.");
  if (LOOKALIKE.test(input.name) || LOOKALIKE.test(input.symbol)) {
    warnings.push("This name uses BNT, Blocknet, or Bancor. It is not native Blocknet Privacy unless you are on the Blocknet chain itself.");
  }
  if (input.decimals === null) warnings.push("Decimals could not be read, so this hub will not build a swap for it.");
  return { checks, warnings, nameSource: input.nameSource };
}
