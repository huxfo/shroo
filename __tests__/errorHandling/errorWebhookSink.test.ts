import { createErrorWebhookSink } from '@/constants/errorWebhookSink';

/**
 * The optional error-monitoring sink. No real network — `fetchImpl` is
 * injected so every assertion is against the exact payload shape, not
 * against a real endpoint.
 */
describe('createErrorWebhookSink', () => {
  const realEnv = process.env.EXPO_PUBLIC_ERROR_WEBHOOK_URL;
  afterEach(() => {
    process.env.EXPO_PUBLIC_ERROR_WEBHOOK_URL = realEnv;
  });

  it('is null when no webhook URL is configured', () => {
    delete process.env.EXPO_PUBLIC_ERROR_WEBHOOK_URL;
    expect(createErrorWebhookSink()).toBeNull();
  });

  it('posts only the documented, non-sensitive fields when a URL is configured', async () => {
    process.env.EXPO_PUBLIC_ERROR_WEBHOOK_URL = 'https://example.test/hook';
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });

    const sink = createErrorWebhookSink(fetchMock);
    expect(sink).not.toBeNull();

    sink!(new Error('shop unreachable'), { scope: 'catalog', detail: { op: 'revalidate', id: 'cur:x:1' } });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.test/hook');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });

    const body = JSON.parse(init.body);
    expect(Object.keys(body).sort()).toEqual(['at', 'detail', 'message', 'name', 'platform', 'scope']);
    expect(body.message).toBe('shop unreachable');
    expect(body.name).toBe('Error');
    expect(body.scope).toBe('catalog');
    expect(body.detail).toEqual({ op: 'revalidate', id: 'cur:x:1' });
    expect(typeof body.at).toBe('string');
  });

  it('never throws and never surfaces a rejected fetch', async () => {
    process.env.EXPO_PUBLIC_ERROR_WEBHOOK_URL = 'https://example.test/hook';
    const fetchMock = jest.fn().mockRejectedValue(new Error('network down'));
    const sink = createErrorWebhookSink(fetchMock)!;

    expect(() => sink(new Error('boom'), { scope: 'unknown' })).not.toThrow();
    // Let the rejected promise's .catch() settle so Jest doesn't flag it unhandled.
    await new Promise((r) => setTimeout(r, 0));
  });

  it('omits detail entirely rather than guessing when the caller gave none', () => {
    process.env.EXPO_PUBLIC_ERROR_WEBHOOK_URL = 'https://example.test/hook';
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    const sink = createErrorWebhookSink(fetchMock)!;

    sink(new Error('x'), { scope: 'route' });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.detail).toEqual({});
  });
});
