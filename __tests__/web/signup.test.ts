import { isValidEmail, signupConfigured, submitShopApplication, submitSignup } from '@/constants/signup';

/**
 * The website's sign-up calls (`constants/signup.ts`). They post to Shroo's
 * own Pages Functions; these tests pin down that they check what they can
 * before touching the network, send what the server expects, and turn every
 * failure into a plain message rather than a throw or a fake success.
 * (Jest runs as native, so the URL is shroo.uk's; on the website it's relative.)
 */

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

function mockFetch(status: number, body: unknown) {
  const fn = jest.fn(async () => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response);
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

describe('isValidEmail', () => {
  it('accepts ordinary addresses', () => {
    expect(isValidEmail('a@b.com')).toBe(true);
    expect(isValidEmail('  a@b.com  ')).toBe(true);
    expect(isValidEmail('first.last+tag@sub.example.co.uk')).toBe(true);
  });

  it('rejects anything missing an @ or a domain dot', () => {
    for (const bad of ['', 'not-an-email', 'a@b', '@b.com', 'a@', 'a b@c.com']) expect(isValidEmail(bad)).toBe(false);
  });
});

describe('submitSignup', () => {
  it('is always offered — the server ships with the site', () => {
    expect(signupConfigured()).toBe(true);
  });

  it('rejects an invalid email before touching the network', async () => {
    const fetchSpy = mockFetch(200, { ok: true });
    expect(await submitSignup({ email: 'nope', consent: true })).toEqual({ ok: false, error: expect.stringContaining('valid email'), field: 'email' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses without consent — the box must be ticked', async () => {
    const fetchSpy = mockFetch(200, { ok: true });
    expect(await submitSignup({ email: 'a@b.com', consent: false })).toMatchObject({ ok: false, field: 'consent' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('POSTs the trimmed email, name, city, consent and source to /api/subscribe', async () => {
    const fetchSpy = mockFetch(200, { ok: true });
    const result = await submitSignup({ email: '  a@b.com ', firstName: 'Sam', city: 'Manchester', consent: true, source: 'home page' });
    expect(result).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringMatching(/\/api\/subscribe$/), expect.objectContaining({ method: 'POST', headers: { 'content-type': 'application/json' } }));
    const sent = JSON.parse((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent).toEqual({ email: 'a@b.com', firstName: 'Sam', city: 'Manchester', consent: true, source: 'home page' });
  });

  it('passes the hidden spam-trap value through under the honeypot field name', async () => {
    const fetchSpy = mockFetch(200, { ok: true });
    await submitSignup({ email: 'a@b.com', consent: true, trap: 'http://spam' });
    const sent = JSON.parse((fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent.leave_this_empty).toBe('http://spam');
    expect(sent.trap).toBeUndefined();
  });

  it('shows the server’s own message when it refuses (e.g. not switched on yet)', async () => {
    mockFetch(503, { ok: false, error: 'sign-ups aren’t switched on yet — nothing was saved. try again soon.' });
    expect(await submitSignup({ email: 'a@b.com', consent: true })).toEqual({ ok: false, error: expect.stringContaining('switched on yet') });
  });

  it('reports a plain error when the response isn’t JSON', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 500, json: async () => { throw new Error('html'); } }) as unknown as Response) as unknown as typeof fetch;
    expect(await submitSignup({ email: 'a@b.com', consent: true })).toEqual({ ok: false, error: expect.stringContaining('our end') });
  });

  it('reports a plain error when the network call itself fails', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await submitSignup({ email: 'a@b.com', consent: true })).toEqual({ ok: false, error: expect.stringContaining('connection') });
  });
});

describe('submitShopApplication', () => {
  it('posts to /api/apply and passes field errors back', async () => {
    const fetchSpy = mockFetch(400, { ok: false, error: 'add your shop’s name.', field: 'shopName' });
    expect(await submitShopApplication({ shopName: '' })).toEqual({ ok: false, error: 'add your shop’s name.', field: 'shopName' });
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringMatching(/\/api\/apply$/), expect.anything());
  });
});
