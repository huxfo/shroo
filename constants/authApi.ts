import { Platform } from 'react-native';

/**
 * The app's side of Shroo's own sign-in (`functions/api/auth/*`). On the
 * website the session is an HttpOnly cookie the browser sends by itself, so
 * no token ever reaches page code. The phone app has no cookie jar it keeps,
 * so it asks for the token (`x-shroo-app: 1`) and keeps it in secure storage.
 */

export const API_BASE = process.env.EXPO_PUBLIC_SIGNUP_API_BASE ?? (Platform.OS === 'web' ? '' : 'https://shroo.uk');

export type AuthUser = { id: string; email: string };
export type Me = { configured: boolean; user: AuthUser | null };
export type AuthResult = { ok: true } | { ok: false; error: string; wait?: boolean };

/** Headers and fetch options that carry this device's session. */
export function sessionInit(token: string | null, platformOS: string = Platform.OS): { headers: Record<string, string>; credentials?: RequestCredentials } {
  if (platformOS === 'web') return { headers: {}, credentials: 'same-origin' };
  return { headers: { 'x-shroo-app': '1', ...(token ? { authorization: `Bearer ${token}` } : {}) } };
}

const GENERIC = 'something went wrong. check your connection and try again.';

async function errorOf(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    return typeof body.error === 'string' ? body.error : GENERIC;
  } catch {
    return GENERIC;
  }
}

export function createAuthApi(getToken: () => Promise<string | null>, fetcher: typeof fetch = fetch, platformOS: string = Platform.OS) {
  const call = async (path: string, init: { method: string; body?: unknown }) => {
    const s = sessionInit(await getToken(), platformOS);
    return fetcher(`${API_BASE}${path}`, {
      method: init.method,
      credentials: s.credentials,
      headers: { ...s.headers, ...(init.body ? { 'content-type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  };

  return {
    async me(): Promise<Me> {
      const res = await call('/api/auth/me', { method: 'GET' });
      if (!res.ok) throw new Error(`me ${res.status}`);
      const body = (await res.json()) as { configured?: boolean; user?: AuthUser | null };
      return { configured: !!body.configured, user: body.user ?? null };
    },

    /** A new address is signed straight in; one that already has a profile gets a code. */
    async start(email: string): Promise<{ ok: true; signedIn: true; user: AuthUser; token: string | null } | { ok: true; signedIn: false } | { ok: false; error: string }> {
      try {
        const res = await call('/api/auth/start', { method: 'POST', body: { email } });
        if (!res.ok) return { ok: false, error: await errorOf(res) };
        const body = (await res.json()) as { signedIn?: boolean; user?: AuthUser; token?: string };
        if (body.signedIn && body.user) return { ok: true, signedIn: true, user: body.user, token: body.token ?? null };
        return { ok: true, signedIn: false };
      } catch {
        return { ok: false, error: GENERIC };
      }
    },

    async sendCode(email: string): Promise<AuthResult> {
      try {
        const res = await call('/api/auth/code', { method: 'POST', body: { email } });
        return res.ok ? { ok: true } : { ok: false, error: await errorOf(res), wait: res.status === 429 };
      } catch {
        return { ok: false, error: GENERIC };
      }
    },

    /** On success, the signed-in user and (phone app only) the session token to keep. */
    async verifyCode(email: string, code: string): Promise<{ ok: true; user: AuthUser; token: string | null } | { ok: false; error: string }> {
      try {
        const res = await call('/api/auth/verify', { method: 'POST', body: { email, code } });
        if (!res.ok) return { ok: false, error: await errorOf(res) };
        const body = (await res.json()) as { user: AuthUser; token?: string };
        return { ok: true, user: body.user, token: body.token ?? null };
      } catch {
        return { ok: false, error: GENERIC };
      }
    },

    async signOut(): Promise<void> {
      await call('/api/auth/sign-out', { method: 'POST' });
    },

    async deleteAccount(): Promise<void> {
      const res = await call('/api/auth/account', { method: 'DELETE' });
      if (!res.ok) throw new Error(`delete ${res.status}`);
    },
  };
}

export type AuthApi = ReturnType<typeof createAuthApi>;
