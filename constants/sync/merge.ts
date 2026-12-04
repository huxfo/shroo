import type { RecordMeta, Synced, SyncedCollection } from './types';

/**
 * The generic merge engine — see `README.md` for the strategy this implements.
 * Every per-store merge (wardrobe, fit profile, profile, search history) is
 * built from these three primitives. Pure, deterministic, no I/O: given the
 * same two inputs, always the same output, regardless of call order.
 */

/**
 * Merge one record that may exist on either side. Newer `updatedAt` wins; a
 * genuine tie (same `updatedAt`, e.g. two devices offline at once) breaks on
 * the higher `rev`, then favors `local` so a merge is stable when re-run.
 * Never invents data: missing on one side just means "take the other side".
 */
export function mergeRecord<T>(
  local: Synced<T> | undefined,
  remote: Synced<T> | undefined,
): Synced<T> | undefined {
  if (!local) return remote;
  if (!remote) return local;
  if (local.updatedAt === remote.updatedAt) return local.rev >= remote.rev ? local : remote;
  return local.updatedAt > remote.updatedAt ? local : remote;
}

/**
 * Merge two collections keyed by id — the shape wardrobe items, profile posts
 * and search-history entries all share. A deleted record (tombstoned, not
 * removed) stays in the merged result so a later sync can still compare it;
 * `liveRecords` is what screens actually render.
 */
export function mergeCollections<T>(
  local: SyncedCollection<T>,
  remote: SyncedCollection<T>,
): SyncedCollection<T> {
  const ids = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const out: SyncedCollection<T> = {};
  for (const id of ids) {
    const merged = mergeRecord(local[id], remote[id]);
    if (merged) out[id] = merged;
  }
  return out;
}

/** The renderable records in a merged collection — tombstones filtered out. */
export function liveRecords<T>(collection: SyncedCollection<T>): Synced<T>[] {
  return Object.values(collection).filter((r) => !r.deletedAt);
}

/** Wrap a plain value as a fresh (rev 0, not deleted) synced record. */
export function toSynced<T>(data: T, deviceId: string, now: number = Date.now()): Synced<T> {
  return { ...data, rev: 0, updatedAt: now, deviceId } as Synced<T>;
}

/** Bump an existing record's revision/timestamp after a local edit. */
export function editRecord<T>(record: Synced<T>, patch: Partial<T>, deviceId: string, now: number = Date.now()): Synced<T> {
  return { ...record, ...patch, rev: record.rev + 1, updatedAt: now, deviceId, deletedAt: undefined };
}

/** Tombstone a record (soft delete) rather than removing it outright. */
export function deleteRecord<T>(record: Synced<T>, deviceId: string, now: number = Date.now()): Synced<T> {
  return { ...record, rev: record.rev + 1, updatedAt: now, deviceId, deletedAt: now };
}

/**
 * Union two arrays of plain values, de-duplicated by `keyFn` (default: the
 * value itself, coerced to a string). Used for additive, low-stakes fields —
 * liked creators, selected style tags — where a "conflict" is never real: if
 * it's true on either device, it should be true after the merge.
 */
export function mergeArrayUnion<T>(a: T[], b: T[], keyFn: (v: T) => string = (v) => String(v)): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const v of [...a, ...b]) {
    const k = keyFn(v);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  return out;
}

export type LWWBlob<T> = { data: T } & RecordMeta;

/**
 * Whole-value last-write-wins for a single blob (fit profile, profile
 * identity) — the field-level merge `mergeRecord` does for collection items
 * isn't worth the complexity here: these blobs are edited as one action, so
 * "take the newer edit in full" is the honest, explainable outcome.
 */
export function mergeBlobLWW<T>(local: LWWBlob<T>, remote: LWWBlob<T> | null): LWWBlob<T> {
  if (!remote) return local;
  if (local.updatedAt === remote.updatedAt) return local.rev >= remote.rev ? local : remote;
  return local.updatedAt > remote.updatedAt ? local : remote;
}
