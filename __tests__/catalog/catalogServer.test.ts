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

it('uses only the bundled list when no server is configured', async () => {
  const { load, urls } = loadWebCapture(undefined, () => reply(200, BUNDLED_LIST));
  expect(await load()).toEqual(BUNDLED_LIST);
  expect(urls).toEqual(['/curated-products.json']);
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
