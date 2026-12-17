import type { Via } from "@/lib/types";
import { cached, type CacheHit } from "@/lib/server/cache";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const DIRECT_TIMEOUT_MS = 8_000;
const RELAY_TIMEOUT_MS = 15_000;
const MAX_BODY = 1_500_000;

export const URLS = {
  ticker: "https://safe.trade/api/v2/peatio/public/markets/bntusdt/tickers",
  depth: "https://safe.trade/api/v2/peatio/public/markets/bntusdt/depth?limit=50",
  trades: "https://safe.trade/api/v2/peatio/public/markets/bntusdt/trades",
  kline: "https://safe.trade/api/v2/trade/public/markets/bntusdt/k-line?period=1440&limit=90",
  currency: "https://safe.trade/api/v2/trade/public/currencies/bnt",
  poolStats: "https://bntpool.com/api/stats",
  poolInfo: "https://bntpool.com/api/info",
  nodes: "https://blocknetnodes.toxicrainbows.com/api/stats",
  explorerStats: "https://explorer.blocknetcrypto.com/stats",
} as const;

const SAFE_URLS = new Set<string>([URLS.ticker, URLS.depth, URLS.trades, URLS.kline, URLS.currency]);

const FIXED_URLS = new Set<string>([
  ...SAFE_URLS,
  URLS.poolStats,
  URLS.poolInfo,
  URLS.nodes,
  URLS.explorerStats,
]);

function assertFixed(url: string): void {
  if (!FIXED_URLS.has(url)) throw new Error("refusing a non-allowlisted upstream URL");
}

export function blockDataUrl(height: number): string {
  if (!Number.isInteger(height) || height < 0 || height > 2_000_000) {
    throw new Error("refusing an out-of-range block height");
  }
  return `https://explorer.blocknetcrypto.com/blockdata/${height}`;
}

function looksLikeHtml(text: string): boolean {
  return text.trimStart().startsWith("<");
}

function isCloudflareBlock(status: number, text: string): boolean {
  if (status === 403 || status === 503) return true;
  return /cloudflare|attention required|cf-error-details/i.test(text);
}

async function fetchDirect(url: string, timeoutMs: number): Promise<{ status: number; text: string }> {
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9",
      "User-Agent": BROWSER_UA,
      Referer: url.startsWith("https://safe.trade") ? "https://safe.trade/" : new URL(url).origin + "/",
    },
  });
  const text = await response.text();
  if (text.length > MAX_BODY) throw new Error("upstream payload was too large");
  return { status: response.status, text };
}

function sameResource(requested: string, finalUrl: string): boolean {
  const left = new URL(requested);
  const right = new URL(finalUrl);
  if (left.origin !== right.origin || left.pathname !== right.pathname) return false;
  const leftQuery = [...left.searchParams.entries()].sort().toString();
  const rightQuery = [...right.searchParams.entries()].sort().toString();
  return leftQuery === rightQuery;
}

async function fetchRelay(url: string): Promise<string> {
  if (!SAFE_URLS.has(url)) throw new Error("refusing to relay a non-SafeTrade URL");
  const response = await fetch(`https://r.jina.ai/${url}`, {
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(RELAY_TIMEOUT_MS),
    headers: {
      Accept: "application/json",
      "User-Agent": BROWSER_UA,
    },
  });
  if (!response.ok) throw new Error(`SafeTrade relay HTTP ${response.status}`);
  const envelope = (await response.json()) as unknown;
  if (!envelope || typeof envelope !== "object") throw new Error("SafeTrade relay returned an unexpected envelope");
  const data = (envelope as { data?: unknown }).data;
  if (!data || typeof data !== "object") throw new Error("SafeTrade relay omitted the document");
  const record = data as { text?: unknown; content?: unknown; finalUrl?: unknown; httpStatus?: unknown };
  const body = typeof record.text === "string" ? record.text : typeof record.content === "string" ? record.content : null;
  if (body === null || typeof record.finalUrl !== "string") {
    throw new Error("SafeTrade relay omitted the document body");
  }
  if (typeof record.httpStatus === "number" && (record.httpStatus < 200 || record.httpStatus >= 300)) {
    throw new Error(`SafeTrade relay HTTP ${record.httpStatus}`);
  }
  if (!sameResource(url, record.finalUrl)) throw new Error("SafeTrade relay URL did not match the request");
  if (body.length > MAX_BODY) throw new Error("SafeTrade relay payload was too large");
  return body;
}

async function loadSafeTrade(url: string): Promise<{ value: unknown; via: Via }> {
  if (!SAFE_URLS.has(url)) throw new Error("refusing a non-allowlisted SafeTrade URL");
  try {
    const direct = await fetchDirect(url, DIRECT_TIMEOUT_MS);
    if (direct.status >= 200 && direct.status < 300 && !looksLikeHtml(direct.text)) {
      return { value: JSON.parse(direct.text) as unknown, via: "direct" };
    }
    if (!isCloudflareBlock(direct.status, direct.text)) {
      throw new Error(`SafeTrade HTTP ${direct.status}`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("SafeTrade HTTP")) throw error;
    if (error instanceof SyntaxError) throw new Error("SafeTrade returned invalid JSON");
  }
  const text = await fetchRelay(url);
  try {
    return { value: JSON.parse(text) as unknown, via: "relay" };
  } catch {
    throw new Error("SafeTrade relay returned invalid JSON");
  }
}

async function loadDirectJson(url: string): Promise<{ value: unknown; via: Via }> {
  assertFixed(url);
  const direct = await fetchDirect(url, DIRECT_TIMEOUT_MS);
  if (direct.status < 200 || direct.status >= 300) throw new Error(`upstream HTTP ${direct.status}`);
  if (looksLikeHtml(direct.text)) throw new Error("upstream returned HTML instead of JSON");
  try {
    return { value: JSON.parse(direct.text) as unknown, via: "direct" };
  } catch {
    throw new Error("upstream returned invalid JSON");
  }
}

async function loadDirectText(url: string): Promise<{ value: string; via: Via }> {
  assertFixed(url);
  const direct = await fetchDirect(url, DIRECT_TIMEOUT_MS);
  if (direct.status < 200 || direct.status >= 300) throw new Error(`upstream HTTP ${direct.status}`);
  return { value: direct.text, via: "direct" };
}

export function readJson(key: string, force: boolean): Promise<CacheHit<unknown> | { value: null; fetchedAt: null; via: null; stale: false; error: string }> {
  if (SAFE_URLS.has(key)) return cached(key, force, () => loadSafeTrade(key));
  return cached(key, force, () => loadDirectJson(key));
}

export function readText(key: string, force: boolean): Promise<CacheHit<string> | { value: null; fetchedAt: null; via: null; stale: false; error: string }> {
  return cached(key, force, () => loadDirectText(key));
}

export async function readBlock(height: number, force: boolean): Promise<CacheHit<unknown> | { value: null; fetchedAt: null; via: null; stale: false; error: string }> {
  const url = blockDataUrl(height);
  return cached(url, force, async () => {
    const direct = await fetchDirect(url, DIRECT_TIMEOUT_MS);
    if (direct.status === 404 || direct.text.trim().startsWith("block not found")) {
      throw new Error("block not found");
    }
    if (direct.status < 200 || direct.status >= 300) throw new Error(`blockdata HTTP ${direct.status}`);
    try {
      return { value: JSON.parse(direct.text) as unknown, via: "direct" as const };
    } catch {
      throw new Error("blockdata was not JSON");
    }
  });
}
