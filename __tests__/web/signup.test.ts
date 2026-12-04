import { isValidEmail, signupConfigured, submitSignup } from '@/constants/signup';

/**
 * The landing page's email capture. `EXPO_PUBLIC_SIGNUP_ENDPOINT` is read
 * once at module import, the same way `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` is
 * in `app/_layout.tsx` — so the top-level tests below exercise the "not
 * configured" path, which is this build's actual state (see `.env.example`).
 * The "configured" path (further down) sets the env var and re-imports the
 * module fresh via `jest.isolateModules`, since the constant is only read
 * once at the top of the file.
 */

describe('isValidEmail', () => {
  it('accepts ordinary addresses', () => {
    expect(isValidEmail('a@b.com')).toBe(true);
    expect(isValidEmail('  a@b.com  ')).toBe(true);
    expect(isValidEmail('first.last+tag@sub.example.co.uk')).toBe(true);
  });

  it('rejects anything missing an @ or a domain dot', () => {
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('@b.com')).toBe(false);
    expect(isValidEmail('a@')).toBe(false);
    expect(isValidEmail('a b@c.com')).toBe(false);
  });
});

describe('signupConfigured', () => {
  it('is false in this build — no EXPO_PUBLIC_SIGNUP_ENDPOINT set', () => {
    expect(signupConfigured()).toBe(false);
  });
});

describe('submitSignup', () => {
  it('rejects an invalid email before ever touching the network', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await submitSignup('not-an-email');
    expect(result).toEqual({ ok: false, error: expect.stringContaining('valid email') });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('says plainly that sign-ups are not connected, rather than a fake success, when no endpoint is configured', async () => {
    const result = await submitSignup('a@b.com');
    expect(result).toEqual({ ok: false, error: expect.stringContaining('aren’t connected yet') });
  });

  it('never throws, even if called with garbage', async () => {
    await expect(submitSignup('')).resolves.toEqual({ ok: false, error: expect.any(String) });
  });
});

describe('submitSignup — with an endpoint configured', () => {
  const ENDPOINT = 'https://example.test/signup';
  const realFetch = global.fetch;
  const originalEnv = process.env.EXPO_PUBLIC_SIGNUP_ENDPOINT;

  afterEach(() => {
    global.fetch = realFetch;
    process.env.EXPO_PUBLIC_SIGNUP_ENDPOINT = originalEnv;
  });

  /** The env var is read once at module scope, so re-import fresh with it set. */
  function loadWithEndpoint(): typeof import('@/constants/signup') {
    process.env.EXPO_PUBLIC_SIGNUP_ENDPOINT = ENDPOINT;
    let mod!: typeof import('@/constants/signup');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('@/constants/signup');
    });
    return mod;
  }

  it('reports configured, and POSTs the email as JSON to the endpoint', async () => {
    const { signupConfigured, submitSignup } = loadWithEndpoint();
    expect(signupConfigured()).toBe(true);

    global.fetch = jest.fn(async () => ({ ok: true }) as Response);
    const result = await submitSignup('  a@b.com  ');

    expect(result).toEqual({ ok: true });
    expect(global.fetch).toHaveBeenCalledWith(
      ENDPOINT,
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com' }),
      }),
    );
  });

  it('reports a plain error on a non-2xx response, not a thrown exception', async () => {
    const { submitSignup } = loadWithEndpoint();
    global.fetch = jest.fn(async () => ({ ok: false, status: 500 }) as Response);
    const result = await submitSignup('a@b.com');
    expect(result.ok).toBe(false);
  });

  it('reports a plain error when the network call itself fails', async () => {
    const { submitSignup } = loadWithEndpoint();
    global.fetch = jest.fn(async () => {
      throw new Error('offline');
    });
    const result = await submitSignup('a@b.com');
    expect(result).toEqual({ ok: false, error: expect.stringContaining('connection') });
  });
});
