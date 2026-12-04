import {
  deleteRecord,
  editRecord,
  liveRecords,
  mergeArrayUnion,
  mergeBlobLWW,
  mergeCollections,
  mergeRecord,
  toSynced,
} from '@/constants/sync/merge';
import type { Synced, SyncedCollection } from '@/constants/sync/types';

/**
 * The generic sync merge engine. Every per-store merge (wardrobe, fit profile,
 * profile, search history) is built from these primitives, so their behaviour
 * is pinned down here in isolation, independent of any one store's schema.
 */

type Thing = { name: string };
const rec = (name: string, rev: number, updatedAt: number, deviceId = 'a', deletedAt?: number): Synced<Thing> => ({
  name,
  rev,
  updatedAt,
  deviceId,
  ...(deletedAt ? { deletedAt } : {}),
});

describe('mergeRecord', () => {
  it('takes whichever side exists when only one does', () => {
    const r = rec('only', 0, 100);
    expect(mergeRecord(r, undefined)).toBe(r);
    expect(mergeRecord(undefined, r)).toBe(r);
    expect(mergeRecord(undefined, undefined)).toBeUndefined();
  });

  it('the newer updatedAt wins regardless of which side it is', () => {
    const older = rec('old', 0, 100);
    const newer = rec('new', 0, 200);
    expect(mergeRecord(older, newer)).toBe(newer);
    expect(mergeRecord(newer, older)).toBe(newer);
  });

  it('a tie on updatedAt breaks on the higher rev', () => {
    const lowRev = rec('a', 1, 100);
    const highRev = rec('b', 5, 100);
    expect(mergeRecord(lowRev, highRev)).toBe(highRev);
    expect(mergeRecord(highRev, lowRev)).toBe(highRev);
  });

  it('a full tie (same updatedAt and rev) is stable — prefers local', () => {
    const local = rec('local', 2, 100);
    const remote = rec('remote', 2, 100);
    expect(mergeRecord(local, remote)).toBe(local);
  });

  it('is commutative and idempotent for equal inputs', () => {
    const a = rec('a', 3, 500);
    const b = rec('b', 1, 300);
    const ab = mergeRecord(a, b);
    const ba = mergeRecord(b, a);
    expect(ab).toBe(ba);
    expect(mergeRecord(ab, ab)).toBe(ab);
  });
});

describe('mergeCollections / liveRecords', () => {
  it('unions ids present on only one side', () => {
    const local: SyncedCollection<Thing> = { a: rec('a', 0, 1) };
    const remote: SyncedCollection<Thing> = { b: rec('b', 0, 1) };
    const merged = mergeCollections(local, remote);
    expect(Object.keys(merged).sort()).toEqual(['a', 'b']);
  });

  it('resolves a shared id by recency', () => {
    const local: SyncedCollection<Thing> = { x: rec('old', 0, 100) };
    const remote: SyncedCollection<Thing> = { x: rec('new', 0, 200) };
    expect(mergeCollections(local, remote).x.name).toBe('new');
  });

  it('a delete on one side beats an older edit on the other', () => {
    const local: SyncedCollection<Thing> = { x: rec('edited-locally', 1, 300) };
    const remote: SyncedCollection<Thing> = { x: rec('deleted-elsewhere', 2, 500, 'b', 500) };
    const merged = mergeCollections(local, remote);
    expect(merged.x.deletedAt).toBe(500);
    expect(liveRecords(merged)).toEqual([]);
  });

  it('an older delete is resurrected by a newer edit', () => {
    const local: SyncedCollection<Thing> = { x: rec('deleted-locally', 1, 100, 'a', 100) };
    const remote: SyncedCollection<Thing> = { x: rec('edited-elsewhere-after', 2, 400) };
    const merged = mergeCollections(local, remote);
    expect(merged.x.deletedAt).toBeUndefined();
    expect(liveRecords(merged).map((r) => r.name)).toEqual(['edited-elsewhere-after']);
  });

  it('never drops a record — union size is always >= either side', () => {
    const local: SyncedCollection<Thing> = { a: rec('a', 0, 1), shared: rec('shared-local', 0, 1) };
    const remote: SyncedCollection<Thing> = { b: rec('b', 0, 1), shared: rec('shared-remote', 0, 2) };
    const merged = mergeCollections(local, remote);
    expect(Object.keys(merged)).toHaveLength(3);
  });

  it('liveRecords drops only tombstoned entries', () => {
    const col: SyncedCollection<Thing> = {
      live: rec('live', 0, 1),
      gone: rec('gone', 0, 1, 'a', 1),
    };
    expect(liveRecords(col).map((r) => r.name)).toEqual(['live']);
  });
});

describe('record helpers', () => {
  it('toSynced starts at rev 0, not deleted', () => {
    const s = toSynced({ name: 'fresh' }, 'device-1', 42);
    expect(s).toEqual({ name: 'fresh', rev: 0, updatedAt: 42, deviceId: 'device-1' });
  });

  it('editRecord bumps rev/updatedAt/deviceId and clears any tombstone', () => {
    const before = rec('old', 3, 10, 'device-1', 999);
    const after = editRecord(before, { name: 'new' }, 'device-2', 20);
    expect(after).toEqual({ name: 'new', rev: 4, updatedAt: 20, deviceId: 'device-2', deletedAt: undefined });
  });

  it('deleteRecord tombstones without discarding the data', () => {
    const before = rec('kept', 1, 10);
    const after = deleteRecord(before, 'device-2', 20);
    expect(after.name).toBe('kept');
    expect(after.rev).toBe(2);
    expect(after.deletedAt).toBe(20);
  });
});

describe('mergeArrayUnion', () => {
  it('unions and de-duplicates by the default identity key', () => {
    expect(mergeArrayUnion(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('is additive-only — nothing present on either side is ever dropped', () => {
    const a = ['Streetwear', 'Y2K'];
    const b = ['Minimalist'];
    const merged = mergeArrayUnion(a, b);
    for (const tag of [...a, ...b]) expect(merged).toContain(tag);
  });

  it('supports a custom key for case-insensitive dedupe', () => {
    const merged = mergeArrayUnion(['olive.knits'], ['Olive.Knits', 'casskeeps'], (h) => h.toLowerCase());
    expect(merged).toEqual(['olive.knits', 'casskeeps']);
  });

  it('is commutative up to element order-of-first-appearance', () => {
    expect(new Set(mergeArrayUnion(['a', 'b'], ['c']))).toEqual(new Set(mergeArrayUnion(['c'], ['a', 'b'])));
  });
});

describe('mergeBlobLWW', () => {
  it('with no remote, local stands', () => {
    const local = { data: { bio: 'local' }, rev: 0, updatedAt: 100, deviceId: 'a' };
    expect(mergeBlobLWW(local, null)).toBe(local);
  });

  it('the newer blob wins in full — no field-by-field mixing', () => {
    const local = { data: { bio: 'local', handle: 'me' }, rev: 0, updatedAt: 100, deviceId: 'a' };
    const remote = { data: { bio: 'remote', handle: 'me' }, rev: 0, updatedAt: 200, deviceId: 'b' };
    expect(mergeBlobLWW(local, remote)).toBe(remote);
  });

  it('a tie breaks on rev, then favors local', () => {
    const local = { data: { v: 1 }, rev: 2, updatedAt: 100, deviceId: 'a' };
    const remoteHigherRev = { data: { v: 2 }, rev: 5, updatedAt: 100, deviceId: 'b' };
    expect(mergeBlobLWW(local, remoteHigherRev)).toBe(remoteHigherRev);
    const remoteLowerRev = { data: { v: 3 }, rev: 1, updatedAt: 100, deviceId: 'b' };
    expect(mergeBlobLWW(local, remoteLowerRev)).toBe(local);
  });
});
