import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { reportError } from '@/constants/errorReporting';

/* ------------------------------------------------------------------------- *
 *  Reusable local persistence for Shroo's offline-first state.
 *
 *  On disk every store is an envelope:
 *      { "v": <schemaVersion>, "data": <T> }
 *  under `${key}` (e.g. "shroo.wardrobe"). Loading a store:
 *
 *    1. read the envelope; if `v` is behind, run `migrations` up to the current
 *       version. An un-enveloped value under our key is treated as v1.
 *    2. if there's nothing under our key, import once from `legacyKey`
 *       (the old un-versioned value) as v1.
 *    3. hand the result to `validate`, which repairs it (drop bad fields /
 *       array items) or rejects it outright.
 *    4. anything unusable falls back to `defaults`, and the raw bytes are copied
 *       to `${key}.corrupt` so nothing is lost and the user can be told.
 *
 *  No path here throws or swallows a failure silently: every problem is logged
 *  and pushed to the health registry, which drives the on-screen recovery
 *  notice (`components/StorageNotice.tsx`).
 * ------------------------------------------------------------------------- */

// --- validation helpers (used by each store's `validate`) -----------------

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const isStr = (v: unknown): v is string => typeof v === 'string';
export const isNonEmptyStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
export const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
export const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isStr) : []);

// --- config --------------------------------------------------------------

export type ValidateResult<T> = {
  /** The value to use — always present. */
  data: T;
  /** false when the input had to be repaired (bad fields or items dropped). */
  clean: boolean;
};

/** Return `null` to reject the saved data entirely (→ defaults + hard notice). */
export type Validate<T> = (raw: unknown) => ValidateResult<T> | null;

/** Upgrade data by one schema version. `migrations[1]` turns v1 data into v2 data. */
export type Migration = (data: unknown) => unknown;

export type StoreConfig<T> = {
  /** Storage key, e.g. "shroo.wardrobe" — no version suffix. */
  key: string;
  /** Current schema version, >= 1. Bump when `T`'s shape changes and add a migration. */
  version: number;
  /** Friendly name for the recovery notice, e.g. "wardrobe". */
  label: string;
  /** Used whenever there is nothing valid to load. */
  defaults: T;
  validate: Validate<T>;
  /** Keyed by the version they upgrade FROM; run in sequence. */
  migrations?: Record<number, Migration>;
  /** Old un-versioned key to import from once (treated as schema v1). */
  legacyKey?: string;
};

export type StorageFailure = {
  op: 'load' | 'save';
  reason: 'parse' | 'validate' | 'migrate' | 'io';
  message: string;
};

export type LoadOutcome<T> = {
  value: T;
  /** true when saved data was salvaged (some of it was dropped). */
  repaired: boolean;
  /** set when saved data could not be read at all — `value` is the defaults. */
  failure?: StorageFailure;
};

export type SaveOutcome = { ok: boolean; failure?: StorageFailure };

// --- health registry ----------------------------------------------------

export type StoreHealth = {
  key: string;
  label: string;
  /** saved data was salvaged (soft — data mostly fine). */
  repaired: boolean;
  /** could not load, or cannot save (hard). */
  failure?: StorageFailure;
  /** Reset this store to its defaults and forget the bad data. */
  reset?: () => Promise<void>;
};

const healthMap = new Map<string, StoreHealth>();
let healthArr: StoreHealth[] = [];
const healthListeners = new Set<() => void>();

function publishHealth() {
  healthArr = [...healthMap.values()];
  healthListeners.forEach((l) => l());
}

function mergeHealth(key: string, patch: Partial<StoreHealth>) {
  const prev = healthMap.get(key);
  healthMap.set(key, {
    key,
    label: patch.label ?? prev?.label ?? key,
    repaired: patch.repaired ?? prev?.repaired ?? false,
    failure: 'failure' in patch ? patch.failure : prev?.failure,
    reset: patch.reset ?? prev?.reset,
  });
  publishHealth();
}

/** Contexts call this once so the recovery notice can offer "start fresh". */
export function registerRecovery(key: string, reset: () => Promise<void>): void {
  mergeHealth(key, { reset });
}

function subscribeHealth(l: () => void) {
  healthListeners.add(l);
  return () => {
    healthListeners.delete(l);
  };
}

export function storageHealthSnapshot(): StoreHealth[] {
  return healthArr;
}

/** Live list of stores that need the user's attention (repaired or failed). */
export function useStorageHealth(): StoreHealth[] {
  return useSyncExternalStore(subscribeHealth, storageHealthSnapshot, storageHealthSnapshot);
}

// --- internals --------------------------------------------------------

type Envelope = { v: number; data: unknown };
const isEnvelope = (v: unknown): v is Envelope =>
  isRecord(v) && typeof v.v === 'number' && 'data' in v;

const msg = (e: unknown): string => String((e as { message?: unknown } | undefined)?.message ?? e);

function warn(key: string, text: string, e?: unknown) {
  // Deliberately loud — persistence problems are never swallowed.
  console.warn(`[storage] ${key}: ${text}${e !== undefined ? ` — ${msg(e)}` : ''}`);
}

async function backupCorrupt(key: string, raw: string) {
  try {
    await AsyncStorage.setItem(`${key}.corrupt`, raw);
    warn(key, `unreadable data copied to "${key}.corrupt" and kept for recovery`);
  } catch (e) {
    warn(key, 'could not back up unreadable data', e);
  }
}

function runMigrations(
  config: StoreConfig<unknown>,
  fromVersion: number,
  data: unknown,
): { data: unknown; ran: boolean; failed: boolean } {
  let cur = data;
  let v = fromVersion;
  let ran = false;
  while (v < config.version) {
    const step = config.migrations?.[v];
    if (!step) {
      warn(config.key, `missing migration from v${v} to v${v + 1} — reading data as-is`);
      return { data: cur, ran, failed: true };
    }
    try {
      cur = step(cur);
    } catch (e) {
      warn(config.key, `migration v${v}→v${v + 1} threw`, e);
      return { data: cur, ran, failed: true };
    }
    v += 1;
    ran = true;
  }
  return { data: cur, ran, failed: false };
}

async function writeEnvelope<T>(config: StoreConfig<T>, value: T): Promise<void> {
  const env: Envelope = { v: config.version, data: value };
  await AsyncStorage.setItem(config.key, JSON.stringify(env));
}

// --- public API ------------------------------------------------------

export async function loadPersisted<T>(config: StoreConfig<T>): Promise<LoadOutcome<T>> {
  mergeHealth(config.key, { label: config.label });

  const finish = (o: LoadOutcome<T>): LoadOutcome<T> => {
    mergeHealth(config.key, { label: config.label, repaired: o.repaired, failure: o.failure });
    if (o.failure) {
      reportError(o.failure.message, {
        scope: `storage:${config.key}`,
        detail: { op: o.failure.op, reason: o.failure.reason },
      });
    }
    return o;
  };

  let raw: string | null = null;
  try {
    raw = await AsyncStorage.getItem(config.key);
  } catch (e) {
    warn(config.key, 'storage read failed — using defaults for now', e);
    return finish({ value: config.defaults, repaired: false, failure: { op: 'load', reason: 'io', message: msg(e) } });
  }

  let fromVersion = config.version;
  let parsed: unknown;
  let hadData = false;
  let fromLegacy = false;

  if (raw != null) {
    try {
      const value = JSON.parse(raw);
      if (isEnvelope(value)) {
        parsed = value.data;
        fromVersion = value.v;
      } else {
        parsed = value; // un-enveloped value under our key → treat as v1
        fromVersion = 1;
      }
      hadData = true;
    } catch (e) {
      warn(config.key, 'saved data is not valid JSON — using defaults', e);
      await backupCorrupt(config.key, raw);
      return finish({
        value: config.defaults,
        repaired: false,
        failure: { op: 'load', reason: 'parse', message: msg(e) },
      });
    }
  } else if (config.legacyKey) {
    let legacyRaw: string | null = null;
    try {
      legacyRaw = await AsyncStorage.getItem(config.legacyKey);
    } catch (e) {
      warn(config.key, `could not read legacy key "${config.legacyKey}"`, e);
    }
    if (legacyRaw != null) {
      try {
        parsed = JSON.parse(legacyRaw);
        fromVersion = 1;
        hadData = true;
        fromLegacy = true;
      } catch (e) {
        warn(config.key, `legacy data at "${config.legacyKey}" is not valid JSON — using defaults`, e);
        await backupCorrupt(config.legacyKey, legacyRaw);
        return finish({
          value: config.defaults,
          repaired: false,
          failure: { op: 'load', reason: 'parse', message: msg(e) },
        });
      }
    }
  }

  if (!hadData) {
    return finish({ value: config.defaults, repaired: false });
  }

  let migrateFailed = false;
  let migrated = parsed;
  if (fromVersion < config.version) {
    const m = runMigrations(config as StoreConfig<unknown>, fromVersion, parsed);
    migrated = m.data;
    migrateFailed = m.failed;
  } else if (fromVersion > config.version) {
    warn(config.key, `saved data is newer (v${fromVersion} > v${config.version}) — reading what we can`);
  }

  let result: ValidateResult<T> | null;
  try {
    result = config.validate(migrated);
  } catch (e) {
    warn(config.key, 'validator threw — using defaults', e);
    result = null;
  }

  if (!result) {
    warn(config.key, 'saved data did not pass validation — using defaults');
    if (raw != null) await backupCorrupt(config.key, raw);
    return finish({
      value: config.defaults,
      repaired: false,
      failure: { op: 'load', reason: migrateFailed ? 'migrate' : 'validate', message: 'saved data was unusable' },
    });
  }

  const repaired = !result.clean || migrateFailed;
  if (repaired) warn(config.key, 'saved data was repaired — some of it could not be restored');

  // Re-persist in the current envelope shape whenever we changed anything.
  if (repaired || fromLegacy || fromVersion !== config.version) {
    try {
      await writeEnvelope(config, result.data);
    } catch (e) {
      warn(config.key, 'could not re-save migrated data (will retry on next change)', e);
    }
  }

  return finish({ value: result.data, repaired });
}

export async function savePersisted<T>(config: StoreConfig<T>, value: T): Promise<SaveOutcome> {
  try {
    await writeEnvelope(config, value);
    const prev = healthMap.get(config.key);
    if (prev?.failure?.op === 'save') mergeHealth(config.key, { failure: undefined });
    return { ok: true };
  } catch (e) {
    warn(config.key, 'could not save — your changes are kept in memory but not written to disk', e);
    const failure: StorageFailure = { op: 'save', reason: 'io', message: msg(e) };
    mergeHealth(config.key, { label: config.label, failure });
    reportError(e, { scope: `storage:${config.key}`, detail: { op: 'save', reason: 'io' } });
    return { ok: false, failure };
  }
}

/** Wipe a store: remove its key + corrupt backup and mark it healthy. */
export async function clearPersisted<T>(config: StoreConfig<T>): Promise<void> {
  try {
    await AsyncStorage.multiRemove([config.key, `${config.key}.corrupt`]);
    if (config.legacyKey) await AsyncStorage.removeItem(config.legacyKey).catch(() => {});
  } catch (e) {
    warn(config.key, 'could not clear stored data', e);
  }
  mergeHealth(config.key, { label: config.label, repaired: false, failure: undefined });
}
