import { createSession, parseCartIds, parseShopCarts, TOKEN_URL, GLOBAL_MCP_URL } from '@/functions/_lib/universalCheckout';
import { browserCart, linesFromCartLink, prepareUniversalCheckout } from '@/constants/universalCheckoutShared';

const KNOWN = new Set(['a.example', 'b.example']);
const SHOPS = [
  { domain: 'a.example', lines: [{ variantId: 11, quantity: 1 }] },
  { domain: 'b.example', lines: [{ variantId: 22, quantity: 2 }] },
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function fakeShopify(checkout: unknown) {
  const calls: { url: string; body: any; headers: Record<string, string> }[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url === TOKEN_URL) return json({ access_token: 'tok' });
    if (url.endsWith('/.well-known/ucp')) return json({}, 404);
    if (url === GLOBAL_MCP_URL) return json({ result: { structuredContent: checkout } });
    const host = new URL(url).hostname;
    // The shape live shops send (checked on Room 14 and Steranko, Dec 2026).
    return json({ result: { isError: false, structuredContent: { id: `cart-${host}`, line_items: [], currency: 'GBP' } } });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

describe('one checkout for several shops', () => {
  it('accepts only listed shops and sensible quantities', () => {
    expect(parseShopCarts(SHOPS, KNOWN)).toEqual(SHOPS);
    expect(parseShopCarts([{ domain: 'evil.example', lines: [{ variantId: 1 }] }], KNOWN)).toBeNull();
    expect(parseShopCarts([{ domain: 'a.example', lines: [{ variantId: 1, quantity: 99 }] }], KNOWN)).toBeNull();
    expect(parseShopCarts([SHOPS[0], SHOPS[0]], KNOWN)).toBeNull();
    expect(parseShopCarts([], KNOWN)).toBeNull();
    expect(parseShopCarts('nope', KNOWN)).toBeNull();
  });

  it('stays off until the Shopify key is set', async () => {
    const { fetcher, calls } = fakeShopify({});
    expect(await createSession(SHOPS, { profileUrl: 'https://shroo.uk/p.json', fetcher })).toEqual({
      mode: 'unavailable',
      reason: 'not_configured',
    });
    expect(calls).toHaveLength(0);
  });

  it('makes one cart per shop, then one checkout for them all', async () => {
    const { fetcher, calls } = fakeShopify({ continue_url: 'https://shop.app/checkout/abc' });
    const result = await createSession(SHOPS, {
      clientId: 'id',
      clientSecret: 'secret',
      profileUrl: 'https://shroo.uk/ucp/agent-profile.json',
      buyerIp: '1.2.3.4',
      fetcher,
    });
    expect(result).toEqual({ mode: 'universal', continueUrl: 'https://shop.app/checkout/abc' });
    const session = calls.find((c) => c.url === GLOBAL_MCP_URL)!;
    expect(session.body.params.name).toBe('create_checkout');
    expect(session.body.params.arguments.cart_ids).toEqual(['cart-a.example', 'cart-b.example']);
    expect(session.headers.authorization).toBe('Bearer tok');
    expect(session.headers['Shopify-Storefront-Buyer-IP']).toBe('1.2.3.4');
    expect(session.headers['user-agent']).toMatch(/^shroo/);
    const cartB = calls.find((c) => c.url === 'https://b.example/api/ucp/mcp')!;
    expect(cartB.headers.authorization).toBe('Bearer tok');
    expect(cartB.body.params.arguments.cart.line_items).toEqual([
      { quantity: 2, item: { id: 'gid://shopify/ProductVariant/22' } },
    ]);
  });

  it("hands back each shop's own checkout when Shopify can't join them", async () => {
    const { fetcher } = fakeShopify({
      carts: [{ continue_url: 'https://a.example/c/1' }, { continue_url: 'https://b.example/c/2' }],
      messages: [{ code: 'currency_mismatch' }],
    });
    const result = await createSession(SHOPS, { clientId: 'id', clientSecret: 's', profileUrl: 'https://x/p', fetcher });
    expect(result).toEqual({
      mode: 'per-shop',
      reason: 'currency_mismatch',
      continueUrls: [
        { domain: 'a.example', url: 'https://a.example/c/1' },
        { domain: 'b.example', url: 'https://b.example/c/2' },
      ],
    });
  });

  it("says why Shopify refused the key, without the response body", async () => {
    const fetcher = (async (url: string) =>
      url === TOKEN_URL
        ? json({ error: 'invalid_client', error_description: 'secret stuff' }, 403)
        : new Response('nope', { status: 500 })) as unknown as typeof fetch;
    const result = await createSession(SHOPS, { clientId: 'id', clientSecret: 'bad', profileUrl: 'https://x/p', fetcher });
    expect(result).toEqual({ mode: 'unavailable', reason: 'token_failed_403_invalid_client:cart_failed:a.example=500,b.example=500' });
  });

  it('still tries without a token when Shopify refuses the key', async () => {
    const { fetcher: ok } = fakeShopify({ continue_url: 'https://shop.app/checkout/xyz' });
    const calls: string[] = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url === TOKEN_URL) return json({ error: 'forbidden' }, 403);
      const res = await ok(url, init);
      expect((init?.headers as Record<string, string>)?.authorization).toBeUndefined();
      return res;
    }) as unknown as typeof fetch;
    const result = await createSession(SHOPS, { clientId: 'id', clientSecret: 'x', profileUrl: 'https://x/p', fetcher });
    expect(result).toEqual({ mode: 'universal', continueUrl: 'https://shop.app/checkout/xyz' });
  });

  it("passes on Shopify's reason when a shop won't make the cart", async () => {
    const fetcher = (async (url: string) => {
      if (url === TOKEN_URL) return json({ access_token: 'tok' });
      if (url.endsWith('/.well-known/ucp')) return json({}, 404);
      return json({ result: { isError: true, content: [{ type: 'text', text: 'Variant not available <b>' }] } });
    }) as unknown as typeof fetch;
    const result = await createSession(SHOPS, { clientId: 'id', clientSecret: 's', profileUrl: 'https://x/p', fetcher });
    expect(result).toEqual({
      mode: 'unavailable',
      reason: 'cart_failed:a.example=tool_error(Variant not available b),b.example=tool_error(Variant not available b)',
    });
  });

  it('reads cart links back into lines', () => {
    expect(linesFromCartLink('https://Room14.co.uk/cart/123:2,456:1?utm_source=shroo')).toEqual({
      domain: 'room14.co.uk',
      lines: [
        { variantId: 123, quantity: 2 },
        { variantId: 456, quantity: 1 },
      ],
    });
    expect(linesFromCartLink('https://shop.example/products/x')).toBeUndefined();
    expect(linesFromCartLink('not a url')).toBeUndefined();
  });

  it('only asks the server on the website with two or more shops', async () => {
    expect(await prepareUniversalCheckout(SHOPS, 'ios')).toBeNull();
    expect(await prepareUniversalCheckout([SHOPS[0]], 'web')).toBeNull();
  });

  it("joins carts the shopper's browser made, without making its own", async () => {
    const { fetcher, calls } = fakeShopify({ continue_url: 'https://shop.app/checkout/b' });
    const cartIds = parseCartIds(['gid://shopify/Cart/abcdefgh123?key=0123456789ab', 'gid://shopify/Cart/zyxwvuts987'], 2);
    const result = await createSession(SHOPS, { clientId: 'id', clientSecret: 's', profileUrl: 'https://x/p', fetcher, cartIds });
    expect(result).toEqual({ mode: 'universal', continueUrl: 'https://shop.app/checkout/b' });
    expect(calls.some((c) => c.url.includes('.example'))).toBe(false);
    expect(calls.find((c) => c.url === GLOBAL_MCP_URL)!.body.params.arguments.cart_ids).toEqual(cartIds);
  });

  it('accepts only Shopify cart ids, one per shop', () => {
    expect(parseCartIds(['gid://shopify/Cart/abcdefgh1'], 2)).toBeNull();
    expect(parseCartIds(['https://evil.example', 'gid://shopify/Cart/abcdefgh1'], 2)).toBeNull();
    expect(parseCartIds(['gid://shopify/Cart/abcdefgh1', 'gid://shopify/Cart/abcdefgh2'], 2)).toHaveLength(2);
  });

  it("makes the shop's cart from the browser and passes the ids on", async () => {
    const seen: { url: string; body: any }[] = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      seen.push({ url, body });
      if (url === '/api/checkout/session') return json({ mode: 'universal', continueUrl: 'https://shop.app/c' });
      if (url.startsWith('/api/checkout/endpoints')) {
        return json({ endpoints: { 'a.example': 'https://a-shop.myshopify.com/api/ucp/mcp', 'b.example': 'https://b-shop.myshopify.com/api/ucp/mcp' } });
      }
      return json({ result: { isError: false, structuredContent: { id: `gid://shopify/Cart/${new URL(url).hostname.split('.')[0].replace(/\W/g, '')}xx` } } });
    }) as unknown as typeof fetch;
    expect(await browserCart(SHOPS[0], 'https://evil.example/api/ucp/mcp', 'https://shroo.uk/p.json', fetcher)).toBeNull();
    expect(await browserCart(SHOPS[0], 'https://a-shop.myshopify.com/api/ucp/mcp', 'https://shroo.uk/p.json', fetcher)).toBe(
      'gid://shopify/Cart/ashopxx',
    );
    expect(await prepareUniversalCheckout(SHOPS, 'web', fetcher)).toBe('https://shop.app/c');
    const session = seen.find((s) => s.url === '/api/checkout/session')!;
    expect(session.body.cartIds).toEqual(['gid://shopify/Cart/ashopxx', 'gid://shopify/Cart/bshopxx']);
  });
});
