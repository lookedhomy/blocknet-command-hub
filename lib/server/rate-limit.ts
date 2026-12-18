import { LruMap } from "@/lib/server/lru";

export const QUOTE_LIMIT = 20;
export const EXECUTE_LIMIT = 8;
export const VERIFY_LIMIT = 12;
export const LIST_LIMIT = 6;
export const MARKET_READ_LIMIT = 60;
export const PUBLIC_READ_LIMIT = 40;
export const RATE_WINDOW_MS = 60_000;
const MAX_BUCKETS = 2_000;
const ANON_SLOTS = 32;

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

function fnv32(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** One bucket per route. A request with no client IP lands in one of 32 slots for that route only. */
export function routeBucket(headers: Headers, route: string): string {
  if (!/^[a-z0-9-]{1,40}$/.test(route)) throw new Error("that rate-limit route was rejected");
  const ip = clientAddress(headers);
  if (ip !== "unknown") return `${route}:${ip}`;
  const material = `${headers.get("user-agent") ?? ""}\n${headers.get("accept-language") ?? ""}`.slice(0, 240);
  return `${route}:anon:${fnv32(material) % ANON_SLOTS}`;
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
