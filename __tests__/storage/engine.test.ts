import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearPersisted,
  loadPersisted,
  savePersisted,
  storageHealthSnapshot,
  type StoreConfig,
} from '@/constants/storage';
import {
  breakStorageIO,
  captureConsole,
  readParsed,
  resetStorage,
  seedEnvelope,
  seedRaw,
} from '../helpers/storage';

/**
 * The persistence engine. Every branch of loadPersisted / savePersisted is
 * covered here with a synthetic store, so the behaviour is verified without
 * depending on any one context's schema.
 *
 * The rule under test: nothing is ever silently swallowed. Every failure returns
 * a typed `failure`, warns, keeps a `.corrupt` backup, and registers health.
 */

type Shape = { count: number; label: string };

const V2: StoreConfig<Shape> = {
  key: 'test.store',
  version: 2,
  label: 'test store',
  defaults: { count: 0, label: 'default' },
  legacyKey: 'test.store.legacy',
  migrations: {
    1: (data) => {
      const d = (data ?? {}) as Record<string, unknown>;
      return { count: typeof d.count === 'number' ? d.count : 0, label: 'migrated' };
    },
  },
  validate: (raw) => {
    if (typeof raw !== 'object' || raw === null) return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.count !== 'number') return null;
    const label = typeof r.label === 'string' ? r.label : 'repaired';
    return { data: { count: r.count, label }, clean: typeof r.label === 'string' };
  },
};

let con: ReturnType<typeof captureConsole>;
beforeEach(async () => {
  await resetStorage();
  con = captureConsole();
});
afterEach(() => con.restore());

describe('fresh / happy paths', () => {
  it('returns defaults when nothing is stored', async () => {
    const out = await loadPersisted(V2);
    expect(out.value).toEqual(V2.defaults);
    expect(out.repaired).toBe(false);
    expect(out.failure).toBeUndefined();
  });

  it('reads back a current-version envelope untouched', async () => {
    await seedEnvelope(V2.key, 2, { count: 7, label: 'hi' });
    const out = await loadPersisted(V2);
    expect(out.value).toEqual({ count: 7, label: 'hi' });
    expect(out.repaired).toBe(false);
  });

  it('round-trips through savePersisted', async () => {
    await savePersisted(V2, { count: 3, label: 'saved' });
    const stored = (await readParsed(V2.key)) as { v: number; data: Shape };
    expect(stored).toEqual({ v: 2, data: { count: 3, label: 'saved' } });
    const out = await loadPersisted(V2);
    expect(out.value).toEqual({ count: 3, label: 'saved' });
  });
});

describe('migrations', () => {
  it('runs a v1 → v2 migration and re-saves in the new envelope', async () => {
    await seedEnvelope(V2.key, 1, { count: 5 });
    const out = await loadPersisted(V2);
    expect(out.value).toEqual({ count: 5, label: 'migrated' });

    const stored = (await readParsed(V2.key)) as { v: number };
    expect(stored.v).toBe(2);
  });

  it('treats an un-enveloped value under our key as v1', async () => {
    await seedRaw(V2.key, JSON.stringify({ count: 9 }));
    const out = await loadPersisted(V2);
    expect(out.value.count).toBe(9);
    expect(out.value.label).toBe('migrated');
  });

  it('imports once from the legacy key as v1', async () => {
    await seedRaw(V2.legacyKey!, JSON.stringify({ count: 4 }));
    const out = await loadPersisted(V2);
    expect(out.value).toEqual({ count: 4, label: 'migrated' });
    // re-saved under the real key as an envelope
    const stored = (await readParsed(V2.key)) as { v: number };
    expect(stored.v).toBe(2);
  });

  it('when a migration step is missing, reads the data as-is and marks it repaired', async () => {
    const V3: StoreConfig<Shape> = { ...V2, version: 3 }; // only migrations[1] defined
    await seedEnvelope(V2.key, 1, { count: 2 });
    const out = await loadPersisted(V3);
    expect(out.repaired).toBe(true);
    expect(out.value.count).toBe(2);
  });

  it('a throwing migration is caught, not propagated', async () => {
    const boom: StoreConfig<Shape> = {
      ...V2,
      migrations: {
        1: () => {
          throw new Error('bad migration');
        },
      },
    };
    await seedEnvelope(V2.key, 1, { count: 1 });
    const out = await loadPersisted(boom);
    // migration failed → data passed to validate as-is; validate rescues {count:1}
    expect(out.repaired).toBe(true);
    expect(out.value.count).toBe(1);
  });

  it('reads what it can from data saved by a NEWER version', async () => {
    await seedEnvelope(V2.key, 5, { count: 11, label: 'from the future' });
    const out = await loadPersisted(V2);
    expect(out.value).toEqual({ count: 11, label: 'from the future' });
    expect(con.warn).toHaveBeenCalledWith(expect.stringMatching(/newer/i));
  });
});

describe('malformed / rejected data', () => {
  it('invalid JSON → defaults, parse failure, and a .corrupt backup', async () => {
    await seedRaw(V2.key, '{ not json ');
    const out = await loadPersisted(V2);

    expect(out.value).toEqual(V2.defaults);
    expect(out.failure).toMatchObject({ op: 'load', reason: 'parse' });
    expect(await AsyncStorage.getItem(`${V2.key}.corrupt`)).toBe('{ not json ');
    expect(con.warn).toHaveBeenCalled();
  });

  it('validator rejects (returns null) → defaults + validate failure + backup', async () => {
    await seedEnvelope(V2.key, 2, { count: 'not a number' });
    const out = await loadPersisted(V2);

    expect(out.value).toEqual(V2.defaults);
    expect(out.failure).toMatchObject({ op: 'load', reason: 'validate' });
    expect(await AsyncStorage.getItem(`${V2.key}.corrupt`)).not.toBeNull();
  });

  it('a throwing validator is treated as a rejection, not a crash', async () => {
    const throwing: StoreConfig<Shape> = {
      ...V2,
      validate: () => {
        throw new Error('validator exploded');
      },
    };
    await seedEnvelope(V2.key, 2, { count: 1, label: 'x' });
    const out = await loadPersisted(throwing);
    expect(out.value).toEqual(V2.defaults);
    expect(out.failure?.reason).toBe('validate');
  });

  it('validator repairs (clean:false) → value kept, repaired flag set', async () => {
    await seedEnvelope(V2.key, 2, { count: 6 }); // label missing → repaired
    const out = await loadPersisted(V2);
    expect(out.value).toEqual({ count: 6, label: 'repaired' });
    expect(out.repaired).toBe(true);
    expect(out.failure).toBeUndefined();
  });
});

describe('IO failures', () => {
  it('a read error → defaults + io failure (never throws)', async () => {
    breakStorageIO('getItem');
    const out = await loadPersisted(V2);
    expect(out.value).toEqual(V2.defaults);
    expect(out.failure).toMatchObject({ op: 'load', reason: 'io' });
  });

  it('a write error → { ok: false } with an io failure', async () => {
    breakStorageIO('setItem');
    const res = await savePersisted(V2, { count: 1, label: 'x' });
    expect(res.ok).toBe(false);
    expect(res.failure).toMatchObject({ op: 'save', reason: 'io' });
  });
});

describe('health registry', () => {
  it('records a load failure so the recovery notice can show it', async () => {
    await seedRaw(V2.key, 'nope');
    await loadPersisted(V2);
    const entry = storageHealthSnapshot().find((h) => h.key === V2.key);
    expect(entry?.failure?.op).toBe('load');
    expect(entry?.label).toBe('test store');
  });

  it('a later clean load clears the failure', async () => {
    await seedRaw(V2.key, 'nope');
    await loadPersisted(V2);
    await resetStorage();
    await seedEnvelope(V2.key, 2, { count: 1, label: 'ok' });
    await loadPersisted(V2);
    const entry = storageHealthSnapshot().find((h) => h.key === V2.key);
    expect(entry?.failure).toBeUndefined();
  });
});

describe('clearPersisted', () => {
  it('removes the key, its .corrupt backup and the legacy key', async () => {
    await seedEnvelope(V2.key, 2, { count: 1, label: 'x' });
    await seedRaw(`${V2.key}.corrupt`, 'old junk');
    await seedRaw(V2.legacyKey!, 'legacy junk');

    await clearPersisted(V2);

    expect(await AsyncStorage.getItem(V2.key)).toBeNull();
    expect(await AsyncStorage.getItem(`${V2.key}.corrupt`)).toBeNull();
    expect(await AsyncStorage.getItem(V2.legacyKey!)).toBeNull();
  });
});
