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
    // Per-shop files first (the index answers but lists none here), then the single-file list.
    expect(urls).toEqual(['/catalog/index.json', '/curated-products.json', '/catalog/index.json', '/curated-products.json']);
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
      '/catalog/index.json',
      '/curated-products.json',
      'https://api.shroo.example/catalog/capture',
      '/catalog/index.json',
      '/curated-products.json',
    ]);
    warn.mockRestore();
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
