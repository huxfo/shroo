import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ReactNode } from 'react';

import { SearchHistoryProvider, useSearchHistory } from '@/contexts/SearchHistoryContext';
import { captureConsole, readParsed, resetStorage, seedEnvelope } from '../helpers/storage';

/** Persisted search history — capped, deduplicated, unioned on merge. */

const KEY = 'shroo.searchHistory';
const wrapper = ({ children }: { children: ReactNode }) => <SearchHistoryProvider>{children}</SearchHistoryProvider>;

async function mount() {
  const view = renderHook(() => useSearchHistory(), { wrapper });
  await waitFor(() => expect(view.result.current.loaded).toBe(true));
  return view;
}

let con: ReturnType<typeof captureConsole>;
beforeEach(async () => {
  await resetStorage();
  con = captureConsole();
});
afterEach(() => con.restore());

describe('record', () => {
  it('adds a search, most recent first', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('barrel leg jeans', []));
    await act(async () => result.current.record('sheer top', ['black']));
    expect(result.current.entries.map((e) => e.query)).toEqual(['sheer top', 'barrel leg jeans']);
  });

  it('re-searching the same query bumps it to the front instead of duplicating', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('baby tee', []));
    await act(async () => result.current.record('ballet flats', []));
    await act(async () => result.current.record('baby tee', []));
    expect(result.current.entries.map((e) => e.query)).toEqual(['baby tee', 'ballet flats']);
  });

  it('is case/whitespace-insensitive for de-duplication', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('Baby Tee', []));
    await act(async () => result.current.record('  baby tee  ', []));
    expect(result.current.entries).toHaveLength(1);
  });

  it('ignores a blank query', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('   ', []));
    expect(result.current.entries).toHaveLength(0);
  });

  it('caps at the newest 25 entries', async () => {
    const { result } = await mount();
    for (let i = 0; i < 30; i++) {
      await act(async () => result.current.record(`query ${i}`, []));
    }
    expect(result.current.entries).toHaveLength(25);
    expect(result.current.entries[0].query).toBe('query 29'); // most recent kept
    expect(result.current.entries.some((e) => e.query === 'query 0')).toBe(false); // oldest dropped
  });
});

describe('clear', () => {
  it('empties the history', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('a', []));
    await act(async () => result.current.clear());
    expect(result.current.entries).toHaveLength(0);
  });
});

describe('persistence', () => {
  it('writes an envelope after recording', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('barrel leg jeans', []));
    await waitFor(async () => {
      const stored = (await readParsed(KEY)) as { v: number; data: { entries: Record<string, unknown> } };
      expect(stored.v).toBe(1);
      expect(Object.keys(stored.data.entries)).toHaveLength(1);
    });
  });

  it('drops malformed entries on load but keeps good ones', async () => {
    await seedEnvelope(KEY, 1, {
      entries: {
        ok: { query: 'sheer top', descriptors: ['black'], rev: 0, updatedAt: 1, deviceId: 'x' },
        bad: { descriptors: [] }, // no query, no updatedAt
      },
    });
    const { result } = await mount();
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0].query).toBe('sheer top');
  });
});

describe('applyRemoteMerge (first-login merge / account sync)', () => {
  it('a null remote is a no-op', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('a', []));
    const before = result.current.entries;
    await act(async () => result.current.applyRemoteMerge(null));
    expect(result.current.entries).toEqual(before);
  });

  it('unions remote entries in, capped to the newest 25', async () => {
    const { result } = await mount();
    await act(async () => result.current.record('local search', []));
    await act(async () =>
      result.current.applyRemoteMerge({
        'remote search|': { query: 'remote search', descriptors: [], rev: 0, updatedAt: Date.now(), deviceId: 'other' },
      }),
    );
    expect(result.current.entries.map((e) => e.query).sort()).toEqual(['local search', 'remote search'].sort());
  });
});
