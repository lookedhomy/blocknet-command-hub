import { PUBLIC_CACHE_TTL_MS } from "@/lib/public-refresh";
import type { Via } from "@/lib/types";

const FRESH_MS = PUBLIC_CACHE_TTL_MS;
const NEGATIVE_MS = 12_000;
const STALE_MAX_MS = 20 * 60_000;

type Entry = {
  value: unknown;
  fetchedAt: number;
  via: Via;
};

type Failure = {
  at: number;
  error: string;
};

export type CacheHit<T> = {
  value: T;
  fetchedAt: number;
  via: Via;
  stale: boolean;
  error: string | null;
};

const memory = new Map<string, Entry>();
const failures = new Map<string, Failure>();
const inflight = new Map<string, Promise<Entry>>();

function messageOf(error: unknown): string {
  const raw = error instanceof Error ? error.message : "upstream failed";
  return raw.replace(/\s+/g, " ").trim().slice(0, 180);
}

export async function cached<T>(
  key: string,
  force: boolean,
  loader: () => Promise<{ value: T; via: Via }>,
): Promise<CacheHit<T> | { value: null; fetchedAt: null; via: null; stale: false; error: string }> {
  // `force` is ignored. Public ?refresh=1 must not shorten the TTL or the negative cache.
  void force;
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && now - hit.fetchedAt < FRESH_MS) {
    return { value: hit.value as T, fetchedAt: hit.fetchedAt, via: hit.via, stale: false, error: null };
  }

  const failure = failures.get(key);
  if (failure && now - failure.at < NEGATIVE_MS) {
    if (hit && now - hit.fetchedAt < STALE_MAX_MS) {
      return { value: hit.value as T, fetchedAt: hit.fetchedAt, via: hit.via, stale: true, error: failure.error };
    }
    return { value: null, fetchedAt: null, via: null, stale: false, error: failure.error };
  }

  let pending = inflight.get(key);
  if (!pending) {
    pending = loader()
      .then((loaded) => {
        const entry: Entry = { value: loaded.value, fetchedAt: Date.now(), via: loaded.via };
        memory.set(key, entry);
        failures.delete(key);
        return entry;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, pending);
  }

  try {
    const entry = await pending;
    return { value: entry.value as T, fetchedAt: entry.fetchedAt, via: entry.via, stale: false, error: null };
  } catch (error) {
    const text = messageOf(error);
    failures.set(key, { at: Date.now(), error: text });
    const latest = memory.get(key);
    if (latest && Date.now() - latest.fetchedAt < STALE_MAX_MS) {
      return { value: latest.value as T, fetchedAt: latest.fetchedAt, via: latest.via, stale: true, error: text };
    }
    return { value: null, fetchedAt: null, via: null, stale: false, error: text };
  }
}
