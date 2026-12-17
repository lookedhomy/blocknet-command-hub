import { assetById, quoteRail, toBaseUnits, type Asset, type AssetFamily } from "@/lib/dex/catalog";
import { isPsbtHex, isUnlimitedErc20Approval } from "@/lib/dex/approval";
import type { DexQuote, UpstreamFee } from "@/lib/dex/types";
import { feePlan, integratorName, readFeeEnv, type FeePlan } from "@/lib/fees";

const JUPITER_ORDER = "https://api.jup.ag/swap/v2/order";
const LIFI_QUOTE = "https://li.quest/v1/quote";
const ESTIMATE_EVM = "0x1111111111111111111111111111111111111111";
const ESTIMATE_BTC = "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4";
const QUOTE_TTL_MS = 20_000;
const MAX_BODY = 1_500_000;

const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const SOL_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BTC_ADDRESS = /^(bc1[a-z0-9]{20,90}|[13][a-km-zA-HJ-NP-Z1-9]{24,40})$/i;

type CacheEntry = { at: number; quote: DexQuote };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<DexQuote>>();
let nextUpstreamAt = 0;

async function paceUpstream(): Promise<void> {
  const now = Date.now();
  const start = Math.max(now, nextUpstreamAt);
  nextUpstreamAt = start + 1_500;
  const wait = start - now;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function digits(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  if (typeof value === "string" && /^\d+$/.test(value)) return value;
  return null;
}

export function addressMatches(family: AssetFamily, value: string | null): boolean {
  if (!value) return false;
  if (family === "evm") return EVM_ADDRESS.test(value);
  if (family === "solana") return SOL_ADDRESS.test(value);
  return BTC_ADDRESS.test(value);
}

function estimateAddress(family: AssetFamily): string | null {
  if (family === "evm") return ESTIMATE_EVM;
  if (family === "bitcoin") return ESTIMATE_BTC;
  return null;
}

async function readBody(response: Response): Promise<unknown> {
  const raw = await response.text();
  if (raw.length > MAX_BODY) throw new Error("quote payload was too large");
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error("quote payload was not JSON");
  }
}

function feeEchoed(value: unknown, recipient: string): boolean {
  const root = asRecord(value);
  const costs = root?.feeCosts;
  if (!Array.isArray(costs)) return false;
  const want = recipient.toLowerCase();
  for (const cost of costs) {
    const split = asRecord(asRecord(cost)?.feeSplit);
    const recipients = split?.recipients;
    if (!Array.isArray(recipients)) continue;
    for (const entry of recipients) {
      const wallet = text(asRecord(entry)?.walletAddress);
      if (wallet && wallet.toLowerCase() === want) return true;
    }
  }
  return false;
}

function lifiFees(value: unknown): UpstreamFee[] {
  const costs = asRecord(value)?.feeCosts;
  if (!Array.isArray(costs)) return [];
  const fees: UpstreamFee[] = [];
  for (const cost of costs) {
    const row = asRecord(cost);
    if (!row) continue;
    const name = text(row.name) ?? "fee";
    const percentage = text(row.percentage) ?? "";
    const amount = text(row.amount) ?? digits(row.amount) ?? "";
    fees.push({ name, detail: [percentage && `${percentage} of source`, amount && `amount ${amount}`].filter(Boolean).join(" · ") });
  }
  return fees;
}

function lifiLabels(value: unknown): string[] {
  const labels: string[] = [];
  const tool = text(asRecord(value)?.tool);
  if (tool) labels.push(tool);
  const steps = asRecord(value)?.includedSteps;
  if (!Array.isArray(steps)) return labels;
  for (const step of steps) {
    const name = text(asRecord(step)?.tool);
    if (name && !labels.includes(name)) labels.push(name);
  }
  return labels;
}

async function jupiterQuote(from: Asset, to: Asset, amount: string, taker: string | null, plan: FeePlan): Promise<DexQuote> {
  if (!from.jupiterMint || !to.jupiterMint) throw new Error("this pair is not on the Jupiter allowlist");
  const url = new URL(JUPITER_ORDER);
  url.searchParams.set("inputMint", from.jupiterMint);
  url.searchParams.set("outputMint", to.jupiterMint);
  url.searchParams.set("amount", amount);
  url.searchParams.set("slippageBps", "50");
  if (taker) url.searchParams.set("taker", taker);
  if (plan.bps > 0 && plan.recipient) {
    url.searchParams.set("referralAccount", plan.recipient);
    url.searchParams.set("referralFee", String(plan.bps));
  }
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/json" },
  });
  const body = await readBody(response);
  if (!response.ok) {
    const message = text(asRecord(body)?.error) ?? `Jupiter HTTP ${response.status}`;
    throw new Error(message);
  }
  const row = asRecord(body);
  if (!row) throw new Error("Jupiter quote was empty");
  const outAmount = digits(row.outAmount);
  if (!outAmount) throw new Error("Jupiter quote omitted the output amount");
  const echoed = text(row.referralAccount);
  if (plan.bps > 0 && plan.recipient && echoed !== plan.recipient) {
    throw new Error("Jupiter did not confirm the referral account, so this quote was discarded");
  }
  const labels: string[] = [];
  if (Array.isArray(row.routePlan)) {
    for (const step of row.routePlan) {
      const label = text(asRecord(asRecord(step)?.swapInfo)?.label);
      if (label) labels.push(label);
    }
  }
  const feeBps = typeof row.feeBps === "number" ? row.feeBps : null;
  const transaction = text(row.transaction);
  const requestId = text(row.requestId);
  const canSign = Boolean(taker && transaction && requestId);
  const impact = typeof row.priceImpact === "number" ? String(row.priceImpact) : null;
  return {
    rail: "jupiter",
    fromId: from.id,
    toId: to.id,
    inAmount: amount,
    outAmount,
    inSymbol: from.symbol,
    outSymbol: to.symbol,
    inDecimals: from.decimals,
    outDecimals: to.decimals,
    priceImpact: impact,
    routeLabels: labels,
    upstreamFees: feeBps === null ? [] : [{ name: "Jupiter feeBps", detail: `${feeBps} bps, including Jupiter's own route fee` }],
    integratorBps: plan.bps > 0 && echoed === plan.recipient ? plan.bps : 0,
    integratorRecipient: plan.bps > 0 && echoed === plan.recipient ? echoed : null,
    integratorLabel: plan.label,
    executable: canSign,
    execution: canSign ? "jupiter" : "none",
    requestId: canSign ? requestId : null,
    solanaTransaction: canSign ? transaction : null,
    evmCall: null,
    btcPsbt: null,
    note: taker ? null : "Connect a Solana wallet to build a transaction. This quote is a price only.",
  };
}

async function lifiQuote(
  from: Asset,
  to: Asset,
  amount: string,
  taker: string | null,
  dest: string | null,
  plan: FeePlan,
  integrator: string,
): Promise<DexQuote> {
  if (!from.lifiChain || !from.lifiToken || !to.lifiChain || !to.lifiToken) throw new Error("this pair is not on the LI.FI allowlist");
  const fromAddress = taker ?? estimateAddress(from.family);
  if (!fromAddress) throw new Error("Connect a Solana wallet to price a LI.FI route that starts on Solana");
  const toAddress = dest ?? (to.family === from.family ? null : estimateAddress(to.family));
  const params = new URLSearchParams({
    fromChain: from.lifiChain,
    toChain: to.lifiChain,
    fromToken: from.lifiToken,
    toToken: to.lifiToken,
    fromAmount: amount,
    fromAddress,
    integrator,
    slippage: "0.005",
  });
  if (toAddress) params.set("toAddress", toAddress);
  let url = `${LIFI_QUOTE}?${params.toString()}`;
  if (plan.bps > 0 && plan.recipient) {
    const percentage = (plan.bps / 10_000).toFixed(4);
    url += `&distributionFees[0][receiver]=${encodeURIComponent(plan.recipient)}&distributionFees[0][percentage]=${percentage}`;
  }
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: "application/json" },
  });
  const body = await readBody(response);
  if (!response.ok) {
    const message = text(asRecord(body)?.message) ?? `LI.FI HTTP ${response.status}`;
    if (!taker && from.family === "bitcoin" && /utxo/i.test(message)) {
      throw new Error("Connect a Bitcoin wallet to price native BTC. LI.FI quotes from that wallet's UTXOs, and this page does not substitute another address.");
    }
    throw new Error(message);
  }
  const estimate = asRecord(asRecord(body)?.estimate);
  const outAmount = digits(estimate?.toAmount);
  if (!outAmount) throw new Error("LI.FI quote omitted the output amount");
  if (plan.bps > 0 && plan.recipient && !feeEchoed(estimate, plan.recipient)) {
    throw new Error("LI.FI did not echo the fee wallet, so this quote was discarded");
  }
  const tx = asRecord(asRecord(body)?.transactionRequest);
  const data = text(tx?.data) ?? "";
  const toField = text(tx?.to) ?? "";
  const value = digits(tx?.value) ?? "0";
  const usingEstimate = !taker || (to.family !== from.family && !dest);
  let execution: DexQuote["execution"] = "none";
  let evmCall: DexQuote["evmCall"] = null;
  let btcPsbt: DexQuote["btcPsbt"] = null;
  let note: string | null = usingEstimate ? "Price only. Connect the source wallet, and a destination wallet when the chains differ, before a transaction is built." : null;
  if (!usingEstimate && from.family === "bitcoin" && isPsbtHex(data) && toField) {
    execution = "bitcoin";
    btcPsbt = { to: toField, data, value };
    note = "Native BTC quote. The PSBT is shown unchanged. This hub does not edit or broadcast it.";
  } else if (!usingEstimate && from.family === "evm" && EVM_ADDRESS.test(toField) && data) {
    if (isUnlimitedErc20Approval(data)) throw new Error("the quote included an unlimited token approval, so it was refused");
    const chainId = Number(from.lifiChain);
    const returnedChain = typeof tx?.chainId === "number" ? tx.chainId : chainId;
    if (returnedChain !== chainId) throw new Error("the quote chain did not match the selected network");
    execution = "evm";
    evmCall = { to: toField, data, value, chainId };
  }
  const confirmed = plan.bps > 0 && plan.recipient && feeEchoed(estimate, plan.recipient);
  return {
    rail: "lifi",
    fromId: from.id,
    toId: to.id,
    inAmount: amount,
    outAmount,
    inSymbol: from.symbol,
    outSymbol: to.symbol,
    inDecimals: from.decimals,
    outDecimals: to.decimals,
    priceImpact: null,
    routeLabels: lifiLabels(body),
    upstreamFees: lifiFees(estimate),
    integratorBps: confirmed ? plan.bps : 0,
    integratorRecipient: confirmed ? plan.recipient : null,
    integratorLabel: plan.label,
    executable: execution === "evm",
    execution,
    requestId: null,
    solanaTransaction: null,
    evmCall,
    btcPsbt,
    note,
  };
}

export async function quoteDex(input: {
  fromId: string;
  toId: string;
  amount: string;
  taker: string | null;
  dest: string | null;
  env: Record<string, string | undefined>;
}): Promise<DexQuote> {
  const from = assetById(input.fromId);
  const to = assetById(input.toId);
  if (!from || !to) throw new Error("that asset is not on the allowlist");
  const rail = quoteRail(from, to);
  if (!rail) throw new Error("choose two different assets");
  const base = toBaseUnits(input.amount, from.decimals);
  if (!base) throw new Error("enter an amount with at most the token's decimals");
  const taker = addressMatches(from.family, input.taker) ? input.taker : null;
  const dest = addressMatches(to.family, input.dest) ? input.dest : null;
  const feeEnv = readFeeEnv(input.env);
  const kind = rail === "jupiter" ? "jupiter" : from.family === "evm" ? "lifi-evm" : "lifi-other";
  const plan = feePlan(kind, feeEnv);
  const key = [rail, from.id, to.id, base, taker ?? "", dest ?? "", plan.bps, plan.recipient ?? ""].join("|");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < QUOTE_TTL_MS) return hit.quote;
  const pending = inflight.get(key);
  if (pending) return pending;
  const job = (async () => {
    await paceUpstream();
    if (rail === "jupiter") return jupiterQuote(from, to, base, taker, plan);
    if (rail === "lifi") return lifiQuote(from, to, base, taker, dest, plan, integratorName(feeEnv.integrator));
    const unreachable: never = rail;
    return unreachable;
  })()
    .then((quote) => {
      cache.set(key, { at: Date.now(), quote });
      return quote;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, job);
  return job;
}
