import type { ShopifyStore } from '../../constants/catalog/live/stores.ts';

export const STORE: ShopifyStore = { retailerId: 'test-shop', brand: 'Test Shop', domain: 'test.example', currency: 'GBP' };

/** A products.json entry, overridable. */
export function rawProduct(id: number, over: Record<string, unknown> = {}) {
  return {
    id,
    title: `Linen Shirt ${id}`,
    handle: `linen-shirt-${id}`,
    product_type: 'Shirts',
    tags: ['mens'],
    created_at: '2026-09-01T10:00:00Z',
    options: [{ name: 'Size', values: ['S', 'M', 'L'] }],
    variants: [
      { price: '40.00', compare_at_price: '50.00', available: false, option1: 'S' },
      { price: '40.00', compare_at_price: '50.00', available: true, option1: 'M' },
      { price: '40.00', compare_at_price: null, available: true, option1: 'L' },
    ],
    images: [{ src: `https://cdn.example/${id}.jpg` }],
    ...over,
  };
}

/** A fetch stub answering from a list of canned responses, in order; records URLs. */
export function cannedFetch(responses: { status?: number; body?: unknown; retryAfter?: string }[]) {
  const urls: string[] = [];
  const impl = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    const r = responses.shift() ?? { status: 200, body: { products: [] } };
    const status = r.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (k: string) => (k.toLowerCase() === 'retry-after' ? (r.retryAfter ?? null) : null) },
      json: async () => r.body,
    } as unknown as Response;
  }) as typeof fetch;
  return { fetch: impl, urls };
}
