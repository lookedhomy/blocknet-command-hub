import { encodeDeployData, type Abi } from "viem";
import artifact from "@/lib/evm/fixed-supply-erc20.json";

export function fixedSupplyDeployData(name: string, symbol: string, wholeTokens: string): `0x${string}` {
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,31}$/.test(name)) throw new Error("use a name of up to 32 letters, numbers, spaces, dots, or dashes");
  if (!/^[A-Za-z0-9]{1,12}$/.test(symbol)) throw new Error("use a symbol of up to 12 letters or numbers");
  if (!/^\d{1,12}$/.test(wholeTokens) || wholeTokens === "0") throw new Error("enter a whole-token supply from 1 to 12 digits");
  return encodeDeployData({
    abi: artifact.abi as Abi,
    bytecode: artifact.bytecode as `0x${string}`,
    args: [name, symbol, BigInt(wholeTokens) * 10n ** 18n],
  });
}
