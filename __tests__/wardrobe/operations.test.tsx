import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ReactNode } from 'react';

import { formatTotal, WardrobeProvider, useWardrobe, type WardrobeItem } from '@/contexts/WardrobeContext';
import { makeProduct, makeWardrobeItem } from '../helpers/factories';
import { captureConsole, readParsed, resetStorage, seedEnvelope } from '../helpers/storage';

const KEY = 'shroo.wardrobe';
const wrapper = ({ children }: { children: ReactNode }) => <WardrobeProvider>{children}</WardrobeProvider>;

async function mountWardrobe() {
  const view = renderHook(() => useWardrobe(), { wrapper });
  await waitFor(() => expect(view.result.current.loaded).toBe(true));
  return view;
}

let con: ReturnType<typeof captureConsole>;
beforeEach(async () => {
  await resetStorage();
  con = captureConsole();
});
afterEach(() => con.restore());

describe('add / remove (toggle)', () => {
  it('adds an item to Unsorted and never makes up a wardrobe for it', async () => {
    const { result } = await mountWardrobe();
    const jeans = makeProduct({ id: 'cur:1', title: 'barrel leg jeans', description: 'rigid denim' });

    await act(async () => result.current.toggle(jeans));

    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].wardrobes).toEqual([]);
    expect(result.current.itemsIn('Unsorted')).toHaveLength(1);
    expect(result.current.allCategories).toEqual(['Unsorted']);
    expect(result.current.isSaved('cur:1')).toBe(true);
    expect(result.current.savedIds.has('cur:1')).toBe(true);
  });

  it('toggling the same item again removes it', async () => {
    const { result } = await mountWardrobe();
    const p = makeProduct({ id: 'cur:1' });

    await act(async () => result.current.toggle(p));
    await act(async () => result.current.toggle(p));

    expect(result.current.items).toHaveLength(0);
    expect(result.current.isSaved('cur:1')).toBe(false);
  });

  it('respects an explicit section and adds it to the list', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'Holiday'));

    expect(result.current.items[0].wardrobes).toEqual(['Holiday']);
    expect(result.current.categoryExists('holiday')).toBe(true); // case-insensitive
  });

  it('remove() is undoable within the window', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1', title: 'a top' })));

    await act(async () => result.current.remove('cur:1'));
    expect(result.current.items).toHaveLength(0);
    expect(result.current.pendingUndo?.label).toMatch(/removed/i);

    await act(async () => result.current.undoLast());
    expect(result.current.items).toHaveLength(1);
    expect(result.current.pendingUndo).toBeNull();
  });

  it('remove() on an unknown id is a no-op', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.remove('nope'));
    expect(result.current.pendingUndo).toBeNull();
  });
});

describe('several wardrobes', () => {
  it('addTo puts one piece in as many wardrobes as you like, counted once in totals', async () => {
    const { result } = await mountWardrobe();
    const coat = makeProduct({ id: 'cur:1', priceMinor: 10000, currency: 'GBP', price: '£100.00' });
    await act(async () => result.current.addTo(coat, 'This winter'));
    await act(async () => result.current.addTo(coat, 'Work'));
    await act(async () => result.current.addTo(coat, 'work')); // same wardrobe, any casing

    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].wardrobes).toEqual(['This winter', 'Work']);
    expect(result.current.itemsIn('This winter')).toHaveLength(1);
    expect(result.current.itemsIn('Work')).toHaveLength(1);
    expect(result.current.isIn('cur:1', 'WORK')).toBe(true);
    expect(result.current.total.parts).toEqual([{ currency: 'GBP', minor: 10000 }]);
  });

  it('addTo keeps a newly picked size on an already-saved piece', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.addTo(makeProduct({ id: 'cur:1' }), 'A'));
    await act(async () => result.current.addTo(makeProduct({ id: 'cur:1', size: 'M' }), 'B'));
    expect(result.current.items[0].size).toBe('M');
  });

  it('takeOut leaves the piece in its other wardrobes', async () => {
    const { result } = await mountWardrobe();
    const p = makeProduct({ id: 'cur:1' });
    await act(async () => result.current.addTo(p, 'A'));
    await act(async () => result.current.addTo(p, 'B'));
    await act(async () => result.current.takeOut('cur:1', 'a', { dropIfLast: true }));

    expect(result.current.items[0].wardrobes).toEqual(['B']);
    await act(async () => result.current.undoLast());
    expect(result.current.items[0].wardrobes).toEqual(['B', 'A']);
  });

  it('takeOut from its last wardrobe unsaves it (with dropIfLast) or leaves it in Unsorted', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.addTo(makeProduct({ id: 'cur:1' }), 'A'));
    await act(async () => result.current.takeOut('cur:1', 'A'));
    expect(result.current.itemsIn('Unsorted')).toHaveLength(1);

    await act(async () => result.current.addTo(makeProduct({ id: 'cur:1' }), 'A'));
    await act(async () => result.current.takeOut('cur:1', 'A', { dropIfLast: true }));
    expect(result.current.items).toHaveLength(0);
    await act(async () => result.current.undoLast());
    expect(result.current.items[0].wardrobes).toEqual(['A']);
  });
});

describe('categories', () => {
  it('addCategory ignores blanks, Unsorted and duplicates', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.addCategory('Trip'));
    await act(async () => result.current.addCategory('  trip '));
    await act(async () => result.current.addCategory('Unsorted'));
    await act(async () => result.current.addCategory(''));
    expect(result.current.allCategories.filter((c) => c.toLowerCase() === 'trip')).toHaveLength(1);
  });

  it('renameCategory re-cases in place', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'trip'));
    await act(async () => result.current.renameCategory('trip', 'Trip'));
    expect(result.current.items[0].wardrobes).toEqual(['Trip']);
    expect(result.current.categoryExists('Trip')).toBe(true);
  });

  it('renameCategory onto an existing section merges', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'A'));
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:2' }), 'B'));
    await act(async () => result.current.renameCategory('A', 'B'));

    expect(result.current.itemsIn('B')).toHaveLength(2);
    expect(result.current.categoryExists('A')).toBe(false);
  });

  it('removeCategory sends items to Unsorted and is undoable', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'Doomed'));
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:2' }), 'Doomed'));

    await act(async () => result.current.removeCategory('Doomed'));
    expect(result.current.categoryExists('Doomed')).toBe(false);
    expect(result.current.itemsIn('Unsorted')).toHaveLength(2);
    expect(result.current.pendingUndo?.label).toMatch(/deleted/i);

    await act(async () => result.current.undoLast());
    expect(result.current.itemsIn('Doomed')).toHaveLength(2);
  });

  it('removeCategory withPieces (a bought wardrobe) unsaves pieces only in it, keeps shared ones, and undoes', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.addTo(makeProduct({ id: 'cur:1' }), 'Bought'));
    await act(async () => result.current.addTo(makeProduct({ id: 'cur:2' }), 'Bought'));
    await act(async () => result.current.addTo(makeProduct({ id: 'cur:2' }), 'Work'));

    await act(async () => result.current.removeCategory('Bought', { withPieces: true }));
    expect(result.current.items.map((i) => i.id)).toEqual(['cur:2']);
    expect(result.current.items[0].wardrobes).toEqual(['Work']);
    expect(result.current.categoryExists('Bought')).toBe(false);

    await act(async () => result.current.undoLast());
    expect(result.current.itemsIn('Bought').map((i) => i.id).sort()).toEqual(['cur:1', 'cur:2']);
  });

  it('cannot rename or delete Unsorted', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'Unsorted'));
    await act(async () => result.current.renameCategory('Unsorted', 'Nope'));
    await act(async () => result.current.removeCategory('Unsorted'));
    expect(result.current.items[0].wardrobes).toEqual([]);
    expect(result.current.categoryExists('Nope')).toBe(false);
  });
});

describe('totals', () => {
  // `priceMinor` is integer minor units (cents) — $30.00 is 3000, not 30.
  const priced = (id: string, dollars: number) =>
    makeProduct({ id, priceMinor: Math.round(dollars * 100), currency: 'USD', price: `$${dollars.toFixed(2)}` });

  it('sums confirmed prices, in minor units, overall and per section', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(priced('cur:1', 30), 'A'));
    await act(async () => result.current.toggle(priced('cur:2', 45), 'A'));
    await act(async () => result.current.toggle(priced('cur:3', 12), 'B'));

    expect(result.current.total).toEqual({ parts: [{ currency: 'USD', minor: 8700 }], unpriced: 0 });
    expect(result.current.categoryTotal('A')).toEqual({ parts: [{ currency: 'USD', minor: 7500 }], unpriced: 0 });
    expect(result.current.categoryTotal('B')).toEqual({ parts: [{ currency: 'USD', minor: 1200 }], unpriced: 0 });
    expect(result.current.categoryTotal('missing')).toEqual({ parts: [], unpriced: 0 });
  });

  it('never rounds an item before summing it — fractional cents would otherwise go missing', async () => {
    const { result } = await mountWardrobe();
    // Three items that would each round to a whole dollar if rounded before
    // summing (19 + 20 + 25 = 64), but add up to something else as exact cents.
    await act(async () => result.current.toggle(priced('cur:1', 19.33), 'A'));
    await act(async () => result.current.toggle(priced('cur:2', 19.99), 'A'));
    await act(async () => result.current.toggle(priced('cur:3', 24.5), 'A'));

    expect(result.current.total).toEqual({ parts: [{ currency: 'USD', minor: 6382 }], unpriced: 0 });
    expect(formatTotal(result.current.total)).toBe('$63.82');
  });

  it('counts items with no confirmed price instead of treating them as free', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(priced('cur:1', 30), 'A'));
    await act(async () =>
      result.current.toggle(makeProduct({ id: 'cur:2', price: undefined, priceMinor: undefined, currency: undefined }), 'A'),
    );

    expect(result.current.total).toEqual({ parts: [{ currency: 'USD', minor: 3000 }], unpriced: 1 });
  });

  it('keeps currencies apart rather than adding them together', async () => {
    // Motel Rocks and Oh Polly price in GBP; the others in USD.
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(priced('cur:1', 30), 'A'));
    await act(async () =>
      result.current.toggle(makeProduct({ id: 'cur:2', priceMinor: 2000, currency: 'GBP', price: '£20.00' }), 'A'),
    );

    expect(result.current.total).toEqual({
      parts: [
        { currency: 'USD', minor: 3000 },
        { currency: 'GBP', minor: 2000 },
      ],
      unpriced: 0,
    });
    expect(formatTotal(result.current.total)).toBe('$30.00 + £20.00');
  });
});

describe('persistence', () => {
  it('writes an envelope after a change', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'Keep'));

    await waitFor(async () => {
      const stored = (await readParsed(KEY)) as { v: number; data: { items: unknown[] } };
      expect(stored.v).toBe(1);
      expect(stored.data.items).toHaveLength(1);
    });
  });

  it('loads a previously-saved wardrobe', async () => {
    await seedEnvelope(KEY, 1, {
      items: [
        {
          id: 'cur:saved',
          title: 'a saved dress',
          image: 'file:///x.jpg',
          category: 'Trip',
          savedAt: 1_700_000_000_000,
          brand: 'Zara',
          price: '$40',
          priceValue: 40,
          productUrl: 'https://example.test/x',
          storeId: 'zara',
          icon: 'shirt-outline',
          sizesInStock: ['M'],
        },
      ],
      userCategories: ['Trip'],
    });

    const { result } = await mountWardrobe();
    expect(result.current.items).toHaveLength(1);
    expect(result.current.itemsIn('Trip')).toHaveLength(1);
  });

  it('drops unrenderable saved items but keeps the good ones', async () => {
    await seedEnvelope(KEY, 1, {
      items: [
        { id: 'cur:ok', title: 'fine', image: 'file:///ok.jpg' },
        { title: 'no id', image: 'file:///x.jpg' },
        { id: 'cur:noimg', title: 'no image' },
        'not even an object',
      ],
      userCategories: [],
    });

    const { result } = await mountWardrobe();
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].id).toBe('cur:ok');
  });

  it('folds a legacy `categories` key and item categories together', async () => {
    await seedEnvelope(KEY, 1, {
      items: [{ id: 'cur:1', title: 't', image: 'file:///i.jpg', category: 'winter  clothes' }],
      categories: ['Winter Clothes'], // legacy key name + different casing
    });

    const { result } = await mountWardrobe();
    expect(result.current.items[0].wardrobes).toEqual(['Winter Clothes']);
    expect(result.current.allCategories.filter((c) => /winter clothes/i.test(c))).toHaveLength(1);
  });
});

describe('applyRemoteMerge (first-login merge / account sync)', () => {
  it('a null remote (nothing synced yet) is a no-op', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'A'));
    const before = result.current.items;

    await act(async () => result.current.applyRemoteMerge(null));
    expect(result.current.items).toBe(before);
  });

  it('unions items that only exist on one side', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:local' }), 'A'));

    const remoteOnly: WardrobeItem = makeWardrobeItem({ id: 'cur:remote', wardrobes: ['B'] });
    await act(async () =>
      result.current.applyRemoteMerge({ items: [remoteOnly], userCategories: ['B'], tombstones: {} }),
    );

    const ids = result.current.items.map((i) => i.id).sort();
    expect(ids).toEqual(['cur:local', 'cur:remote']);
    expect(result.current.allCategories).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('the newer edit of the same item wins, by updatedAt', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1', title: 'local title' }), 'A'));
    const localBefore = result.current.items[0];

    const olderRemote: WardrobeItem = { ...localBefore, title: 'stale remote title', updatedAt: localBefore.updatedAt - 10_000, deviceId: 'other' };
    await act(async () =>
      result.current.applyRemoteMerge({ items: [olderRemote], userCategories: ['A'], tombstones: {} }),
    );
    expect(result.current.items[0].title).toBe('local title'); // local is newer, wins

    const newerRemote: WardrobeItem = { ...localBefore, title: 'fresh remote title', updatedAt: localBefore.updatedAt + 10_000, rev: localBefore.rev, deviceId: 'other' };
    await act(async () =>
      result.current.applyRemoteMerge({ items: [newerRemote], userCategories: ['A'], tombstones: {} }),
    );
    expect(result.current.items[0].title).toBe('fresh remote title'); // remote is newer, wins
  });

  it('a remote delete beats a stale local copy — the item disappears', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'A'));
    const local = result.current.items[0];

    const remoteTombstone: WardrobeItem = { ...local, updatedAt: local.updatedAt + 5000, deletedAt: local.updatedAt + 5000 };
    await act(async () =>
      result.current.applyRemoteMerge({ items: [], userCategories: [], tombstones: { 'cur:1': remoteTombstone } }),
    );
    expect(result.current.items).toHaveLength(0);
  });

  it('a local delete survives merging against a stale remote copy', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.toggle(makeProduct({ id: 'cur:1' }), 'A'));
    await act(async () => result.current.remove('cur:1'));
    expect(result.current.items).toHaveLength(0);

    // remote still has an older, un-deleted copy
    const staleRemote: WardrobeItem = makeWardrobeItem({ id: 'cur:1', wardrobes: ['A'], updatedAt: 1 });
    await act(async () =>
      result.current.applyRemoteMerge({ items: [staleRemote], userCategories: ['A'], tombstones: {} }),
    );
    expect(result.current.items).toHaveLength(0); // the (newer) local delete still wins
  });

  it('merges userCategories as a union, case-insensitively', async () => {
    const { result } = await mountWardrobe();
    await act(async () => result.current.addCategory('Festival'));
    await act(async () =>
      result.current.applyRemoteMerge({ items: [], userCategories: ['festival', 'Work'], tombstones: {} }),
    );
    expect(result.current.allCategories.filter((c) => /festival/i.test(c))).toHaveLength(1);
    expect(result.current.allCategories).toEqual(expect.arrayContaining(['Work']));
  });
});
