import { getCache } from "@vercel/functions";

function safeGetCache() {
  try {
    return getCache({ namespace: "pulsewa" });
  } catch {
    return null;
  }
}

export async function getCachedValue<T>(key: string): Promise<T | null> {
  const cache = safeGetCache();
  if (!cache) return null;
  try {
    const val = await cache.get(key);
    return (val as T) ?? null;
  } catch {
    return null;
  }
}

export async function setCachedValue<T>(
  key: string,
  value: T,
  options: { ttl: number; tags: string[]; name: string }
): Promise<void> {
  const cache = safeGetCache();
  if (!cache) return;
  try {
    await cache.set(key, value, options);
  } catch {
    // Runtime Cache unavailable outside Vercel runtime; fall back to origin
  }
}

export async function invalidateAccountCache(
  accountId: string,
  scope?: "automations" | "logs"
): Promise<void> {
  const cache = safeGetCache();
  if (!cache) return;
  try {
    if (scope) {
      await cache.expireTag(`wa:${scope}:${accountId}`);
    } else {
      await cache.expireTag([
        `wa:account:${accountId}`,
        `wa:automations:${accountId}`,
        `wa:logs:${accountId}`,
      ]);
    }
  } catch {
    // Ignore when running outside Vercel Runtime Cache
  }
}
