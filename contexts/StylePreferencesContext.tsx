import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { getDeviceId, getDeviceIdSync } from '@/constants/deviceId';
import { MEASUREMENT_KEYS, MEASUREMENT_RANGES, type Measurements } from '@/constants/sizing';
import {
  clearPersisted,
  isFiniteNum,
  isRecord,
  isStr,
  loadPersisted,
  registerRecovery,
  savePersisted,
  strArray,
  type StoreConfig,
} from '@/constants/storage';
import { STYLE_TAGS, StyleTag } from '@/constants/styles';
import { mergeArrayUnion, mergeBlobLWW, type Synced } from '@/constants/sync';
import { hasEverydaySizes, type EverydaySizes } from '@/constants/fit/yourSize';
import { normalizeLetter } from '@/constants/fit/sizeLabels';

export type { Measurements } from '@/constants/sizing';

export const HEIGHTS = ['petite', 'average', 'tall', 'very tall'] as const;
export const BUILDS = ['slim', 'athletic', 'average', 'curvy', 'plus'] as const;
export type Height = (typeof HEIGHTS)[number];
export type Build = (typeof BUILDS)[number];

/**
 * The fit page asks only for everyday sizes now: a letter size (`sizeTop`),
 * a UK number size, a jeans waist and leg, and a UK shoe size. Style tags,
 * height, build, notes and measurements are older answers: still read from
 * storage so nothing someone saved is thrown away, but no longer asked for or
 * used.
 */
type FitCore = {
  selected: StyleTag[];
  sizeUk?: string;
  jeansWaist?: string;
  jeansLeg?: string;
  shoe?: string;
  height?: Height;
  build?: Build;
  sizeTop?: string;
  sizeBottom?: string;
  notes?: string;
  measurements?: Measurements;
};

/**
 * `rev` / `updatedAt` / `deviceId` are sync metadata (see `constants/sync`) —
 * additive, every existing reader is unaffected. This whole blob merges as one
 * unit (last-write-wins) on first login, except `selected`,
 * which are additive preferences and merge as a union regardless of which side
 * "wins" — see `constants/sync/README.md`.
 */
type Stored = Synced<FitCore>;

function freshMeta(deviceId: string, now = Date.now()) {
  return { rev: 0, updatedAt: now, deviceId };
}

const DEFAULTS: Stored = { selected: [], ...freshMeta('none', 0) };

const store: StoreConfig<Stored> = {
  key: 'shroo.fitProfile',
  version: 1,
  label: 'fit profile',
  defaults: DEFAULTS,
  legacyKey: 'shroo.fitProfile.v1',
  migrations: {},
  validate: (raw) => {
    if (!isRecord(raw)) return null;

    const rawSelected = strArray(raw.selected);
    const selected = rawSelected.filter((t): t is StyleTag => (STYLE_TAGS as readonly string[]).includes(t));

    // Only the three measurements we actually use, and only within a plausible
    // cm range — anything else (old `hipsCm`/`inseamCm`, out-of-range values) is
    // dropped on load.
    const m = isRecord(raw.measurements) ? raw.measurements : {};
    const measurements: Measurements = {};
    for (const k of MEASUREMENT_KEYS) {
      const val = m[k];
      const range = MEASUREMENT_RANGES[k];
      if (isFiniteNum(val) && val >= range.min && val <= range.max) measurements[k] = val;
    }

    const str = (v: unknown) => (isStr(v) && v.trim() ? v : undefined);

    const data: Stored = {
      selected,
      height: (HEIGHTS as readonly string[]).includes(raw.height as string) ? (raw.height as Height) : undefined,
      build: (BUILDS as readonly string[]).includes(raw.build as string) ? (raw.build as Build) : undefined,
      sizeTop: str(raw.sizeTop),
      sizeBottom: str(raw.sizeBottom),
      sizeUk: str(raw.sizeUk),
      jeansWaist: str(raw.jeansWaist),
      jeansLeg: str(raw.jeansLeg),
      shoe: str(raw.shoe),
      notes: isStr(raw.notes) ? raw.notes : undefined,
      measurements: Object.keys(measurements).length ? measurements : undefined,
      // Sync metadata — defaulted for data saved before it existed, same as
      // every other additive field here (no schema-version bump needed).
      rev: isFiniteNum(raw.rev) ? raw.rev : 0,
      updatedAt: isFiniteNum(raw.updatedAt) ? raw.updatedAt : Date.now(),
      deviceId: isStr(raw.deviceId) && raw.deviceId ? raw.deviceId : 'legacy',
    };
    return { data, clean: selected.length === rawSelected.length };
  },
};

type FitValue = Stored & {
  loaded: boolean;
  /** The everyday sizes, as the gauge and the shop pages read them. */
  sizes: EverydaySizes;
  /** True once the user has told us enough to actually filter. */
  hasFit: boolean;
  toggle: (tag: StyleTag) => void;
  update: (patch: Partial<Omit<FitCore, 'selected'>>) => void;
  setMeasurement: (key: keyof Measurements, cm: number | undefined) => void;
  clearMeasurements: () => void;
  hasMeasurements: boolean;
  hasUsualSize: boolean;
  /** Sync-only: merge a server snapshot into local state. See `constants/sync`. */
  applyRemoteMerge: (remote: Stored | null) => void;
};

const StylePreferencesContext = createContext<FitValue | null>(null);

export function StylePreferencesProvider({ children }: { children: ReactNode }) {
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

  const toggle = useCallback((tag: StyleTag) => {
    setState((s) =>
      touchState(s, { selected: s.selected.includes(tag) ? s.selected.filter((t) => t !== tag) : [...s.selected, tag] }, deviceId()),
    );
  }, []);

  const update = useCallback((patch: Partial<Omit<FitCore, 'selected'>>) => {
    setState((s) => touchState(s, patch, deviceId()));
  }, []);

  const setMeasurement = useCallback((key: keyof Measurements, cm: number | undefined) => {
    setState((s) => {
      const next = { ...s.measurements, [key]: cm };
      if (cm === undefined) delete next[key];
      const empty = Object.keys(next).length === 0;
      return touchState(s, { measurements: empty ? undefined : next }, deviceId());
    });
  }, []);

  const clearMeasurements = useCallback(() => {
    setState((s) => (s.measurements ? touchState(s, { measurements: undefined }, deviceId()) : s));
  }, []);

  /**
   * Merge a server snapshot into local state — see `constants/sync/README.md`.
   * The blob is whole-value LWW, except `selected`, which
   * always union: picking a style tag on two devices is never a real conflict.
   */
  const applyRemoteMerge = useCallback((remote: Stored | null) => {
    if (!remote) return;
    setState((s) => {
      const winner = mergeBlobLWW({ data: s, rev: s.rev, updatedAt: s.updatedAt, deviceId: s.deviceId }, {
        data: remote,
        rev: remote.rev,
        updatedAt: remote.updatedAt,
        deviceId: remote.deviceId,
      });
      return {
        ...winner.data,
        rev: winner.rev,
        updatedAt: winner.updatedAt,
        deviceId: winner.deviceId,
        selected: mergeArrayUnion(s.selected, remote.selected),
      };
    });
  }, []);

  const value = useMemo<FitValue>(() => {
    const m = state.measurements ?? {};
    const hasMeasurements = Object.values(m).some((v) => typeof v === 'number' && v > 0);
    const sizes = everydaySizes(state);
    const hasUsualSize = hasEverydaySizes(sizes);
    return {
      ...state,
      loaded,
      sizes,
      hasFit: hasUsualSize,
      hasMeasurements,
      hasUsualSize,
      toggle,
      update,
      setMeasurement,
      clearMeasurements,
      applyRemoteMerge,
    };
  }, [state, loaded, toggle, update, setMeasurement, clearMeasurements, applyRemoteMerge]);

  return <StylePreferencesContext.Provider value={value}>{children}</StylePreferencesContext.Provider>;
}

const isNum = (v: string | undefined, lo: number, hi: number) => {
  const n = Number(v?.trim());
  return Number.isFinite(n) && n >= lo && n <= hi ? String(n) : undefined;
};

/**
 * The everyday sizes, reading older answers where a newer one isn't given:
 * a number typed as the "tops" size is a UK size, and a 23–44 typed as the
 * "bottoms" size is a jeans waist.
 */
function everydaySizes(s: FitCore): EverydaySizes {
  const letter = normalizeLetter(s.sizeTop ?? '');
  return {
    letter,
    uk: s.sizeUk?.trim() || isNum(s.sizeTop, 2, 30) || isNum(s.sizeBottom, 2, 22),
    jeansWaist: s.jeansWaist?.trim() || isNum(s.sizeBottom, 23, 44),
    jeansLeg: s.jeansLeg?.trim() || undefined,
    shoe: s.shoe?.trim() || undefined,
  };
}

/** Apply a patch and bump the sync metadata in one step. */
function touchState(s: Stored, patch: Partial<FitCore>, deviceId: string, now: number = Date.now()): Stored {
  return { ...s, ...patch, rev: s.rev + 1, updatedAt: now, deviceId };
}

export function useStylePreferences(): FitValue {
  const ctx = useContext(StylePreferencesContext);
  if (!ctx) throw new Error('useStylePreferences must be used within StylePreferencesProvider');
  return ctx;
}
