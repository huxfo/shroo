/**
 * The verified-product cache.
 *
 * Holds what a retailer told us, with the timestamp it told us — the timestamp
 * is the point. A cached entry is never "the truth"; it's "what the shop said at
 * 14:02", and anything older than {@link FRESH_MS} is treated as needing a
 * re-read before it's shown as fact.
 *
 * Persisted so a cold start can show *dated* real data instead of nothing, and
 * bounded so it can't grow without limit on a device. Writes are coalesced
 * because verification happens in bursts (a screenful of tiles at a time).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { reportError } from '@/constants/errorReporting';
import type { Product } from '@/constants/catalog';

const STORAGE_KEY = 'shroo.catalog.live.v1';

/** How long a retailer's answer is treated as current. Stock moves; don't trust it for long. */
export const FRESH_MS = 15 * 60 * 1000;

/** Upper bound on persisted entries. Oldest reads are dropped first. */
const MAX_ENTRIES = 600;

const WRITE_DEBOUNCE_MS = 1_500;

export type CachedProduct = { product: Product; fetchedAt: number };

const memory = new Map<string, CachedProduct>();
let loaded = false;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

export function isFresh(entry: CachedProduct | undefined, now = Date.now()): boolean {
  return !!entry && now - entry.fetchedAt < FRESH_MS;
}

export function cacheGet(id: string): CachedProduct | undefined {
  return memory.get(id);
}

export function cachePut(product: Product, fetchedAt = Date.now()): void {
  memory.set(product.id, { product, fetchedAt });
  scheduleWrite();
}

export function cacheDelete(id: string): void {
  if (memory.delete(id)) scheduleWrite();
}

/** Everything cached, newest read first. */
export function cacheEntries(): CachedProduct[] {
  return [...memory.values()].sort((a, b) => b.fetchedAt - a.fetchedAt);
}

export function cacheSize(): number {
  return memory.size;
}

/** Test seam — drops both the in-memory copy and the pending write. */
export function cacheReset(): void {
  memory.clear();
  loaded = false;
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
}

/**
 * Load the persisted cache. Safe to call repeatedly; only the first call reads
 * from disk. A corrupt or unreadable store is discarded rather than thrown —
 * losing the cache costs a re-fetch, which is cheap.
 */
export async function cacheHydrate(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const entry of parsed) {
      const fetchedAt = Number(entry?.fetchedAt);
      const product = entry?.product;
      if (!Number.isFinite(fetchedAt) || !product || typeof product.id !== 'string') continue;
      if (!memory.has(product.id)) memory.set(product.id, { product, fetchedAt });
    }
  } catch (e) {
    reportError(e, { scope: 'catalog', detail: { op: 'cacheHydrate' } });
  }
}

function scheduleWrite(): void {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    void flush();
  }, WRITE_DEBOUNCE_MS);
}

/** Persist now. Trims to the most recently verified {@link MAX_ENTRIES}. */
export async function flush(): Promise<void> {
  try {
    const keep = cacheEntries().slice(0, MAX_ENTRIES);
    if (keep.length < memory.size) {
      memory.clear();
      for (const e of keep) memory.set(e.product.id, e);
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(keep));
  } catch (e) {
    reportError(e, { scope: 'catalog', detail: { op: 'cacheFlush' } });
  }
}
