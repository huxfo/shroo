/**
 * Loading the product list: `loading`, `ready` and `failed` are separate
 * states, a failure is recorded (not an endless "loading"), and a retry
 * really downloads the list again — server first, then the bundled list.
 */

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
  delete process.env.EXPO_PUBLIC_API_URL;
  jest.dontMock('../../constants/catalog/live/catalogData');
});

const SAMPLE = [
  {
    id: 'www.oipolloi.com:111',
    brand: 'Oi Polloi',
    name: 'Satin Slip Dress',
    url: 'https://www.oipolloi.com/products/satin-slip-dress',
    image: 'https://cdn.example/dress.jpg',
    type: 'Dresses',
  },
];

/** The live catalogue, fresh, over a stubbed product-list loader that fails until told otherwise. */
function catalogWithLoader() {
  const loader = { attempts: 0, failing: true, loaded: undefined as unknown[] | undefined };
  jest.doMock('../../constants/catalog/live/catalogData', () => ({
    getRawCaptureSync: () => loader.loaded,
    isRawCaptureLoaded: () => loader.loaded !== undefined,
    loadRawCapture: async () => {
      loader.attempts++;
      if (loader.failing) throw new Error('catalogue fetch failed: 503');
      loader.loaded = SAMPLE;
      return SAMPLE;
    },
    // Like native: no starter step, so startup loads the whole list.
    loadStarterCapture: async () => false,
    loadShopCapture: async () => {},
    onPartialCapture: () => () => {},
    rawCaptureVersion: () => -1,
  }));
  // Exchange rates and shop currencies are fetched during hydrate too — answer them blandly.
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ rates: { GBP: 1 } }) })) as unknown as typeof fetch;
  let catalog!: typeof import('@/constants/catalog');
  let index!: typeof import('@/constants/catalog/live/index');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    catalog = require('../../constants/catalog');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    index = require('../../constants/catalog/live/index');
  });
  return { catalog, index, loader };
}

it('starts as loading, records a failed download as failed — and never throws', async () => {
  const { catalog, loader } = catalogWithLoader();
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(catalog.catalogLoadStatus()).toBe('loading');
  const seen: string[] = [];
  catalog.subscribeCatalogLoadStatus(() => seen.push(catalog.catalogLoadStatus()));

  await expect(catalog.hydrateCatalog()).resolves.toBeUndefined();

  expect(loader.attempts).toBe(1);
  expect(catalog.catalogLoadStatus()).toBe('failed');
  expect(catalog.isCatalogIndexReady()).toBe(false);
  expect(seen).toContain('failed');
  error.mockRestore();
});

it('retry downloads the list again, goes back to loading, and ends ready with products', async () => {
  const { catalog, index, loader } = catalogWithLoader();
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  await catalog.hydrateCatalog();
  expect(catalog.catalogLoadStatus()).toBe('failed');

  const seen: string[] = [];
  catalog.subscribeCatalogLoadStatus(() => seen.push(catalog.catalogLoadStatus()));
  loader.failing = false;
  await catalog.retryCatalog();

  expect(loader.attempts).toBe(2);
  expect(seen[0]).toBe('loading');
  expect(catalog.catalogLoadStatus()).toBe('ready');
  expect(index.indexEntries().map((e) => e.title)).toEqual(['Satin Slip Dress']);
  error.mockRestore();
});

it('a retry that fails again stays failed (and can be retried again)', async () => {
  const { catalog, loader } = catalogWithLoader();
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  await catalog.hydrateCatalog();
  await catalog.retryCatalog();
  expect(loader.attempts).toBe(2);
  expect(catalog.catalogLoadStatus()).toBe('failed');
  error.mockRestore();
});

it('taps on "try again" while one download is running share it', async () => {
  const { catalog, loader } = catalogWithLoader();
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  loader.failing = false;
  await Promise.all([catalog.retryCatalog(), catalog.retryCatalog(), catalog.retryCatalog()]);
  expect(loader.attempts).toBe(1);
  error.mockRestore();
});

describe('the website loader (catalogData.web) after a failure', () => {
  type Reply = { ok: boolean; status: number; json: () => Promise<unknown> };
  const reply = (status: number, body: unknown): Reply => ({ ok: status < 400, status, json: async () => body });

  function webLoader(answer: (url: string) => Reply) {
    const urls: string[] = [];
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return answer(String(input)) as unknown as Response;
    }) as unknown as typeof fetch;
    let mod!: typeof import('@/constants/catalog/live/catalogData.web');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('../../constants/catalog/live/catalogData.web');
    });
    return { mod, urls };
  }

  it('really fetches again on retry, and succeeds once the list is reachable', async () => {
    let up = false;
    const { mod, urls } = webLoader(() => (up ? reply(200, SAMPLE) : reply(503, {})));
    await expect(mod.loadRawCapture()).rejects.toThrow();
    expect(mod.isRawCaptureLoaded()).toBe(false);
    up = true;
    await expect(mod.loadRawCapture()).resolves.toEqual(SAMPLE);
    // The starter file and the per-shop index first, then the single-file list.
    expect(urls).toEqual(['/catalog/starter.json', '/catalog/index.json', '/curated-products.json', '/catalog/starter.json', '/catalog/index.json', '/curated-products.json']);
  });

  it('with the server down, a retry still tries the server first, then falls back to the bundled list', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.shroo.example';
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    let bundledUp = false;
    const { mod, urls } = webLoader((url) => (url.includes('/catalog/capture') ? reply(503, {}) : bundledUp ? reply(200, SAMPLE) : reply(503, {})));
    await expect(mod.loadRawCapture()).rejects.toThrow();
    bundledUp = true;
    await expect(mod.loadRawCapture()).resolves.toEqual(SAMPLE);
    expect(urls).toEqual([
      'https://api.shroo.example/catalog/capture',
      '/catalog/starter.json',
      '/catalog/index.json',
      '/curated-products.json',
      'https://api.shroo.example/catalog/capture',
      '/catalog/starter.json',
      '/catalog/index.json',
      '/curated-products.json',
    ]);
    warn.mockRestore();
  });
});

describe('the website loader (catalogData.web) head starts', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as unknown as Response;
  const row = (domain: string, n: number, images = 1) => ({ id: `${domain}:${n}`, brand: 'X', name: `piece ${n}`, url: `https://${domain}/products/p${n}`, images: Array.from({ length: images }, (_, i) => `https://cdn/${n}-${i}.jpg`) });

  function loader() {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/catalog/index.json') return ok({ shops: [{ id: 'a', file: 'a.json' }, { id: 'b', file: 'b.json' }] });
      if (url === '/catalog/starter.json') return ok([row('a.com', 1), row('b.com', 2)]);
      if (url === '/catalog/a.json') return ok([row('a.com', 1, 3), row('a.com', 3, 3)]);
      if (url === '/catalog/b.json') {
        await gate;
        return ok([row('b.com', 2, 3)]);
      }
      return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
    }) as unknown as typeof fetch;
    let mod!: typeof import('@/constants/catalog/live/catalogData.web');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('../../constants/catalog/live/catalogData.web');
    });
    return { mod, release };
  }

  it('shows the starter pieces before the full list, and a linked shop’s full rows replace them', async () => {
    const { mod, release } = loader();
    const full = mod.loadRawCapture();
    await mod.loadShopCapture('a');
    const early = mod.getRawCaptureSync() as { id: string; images: string[] }[];
    expect(mod.isRawCaptureLoaded()).toBe(false);
    expect(early.map((r) => r.id).sort()).toEqual(['a.com:1', 'a.com:3', 'b.com:2']);
    expect(early.find((r) => r.id === 'a.com:1')?.images).toHaveLength(3);
    release();
    await full;
    expect(mod.isRawCaptureLoaded()).toBe(true);
    expect((mod.getRawCaptureSync() as unknown[]).length).toBe(3);
  });
});

describe('the website loader (catalogData.web) first screen and background load', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as unknown as Response;
  const SHOPS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  function loader() {
    const urls: string[] = [];
    const held: (() => void)[] = [];
    let open = 0;
    let mostOpen = 0;
    const priorities: (string | undefined)[] = [];
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit & { priority?: string }) => {
      const url = String(input);
      urls.push(url);
      if (url === '/catalog/index.json') return ok({ shops: SHOPS.map((id) => ({ id, file: `${id}.json` })) });
      if (url === '/catalog/starter.json') return ok([{ id: 'a.com:1', name: 'starter piece' }]);
      priorities.push(init?.priority);
      open++;
      mostOpen = Math.max(mostOpen, open);
      await new Promise<void>((r) => held.push(r));
      open--;
      const id = url.slice('/catalog/'.length, -'.json'.length);
      return ok([{ id: `${id}.com:9`, name: `piece from ${id}` }]);
    }) as unknown as typeof fetch;
    let mod!: typeof import('@/constants/catalog/live/catalogData.web');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('../../constants/catalog/live/catalogData.web');
    });
    const flush = () => new Promise((r) => setTimeout(r, 0));
    const releaseAll = async () => {
      while (held.length || !mod.isRawCaptureLoaded()) {
        while (held.length) held.shift()!();
        await flush();
      }
    };
    return { mod, urls, priorities, held, releaseAll, flush, mostOpen: () => mostOpen };
  }

  it('the first screen downloads only the starter file', async () => {
    const { mod, urls } = loader();
    await expect(mod.loadStarterCapture()).resolves.toBe(true);
    expect(urls).toEqual(['/catalog/starter.json']);
    expect(mod.isRawCaptureLoaded()).toBe(false);
    expect((mod.getRawCaptureSync() as { id: string }[]).map((r) => r.id)).toEqual(['a.com:1']);
  });

  it('a background load fetches a few shop files at a time, at low priority', async () => {
    const { mod, priorities, releaseAll, flush, mostOpen } = loader();
    await mod.loadStarterCapture();
    const full = mod.loadRawCapture({ background: true });
    for (let i = 0; i < 5; i++) await flush();
    expect(mostOpen()).toBeLessThanOrEqual(4);
    await releaseAll();
    await full;
    expect(mostOpen()).toBeLessThanOrEqual(4);
    expect(priorities.every((p) => p === 'low')).toBe(true);
    expect((mod.getRawCaptureSync() as unknown[]).length).toBe(SHOPS.length);
  });

  it('asking for the whole list hurries a background load instead of starting another', async () => {
    const { mod, urls, held, releaseAll, flush } = loader();
    await mod.loadStarterCapture();
    const background = mod.loadRawCapture({ background: true });
    for (let i = 0; i < 5; i++) await flush();
    expect(held.length).toBe(4);
    const now = mod.loadRawCapture();
    for (let i = 0; i < 5; i++) await flush();
    // Every remaining shop file is on its way at once.
    expect(held.length).toBe(SHOPS.length);
    await releaseAll();
    await expect(now).resolves.toBe(await background);
    expect(urls.filter((u) => u === '/catalog/a.json')).toHaveLength(1);
  });
});

describe('startup on the website', () => {
  it('waits only for the starter list, then loads the rest in the background after the page has loaded', async () => {
    jest.useFakeTimers();
    const calls: string[] = [];
    let loaded = false;
    jest.doMock('../../constants/catalog/live/catalogData', () => ({
      getRawCaptureSync: () => (loaded ? SAMPLE : []),
      isRawCaptureLoaded: () => loaded,
      loadRawCapture: async (opts?: { background?: boolean }) => {
        calls.push(opts?.background ? 'full (background)' : 'full');
        loaded = true;
        return SAMPLE;
      },
      loadStarterCapture: async () => {
        calls.push('starter');
        return true;
      },
      loadShopCapture: async () => {},
      onPartialCapture: () => () => {},
      rawCaptureVersion: () => 0,
    }));
    let index!: typeof import('@/constants/catalog/live/index');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      index = require('../../constants/catalog/live/index');
    });
    const w = global as unknown as { window?: unknown; document?: unknown };
    const hadWindow = 'window' in w;
    if (!hadWindow) w.window = { addEventListener: () => {} };
    try {
      await index.ensureIndexStarted();
      expect(calls).toEqual(['starter']);
      expect(index.indexLoadStatus()).toBe('loading');
      jest.advanceTimersByTime(index.BACKGROUND_LOAD_DELAY_MS + 2500);
      await Promise.resolve();
      await Promise.resolve();
      expect(calls).toEqual(['starter', 'full (background)']);
    } finally {
      if (!hadWindow) delete w.window;
      jest.useRealTimers();
    }
  });
});

it('a price check asked for before the list has downloaded waits for it, instead of failing', async () => {
  const { catalog, loader } = catalogWithLoader();
  loader.failing = false;
  // Not hydrated yet: the shopping list asks straight away on a direct visit.
  global.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => ({ id: 111, title: 'Satin Slip Dress', handle: 'satin-slip-dress', price: 5500, available: true, options: [], variants: [{ id: 9, price: 5500, available: true }], images: [], type: 'Dresses' }),
  })) as unknown as typeof fetch;
  const result = await catalog.revalidateProduct('cur:www.oipolloi.com:111');
  expect(loader.attempts).toBe(1);
  expect(result.ok).toBe(true);
});
