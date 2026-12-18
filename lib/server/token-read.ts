import { decodeAbiText, decodeAbiUint } from "@/lib/listings/abi";
import { CHAIN_META, SOLANA_RPC } from "@/lib/listings/chains";
import { buildSafety } from "@/lib/listings/safety";
import { parseSplMint } from "@/lib/listings/mint";
import {
  emptySpot,
  normalizeAddress,
  tokenName,
  tokenSymbol,
  type ListingChain,
  type SpotQuote,
  type TokenFacts,
} from "@/lib/listings/model";
import { DEFAULT_EVM_FEE_WALLET, LISTING_FEE_EVM_WEI, LISTING_FEE_SOL_LAMPORTS, LISTING_FEE_SOL_WALLET } from "@/lib/fees";

const DEX = "https://api.dexscreener.com/latest/dex/tokens/";
const NAME_SELECTOR = "0x06fdde03";
const SYMBOL_SELECTOR = "0x95d89b41";
const DECIMALS_SELECTOR = "0x313ce567";
const SUPPLY_SELECTOR = "0x18160ddd";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function num(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

async function readJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  const text = await response.text();
  if (text.length > 1_500_000) throw new Error("upstream payload was too large");
  if (!response.ok) throw new Error(`upstream HTTP ${response.status}`);
  return JSON.parse(text) as unknown;
}

async function rpc(url: string, method: string, params: unknown[]): Promise<unknown> {
  const body = await readJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const error = asRecord(asRecord(body)?.error);
  if (error) throw new Error("the chain RPC rejected the read");
  return asRecord(body)?.result;
}

export async function readSpots(addresses: string[]): Promise<Map<string, SpotQuote>> {
  const map = new Map<string, SpotQuote>();
  const unique = [...new Set(addresses)].slice(0, 30);
  if (unique.length === 0) return map;
  try {
    const body = await readJson(`${DEX}${unique.join(",")}`, { headers: { Accept: "application/json" } });
    const pairs = asRecord(body)?.pairs;
    if (!Array.isArray(pairs)) return map;
    const bestLiquidity = new Map<string, number>();
    for (const pair of pairs) {
      const row = asRecord(pair);
      const baseToken = asRecord(row?.baseToken);
      const base = typeof baseToken?.address === "string" ? baseToken.address : "";
      if (!base) continue;
      const key = unique.find((item) => item.toLowerCase() === base.toLowerCase());
      if (!key) continue;
      const liquidity = num(asRecord(row?.liquidity)?.usd) ?? 0;
      if (liquidity < (bestLiquidity.get(key) ?? -1)) continue;
      bestLiquidity.set(key, liquidity);
      const spot = spotFromPair(row);
      if (spot) map.set(key, spot);
    }
  } catch {
    return map;
  }
  return map;
}

function spotFromPair(row: Record<string, unknown> | null): SpotQuote | null {
  if (!row) return null;
  const change = asRecord(row.priceChange);
  const volume = asRecord(row.volume);
  return {
    priceUsd: num(row.priceUsd),
    change24h: num(change?.h24),
    volume24h: num(volume?.h24),
    liquidityUsd: num(asRecord(row.liquidity)?.usd),
    fdv: num(row.fdv),
    marketCap: num(row.marketCap),
    dex: typeof row.dexId === "string" ? row.dexId.slice(0, 40) : null,
    pairAddress: typeof row.pairAddress === "string" ? row.pairAddress.slice(0, 80) : null,
    quoteSymbol: tokenSymbol(asRecord(row.quoteToken)?.symbol) ?? null,
  };
}

const GECKO = "https://api.geckoterminal.com/api/v2/networks/";

async function readGecko(chain: ListingChain, address: string): Promise<{ spot: SpotQuote; name: string | null; symbol: string | null } | null> {
  const network = CHAIN_META[chain].gecko;
  try {
    const body = await readJson(`${GECKO}${network}/tokens/${encodeURIComponent(address)}`, { headers: { Accept: "application/json" } });
    const attributes = asRecord(asRecord(asRecord(body)?.data)?.attributes);
    if (!attributes) return null;
    const volume = asRecord(attributes.volume_usd);
    return {
      name: tokenName(attributes.name),
      symbol: tokenSymbol(attributes.symbol),
      spot: {
        priceUsd: num(attributes.price_usd),
        change24h: null,
        volume24h: num(volume?.h24),
        liquidityUsd: num(attributes.total_reserve_in_usd),
        fdv: num(attributes.fdv_usd),
        marketCap: num(attributes.market_cap_usd),
        dex: "geckoterminal",
        pairAddress: null,
        quoteSymbol: "USD",
      },
    };
  } catch {
    return null;
  }
}

async function readMarket(chain: ListingChain, address: string): Promise<{ spot: SpotQuote; name: string | null; symbol: string | null }> {
  let spot = emptySpot();
  let name: string | null = null;
  let symbol: string | null = null;
  try {
    const body = await readJson(`${DEX}${encodeURIComponent(address)}`, { headers: { Accept: "application/json" } });
    const named = pairName(body, address);
    name = named.name;
    symbol = named.symbol;
    const pairs = asRecord(body)?.pairs;
    if (Array.isArray(pairs)) {
      let bestLiquidity = -1;
      for (const pair of pairs) {
        const row = asRecord(pair);
        if (!row) continue;
        const liquidity = num(asRecord(row.liquidity)?.usd) ?? 0;
        if (liquidity < bestLiquidity) continue;
        bestLiquidity = liquidity;
        const next = spotFromPair(row);
        if (next) spot = next;
      }
    }
  } catch {
    spot = emptySpot();
  }
  if (spot.priceUsd !== null) return { spot, name, symbol };
  const gecko = await readGecko(chain, address);
  if (!gecko) return { spot, name, symbol };
  return {
    spot: gecko.spot.priceUsd === null ? spot : gecko.spot,
    name: name ?? gecko.name,
    symbol: symbol ?? gecko.symbol,
  };
}

export async function readSpot(address: string): Promise<SpotQuote> {
  try {
    const body = await readJson(`${DEX}${encodeURIComponent(address)}`, { headers: { Accept: "application/json" } });
    const pairs = asRecord(body)?.pairs;
    if (!Array.isArray(pairs)) return emptySpot();
    let best: SpotQuote = emptySpot();
    let bestLiquidity = -1;
    for (const pair of pairs) {
      const row = asRecord(pair);
      if (!row) continue;
      const liquidity = num(asRecord(row.liquidity)?.usd) ?? 0;
      if (liquidity < bestLiquidity) continue;
      bestLiquidity = liquidity;
      const spot = spotFromPair(row);
      if (spot) best = spot;
    }
    return bestLiquidity < 0 ? emptySpot() : best;
  } catch {
    return emptySpot();
  }
}

async function readSolana(address: string): Promise<{ found: boolean; decimals: number | null; supply: string | null; mintAuthority: string | null; freezeAuthority: string | null }> {
  const result = await rpc(SOLANA_RPC, "getAccountInfo", [address, { encoding: "base64" }]);
  const data = asRecord(result)?.value;
  const encoded = asRecord(data)?.data;
  const base64 = Array.isArray(encoded) && typeof encoded[0] === "string" ? encoded[0] : null;
  if (!base64) return { found: false, decimals: null, supply: null, mintAuthority: null, freezeAuthority: null };
  const mint = parseSplMint(Buffer.from(base64, "base64"));
  if (!mint) return { found: false, decimals: null, supply: null, mintAuthority: null, freezeAuthority: null };
  return { found: true, decimals: mint.decimals, supply: mint.supply.toString(), mintAuthority: mint.mintAuthority, freezeAuthority: mint.freezeAuthority };
}

async function ethCall(rpcUrl: string, to: string, data: string): Promise<string | null> {
  const result = await rpc(rpcUrl, "eth_call", [{ to, data }, "latest"]);
  return typeof result === "string" ? result : null;
}

async function readEvm(chain: ListingChain, address: string): Promise<{ found: boolean; name: string | null; symbol: string | null; decimals: number | null; supply: string | null }> {
  const meta = CHAIN_META[chain];
  if (!meta.rpc) return { found: false, name: null, symbol: null, decimals: null, supply: null };
  try {
    const [nameRaw, symbolRaw, decimalsRaw, supplyRaw] = await Promise.all([
      ethCall(meta.rpc, address, NAME_SELECTOR),
      ethCall(meta.rpc, address, SYMBOL_SELECTOR),
      ethCall(meta.rpc, address, DECIMALS_SELECTOR),
      ethCall(meta.rpc, address, SUPPLY_SELECTOR),
    ]);
    const decimalsValue = decimalsRaw ? decodeAbiUint(decimalsRaw) : null;
    const decimals = decimalsValue !== null && decimalsValue <= 18n ? Number(decimalsValue) : null;
    const supplyValue = supplyRaw ? decodeAbiUint(supplyRaw) : null;
    const found = nameRaw !== null || symbolRaw !== null || decimals !== null;
    return {
      found,
      name: nameRaw ? tokenName(decodeAbiText(nameRaw)) : null,
      symbol: symbolRaw ? tokenSymbol(decodeAbiText(symbolRaw)) : null,
      decimals,
      supply: supplyValue === null ? null : supplyValue.toString(),
    };
  } catch {
    return { found: false, name: null, symbol: null, decimals: null, supply: null };
  }
}

export async function readTokenDecimals(chain: ListingChain, address: string): Promise<number | null> {
  if (chain === "solana") {
    const mint = await readSolana(address).catch(() => null);
    return mint?.found ? mint.decimals : null;
  }
  const evm = await readEvm(chain, address);
  return evm.found ? evm.decimals : null;
}

export async function inspectToken(chain: ListingChain, rawAddress: string, submitted?: { name?: string | null; symbol?: string | null }): Promise<TokenFacts> {
  const address = normalizeAddress(chain, rawAddress);
  if (!address) throw new Error("that address is not valid for the selected chain");
  const marketName = await readMarket(chain, address);
  const spot = marketName.spot;
  if (chain === "solana") {
    const mint = await readSolana(address).catch(() => ({ found: false, decimals: null, supply: null, mintAuthority: null, freezeAuthority: null }));
    const name = marketName.name ?? tokenName(submitted?.name) ?? "Unknown token";
    const symbol = marketName.symbol ?? tokenSymbol(submitted?.symbol) ?? "UNKNOWN";
    const nameSource = marketName.name && marketName.symbol ? "dex" : "lister";
    return {
      chain,
      address,
      name,
      symbol,
      decimals: mint.decimals,
      supply: mint.supply,
      mintAuthority: mint.mintAuthority,
      freezeAuthority: mint.freezeAuthority,
      found: mint.found,
      safety: buildSafety({ chain, name, symbol, decimals: mint.decimals, supply: mint.supply, mintAuthority: mint.mintAuthority, freezeAuthority: mint.freezeAuthority, nameSource, spot, accountFound: mint.found }),
      spot,
    };
  }
  const evm = await readEvm(chain, address);
  const name = evm.name ?? marketName.name ?? tokenName(submitted?.name) ?? "Unknown token";
  const symbol = evm.symbol ?? marketName.symbol ?? tokenSymbol(submitted?.symbol) ?? "UNKNOWN";
  const nameSource = evm.name && evm.symbol ? "evm-call" : marketName.name && marketName.symbol ? "dex" : "lister";
  return {
    chain,
    address,
    name,
    symbol,
    decimals: evm.decimals,
    supply: evm.supply,
    mintAuthority: null,
    freezeAuthority: null,
    found: evm.found,
    safety: buildSafety({ chain, name, symbol, decimals: evm.decimals, supply: evm.supply, mintAuthority: null, freezeAuthority: null, nameSource, spot, accountFound: evm.found }),
    spot,
  };
}

function pairName(spotBody: unknown, address: string): { name: string | null; symbol: string | null } {
  const pairs = asRecord(spotBody)?.pairs;
  if (!Array.isArray(pairs)) return { name: null, symbol: null };
  for (const pair of pairs) {
    const base = asRecord(asRecord(pair)?.baseToken);
    const baseAddress = typeof base?.address === "string" ? base.address.toLowerCase() : "";
    if (baseAddress && baseAddress !== address.toLowerCase()) continue;
    return { name: tokenName(base?.name), symbol: tokenSymbol(base?.symbol) };
  }
  return { name: null, symbol: null };
}

export async function paymentBoosts(chain: ListingChain, tx: string, payer: string, minimum?: { solLamports?: number; evmWei?: bigint }): Promise<boolean> {
  if (!/^[A-Za-z0-9]{32,100}$/.test(tx) && !/^0x[a-fA-F0-9]{64}$/.test(tx)) return false;
  try {
    if (chain === "solana") {
      const result = asRecord(await rpc(SOLANA_RPC, "getTransaction", [tx, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]));
      if (asRecord(result?.meta)?.err) return false;
      const message = asRecord(asRecord(asRecord(result)?.transaction)?.message);
      const instructions = message?.instructions;
      if (!Array.isArray(instructions)) return false;
      return instructions.some((instruction) => {
        const row = asRecord(instruction);
        const parsed = asRecord(row?.parsed);
        const info = asRecord(parsed?.info);
        const lamports = minimum?.solLamports ?? LISTING_FEE_SOL_LAMPORTS;
        return parsed?.type === "transfer" && info?.destination === LISTING_FEE_SOL_WALLET && Number(info?.lamports) >= lamports && info?.source === payer;
      });
    }
    const meta = CHAIN_META[chain];
    if (!meta.rpc) return false;
    const txRow = asRecord(await rpc(meta.rpc, "eth_getTransactionByHash", [tx]));
    const receipt = asRecord(await rpc(meta.rpc, "eth_getTransactionReceipt", [tx]));
    if (!txRow || receipt?.status !== "0x1") return false;
    const to = typeof txRow.to === "string" ? txRow.to.toLowerCase() : "";
    const from = typeof txRow.from === "string" ? txRow.from.toLowerCase() : "";
    const value = typeof txRow.value === "string" ? BigInt(txRow.value) : 0n;
    const wei = minimum?.evmWei ?? LISTING_FEE_EVM_WEI;
    return to === DEFAULT_EVM_FEE_WALLET.toLowerCase() && from === payer.toLowerCase() && value >= wei;
  } catch {
    return false;
  }
}
