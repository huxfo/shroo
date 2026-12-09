/**
 * The website's product list: from the catalogue server when
 * `EXPO_PUBLIC_API_URL` is set, otherwise — or whenever the server can't
 * deliver — the bundled snapshot. The server is an upgrade, never a dependency.
 */

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
  delete process.env.EXPO_PUBLIC_API_URL;
});

type Reply = { ok: boolean; status: number; json: () => Promise<unknown> };
const reply = (status: number, body: unknown): Reply => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function loadWebCapture(apiUrl: string | undefined, answer: (url: string) => Reply) {
  if (apiUrl) process.env.EXPO_PUBLIC_API_URL = apiUrl;
  const urls: string[] = [];
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return answer(String(input)) as unknown as Response;
  }) as unknown as typeof fetch;
  let mod!: typeof import('@/constants/catalog/live/catalogData.web');
  jest.isolateModules(() => {
    // A fresh copy each time, so it re-reads EXPO_PUBLIC_API_URL.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('@/constants/catalog/live/catalogData.web');
  });
  return { load: () => mod.loadRawCapture(), urls };
}

const SERVER_LIST = [{ id: 'shop.example:1', name: 'Fresh from the server' }];
const BUNDLED_LIST = [{ id: 'shop.example:2', name: 'Bundled snapshot' }];

const SHOP_A = [{ id: 'a.example:1', name: 'From shop A' }];
const SHOP_B = [{ id: 'b.example:1', name: 'From shop B' }];

it('loads one small file per shop when no server is configured', async () => {
  const { load, urls } = loadWebCapture(undefined, (url) =>
    url === '/catalog/index.json'
      ? reply(200, { shops: [{ file: 'shop-a.json' }, { file: 'shop-b.json' }] })
      : url === '/catalog/shop-a.json'
        ? reply(200, SHOP_A)
        : url === '/catalog/shop-b.json'
          ? reply(200, SHOP_B)
          : reply(200, BUNDLED_LIST),
  );
  expect(await load()).toEqual([...SHOP_A, ...SHOP_B]);
  expect(urls).toEqual(['/catalog/starter.json', '/catalog/index.json', '/catalog/shop-a.json', '/catalog/shop-b.json']);
});

it('leaves out a shop whose file fails, rather than failing the page', async () => {
  const { load } = loadWebCapture(undefined, (url) =>
    url === '/catalog/index.json' ? reply(200, { shops: [{ file: 'shop-a.json' }, { file: 'shop-b.json' }] }) : url === '/catalog/shop-a.json' ? reply(200, SHOP_A) : reply(503, {}),
  );
  expect(await load()).toEqual(SHOP_A);
});

it('ignores a file name in the index that is not a plain shop file', async () => {
  const { load, urls } = loadWebCapture(undefined, (url) =>
    url === '/catalog/index.json' ? reply(200, { shops: [{ file: '../secrets.json' }, { file: 'shop-a.json' }] }) : url === '/catalog/shop-a.json' ? reply(200, SHOP_A) : reply(404, {}),
  );
  expect(await load()).toEqual(SHOP_A);
  expect(urls).not.toContain('/catalog/../secrets.json');
});

it('falls back to the single bundled list when the per-shop files are missing', async () => {
  const { load } = loadWebCapture(undefined, (url) => (url === '/curated-products.json' ? reply(200, BUNDLED_LIST) : reply(404, {})));
  expect(await load()).toEqual(BUNDLED_LIST);
});

it('uses the server\'s fresh list when one is configured', async () => {
  const { load, urls } = loadWebCapture('https://api.shroo.example/', (url) => (url.includes('/catalog/capture') ? reply(200, SERVER_LIST) : reply(200, BUNDLED_LIST)));
  expect(await load()).toEqual(SERVER_LIST);
  expect(urls).toEqual(['https://api.shroo.example/catalog/capture']);
});

it('falls back to the bundled list when the server errors', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const { load } = loadWebCapture('https://api.shroo.example', (url) => (url.includes('/catalog/capture') ? reply(503, {}) : reply(200, BUNDLED_LIST)));
  expect(await load()).toEqual(BUNDLED_LIST);
  warn.mockRestore();
});

it('falls back to the bundled list when the server has no products yet', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const { load } = loadWebCapture('https://api.shroo.example', (url) => (url.includes('/catalog/capture') ? reply(200, []) : reply(200, BUNDLED_LIST)));
  expect(await load()).toEqual(BUNDLED_LIST);
  warn.mockRestore();
});
