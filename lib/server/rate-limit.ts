import { LruMap } from "@/lib/server/lru";

export const QUOTE_LIMIT = 20;
export const EXECUTE_LIMIT = 8;
export const VERIFY_LIMIT = 12;
export const LIST_LIMIT = 6;
export const MARKET_READ_LIMIT = 60;
export const RATE_WINDOW_MS = 60_000;
const MAX_BUCKETS = 2_000;

const buckets = new LruMap<number[]>(MAX_BUCKETS);

const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^[0-9a-fA-F:]{2,64}$/;

function isIp(value: string): boolean {
  return IPV4.test(value) || (value.includes(":") && IPV6.test(value));
}

/** Prefer the proxy's own client address. The last forwarded hop is kept; a caller-supplied first hop is not. */
export function clientAddress(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim() ?? "";
  if (isIp(real)) return real;
  const forwarded = headers.get("x-forwarded-for") ?? "";
  const hops = forwarded
    .split(",")
    .map((part) => part.trim())
    .filter(isIp);
  return hops[hops.length - 1] ?? "unknown";
}

export function slidingWindow(key: string, limit: number, windowMs: number, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
  const current = buckets.get(key) ?? [];
  const fresh = current.filter((stamp) => now - stamp < windowMs);
  if (fresh.length >= limit) {
    buckets.set(key, fresh);
    const oldest = fresh[0] ?? now;
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
  }
  fresh.push(now);
  buckets.set(key, fresh);
  return { allowed: true, retryAfterSec: 0 };
}
