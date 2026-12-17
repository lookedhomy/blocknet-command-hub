/** Fresh window for public market, pool, node, and chain reads. */
export const PUBLIC_CACHE_TTL_MS = 45_000;

/**
 * Public routes accept `?refresh=1` and discard it.
 * A visitor cannot force a new upstream read while a cached value is still fresh.
 */
export function publicForceFlag(refresh: string | null): false {
  void refresh;
  return false;
}
