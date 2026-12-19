/**
 * Hafif, kullanıcıya özel bellek içi Stale-While-Revalidate (SWR) ekran önbelleği.
 * Sekmeler arası geçişte (Ana Sayfa, Keşfet, Reks, Profil, Bildirimler) sıfır bekleme
 * süresiyle son veriyi anında gösterir ve arka planda taze veriyi eşitler.
 */

interface CacheEntry<T> {
  data: T;
  savedAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const MAX_ENTRIES = 80;

export function getScreenCache<T>(key: string, maxAgeMs = 10 * 60_000): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > maxAgeMs) {
    store.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setScreenCache<T>(key: string, data: T): void {
  if (store.size >= MAX_ENTRIES && !store.has(key)) {
    const firstKey = store.keys().next().value;
    if (firstKey !== undefined) store.delete(firstKey);
  }
  store.set(key, { data, savedAt: Date.now() });
}

export function invalidateScreenCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
