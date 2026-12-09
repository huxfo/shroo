import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { track } from '@/constants/analytics';
import { getDeviceId, getDeviceIdSync } from '@/constants/deviceId';
import { monotonicNow } from '@/constants/monotonicNow';
import {
  clearPersisted,
  isFiniteNum,
  isNonEmptyStr,
  isRecord,
  loadPersisted,
  registerRecovery,
  savePersisted,
  strArray,
  type StoreConfig,
} from '@/constants/storage';
import { mergeCollections, type Synced, type SyncedCollection } from '@/constants/sync';

/**
 * Persisted search history — separate from `SearchContext` (the *current*
 * search, which stays session-only by design). A capped, deduplicated list of
 * past queries, kept because it's genuinely useful ("search again for…") and
 * because the account-sync design needs a real answer for "search history",
 * not a placeholder.
 *
 * Lowest-stakes store in the whole sync model: a repeat search just re-touches
 * its existing entry (bumping it back to "most recent") rather than
 * duplicating, and the merge is a plain union capped to the newest `MAX`
 * entries — no tombstones, no LWW. Losing an old, low-value search on merge
 * is an acceptable trade for keeping this simple; see `constants/sync/README.md`.
 */

export type SearchHistoryCore = { query: string; descriptors: string[] };
export type SearchHistoryEntry = Synced<SearchHistoryCore>;

const MAX_ENTRIES = 25;

/** The stable key an entry merges/dedupes by — the search itself, not when it happened. */
function keyOf(query: string, descriptors: string[]): string {
  return `${query.trim().toLowerCase()}|${descriptors.map((d) => d.trim().toLowerCase()).sort().join(',')}`;
}

type Stored = { entries: SyncedCollection<SearchHistoryCore> };
const DEFAULTS: Stored = { entries: {} };

function repairEntries(v: unknown): SyncedCollection<SearchHistoryCore> {
  if (!isRecord(v)) return {};
  const out: SyncedCollection<SearchHistoryCore> = {};
  for (const [key, raw] of Object.entries(v)) {
    if (!isRecord(raw) || !isNonEmptyStr(raw.query) || !isFiniteNum(raw.updatedAt)) continue;
    out[key] = {
      query: raw.query,
      descriptors: strArray(raw.descriptors),
      rev: isFiniteNum(raw.rev) ? raw.rev : 0,
      updatedAt: raw.updatedAt,
      deviceId: isNonEmptyStr(raw.deviceId) ? raw.deviceId : 'legacy',
    };
  }
  return out;
}

/** Newest `MAX_ENTRIES` by `updatedAt` — the only place this store ever loses data. */
function capped(entries: SyncedCollection<SearchHistoryCore>): SyncedCollection<SearchHistoryCore> {
  const sorted = Object.entries(entries).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(sorted.slice(0, MAX_ENTRIES));
}

const store: StoreConfig<Stored> = {
  key: 'shroo.searchHistory',
  version: 1,
  label: 'search history',
  defaults: DEFAULTS,
  migrations: {},
  validate: (raw) => {
    if (!isRecord(raw)) return null;
    const rawEntries = isRecord(raw.entries) ? raw.entries : {};
    const entries = capped(repairEntries(rawEntries));
    return { data: { entries }, clean: Object.keys(entries).length === Object.keys(rawEntries).length };
  },
};

type SearchHistoryValue = {
  loaded: boolean;
  /** Most recent first. */
  entries: SearchHistoryEntry[];
  record: (query: string, descriptors: string[]) => void;
  clear: () => void;
  /** Sync-only: merge a server snapshot into local state. See `constants/sync`. */
  applyRemoteMerge: (remote: SyncedCollection<SearchHistoryCore> | null) => void;
};

const SearchHistoryContext = createContext<SearchHistoryValue | null>(null);

export function SearchHistoryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Stored>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const hydrated = useRef(false);

  const deviceIdRef = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    getDeviceId().then((id) => {
      if (alive) deviceIdRef.current = id;
    });
    return () => {
      alive = false;
    };
  }, []);
  const deviceId = () => deviceIdRef.current ?? getDeviceIdSync();

  useEffect(() => {
    let alive = true;
    const settle = () => {
      hydrated.current = true;
      setLoaded(true);
    };
    loadPersisted(store)
      .then((r) => {
        if (!alive) return;
        setState(r.value);
        settle();
      })
      .catch(settle);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    void savePersisted(store, state);
  }, [state]);

  useEffect(() => {
    registerRecovery(store.key, async () => {
      await clearPersisted(store);
      setState(DEFAULTS);
      hydrated.current = true;
    });
  }, []);

  const record = useCallback((query: string, descriptors: string[]) => {
    const q = query.trim();
    if (!q) return;
    // Counted anonymously for the stats page: the words, never who searched.
    track('search', { term: q });
    const key = keyOf(q, descriptors);
    setState((s) => {
      const prev = s.entries[key];
      const entry: SearchHistoryEntry = {
        query: q,
        descriptors,
        rev: (prev?.rev ?? -1) + 1,
        updatedAt: monotonicNow(),
        deviceId: deviceId(),
      };
      return { entries: capped({ ...s.entries, [key]: entry }) };
    });
  }, []);

  const clear = useCallback(() => setState({ entries: {} }), []);

  /**
   * Merge a server snapshot in — a plain union, capped to the newest
   * `MAX_ENTRIES`. No tombstones: "clear history" is a local, low-stakes
   * action, not something that needs to travel between devices.
   */
  const applyRemoteMerge = useCallback((remote: SyncedCollection<SearchHistoryCore> | null) => {
    if (!remote) return;
    setState((s) => ({ entries: capped(mergeCollections(s.entries, remote)) }));
  }, []);

  const value = useMemo<SearchHistoryValue>(() => {
    const entries = Object.values(state.entries).sort((a, b) => b.updatedAt - a.updatedAt);
    return { loaded, entries, record, clear, applyRemoteMerge };
  }, [state, loaded, record, clear, applyRemoteMerge]);

  return <SearchHistoryContext.Provider value={value}>{children}</SearchHistoryContext.Provider>;
}

export function useSearchHistory(): SearchHistoryValue {
  const ctx = useContext(SearchHistoryContext);
  if (!ctx) throw new Error('useSearchHistory must be used within SearchHistoryProvider');
  return ctx;
}
