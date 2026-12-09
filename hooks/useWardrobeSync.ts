import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { reportError } from '@/constants/errorReporting';
import { SyncConflictError, type SyncProvider } from '@/constants/sync';
import { mergeWardrobeState, repairWardrobeSnapshot, wardrobeSnapshotKey, type WardrobeSnapshot } from '@/contexts/WardrobeContext';

const STORE = 'shroo.wardrobe';
const MAX_ATTEMPTS = 4;
/** Wait this long after the last change before saving, so a burst of taps is one save. */
const SAVE_AFTER_MS = 1_500;

export type WardrobeSyncStatus = 'off' | 'syncing' | 'saved' | 'error';

type SyncDeps = {
  provider: SyncProvider;
  userId: string;
  local: () => WardrobeSnapshot;
  apply: (merged: WardrobeSnapshot) => void;
};

/**
 * One full round: pull the account's copy, merge it with this device's,
 * keep the result here, and save it back if the account's copy was behind.
 * If another device saved in between, start again from its copy. Returns the
 * key of what both sides now hold, or null if it never settled.
 */
export async function syncWardrobeOnce({ provider, userId, local, apply }: SyncDeps): Promise<string | null> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const remote = await provider.pull<unknown>(STORE, userId);
    const remoteState = remote ? repairWardrobeSnapshot(remote.data) : null;
    const here = local();
    const merged = remoteState ? mergeWardrobeState(here, remoteState) : here;
    const mergedKey = wardrobeSnapshotKey(merged);
    if (mergedKey !== wardrobeSnapshotKey(here)) apply(merged);
    if (remoteState && mergedKey === wardrobeSnapshotKey(remoteState)) return mergedKey;
    try {
      await provider.push(STORE, userId, { rev: remote?.rev ?? 0, updatedAt: Date.now(), data: merged });
      return mergedKey;
    } catch (e) {
      if (!(e instanceof SyncConflictError)) throw e;
    }
  }
  return null;
}

/**
 * Keeps a signed-in shopper's wardrobes in step with their account: once on
 * sign-in (which also folds in anything saved here before signing in), shortly
 * after every change, and whenever the app or tab comes back into view.
 * Local saving never waits on this; if the network is down, the next round
 * picks it up.
 */
export function useWardrobeSync(opts: {
  provider: SyncProvider | null;
  userId: string | null;
  local: () => WardrobeSnapshot;
  apply: (merged: WardrobeSnapshot) => void;
  /** Changes whenever the wardrobe does. */
  changeSignal: unknown;
}) {
  const { provider, userId, changeSignal } = opts;
  const [status, setStatus] = useState<WardrobeSyncStatus>('off');
  const [firstSyncFor, setFirstSyncFor] = useState<string | null>(null);

  const latest = useRef(opts);
  // First effect declared, so later effects (and anything they start) read this render's values.
  useEffect(() => {
    latest.current = opts;
  });
  const current = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);
  const syncedKey = useRef<string | null>(null);

  /** Resolves true once this device and the account hold the same wardrobes. Calls made mid-round queue one more round. */
  const run = useCallback((): Promise<boolean> => {
    if (current.current) {
      again.current = true;
      return current.current;
    }
    const { provider: p, userId: id } = latest.current;
    if (!p || !id) return Promise.resolve(false);
    setStatus('syncing');
    const round = (async () => {
      try {
        do {
          again.current = false;
          const key = await syncWardrobeOnce({ provider: p, userId: id, local: () => latest.current.local(), apply: (m) => latest.current.apply(m) });
          if (latest.current.userId !== id) return false; // signed out mid-sync
          if (key === null) throw new Error('wardrobe sync never settled');
          syncedKey.current = key;
          setFirstSyncFor(id);
        } while (again.current);
        setStatus('saved');
        return true;
      } catch (e) {
        reportError(e, { scope: 'sync', detail: { op: 'wardrobe' } });
        setStatus('error');
        return false;
      } finally {
        current.current = null;
      }
    })();
    current.current = round;
    return round;
  }, []);

  // Sign-in (or a different account): sync straight away.
  useEffect(() => {
    syncedKey.current = null;
    if (provider && userId) void run();
  }, [provider, userId, run]);

  // After a change: save shortly, unless it's just the merge we applied ourselves.
  useEffect(() => {
    if (!provider || !userId || firstSyncFor !== userId) return;
    if (wardrobeSnapshotKey(latest.current.local()) === syncedKey.current) return;
    const t = setTimeout(() => void run(), SAVE_AFTER_MS);
    return () => clearTimeout(t);
  }, [changeSignal, provider, userId, firstSyncFor, run]);

  // Back in view: pick up anything saved on another device meanwhile.
  useEffect(() => {
    if (!provider || !userId) return;
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
      const onVisible = () => {
        if (document.visibilityState === 'visible') void run();
      };
      document.addEventListener('visibilitychange', onVisible);
      return () => document.removeEventListener('visibilitychange', onVisible);
    }
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void run();
    });
    return () => sub.remove();
  }, [provider, userId, run]);

  return { status: userId ? status : ('off' as const), firstSyncDone: !!userId && firstSyncFor === userId, syncNow: run };
}
