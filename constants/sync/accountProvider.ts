import { API_BASE, sessionInit } from '../authApi';
import type { RemoteSnapshot, SyncProvider } from './types';

/**
 * The real sync provider: a signed-in shopper's wardrobes, kept by the site's
 * own Pages Function (`functions/api/account/wardrobe.ts`) in Cloudflare D1.
 * Only the wardrobe store is kept; sizes, search history and the rest stay on
 * the device. Every call carries this device's sign-in session (a cookie on the
 * website, a token in the phone app), which the function checks first.
 */

/** The stores an account keeps. Anything else stays on the device. */
export const ACCOUNT_STORES = new Set(['shroo.wardrobe']);

/** Another device saved since our copy was pulled: pull, merge, try again. */
export class SyncConflictError extends Error {
  constructor() {
    super('changed on another device');
  }
}

export function createAccountProvider(getToken: () => Promise<string | null>, fetcher: typeof fetch = fetch, platformOS?: string): SyncProvider {
  const call = async (method: 'GET' | 'PUT' | 'DELETE', body?: unknown) => {
    const s = sessionInit(await getToken(), platformOS);
    return fetcher(`${API_BASE}/api/account/wardrobe`, {
      method,
      credentials: s.credentials,
      headers: { ...s.headers, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  };

  return {
    info: {
      id: 'shroo-account',
      status: 'linked',
      label: 'your shroo account',
      disclaimer: 'signed in, your wardrobes are saved to your account and show up on any device you sign in on. everything else stays on this device.',
    },

    async pull<T>(storeKey: string): Promise<RemoteSnapshot<T>> {
      if (!ACCOUNT_STORES.has(storeKey)) return null;
      const res = await call('GET');
      if (!res.ok) throw new Error(`pull ${res.status}`);
      const body = (await res.json()) as { snapshot?: RemoteSnapshot<T> };
      return body.snapshot ?? null;
    },

    /** `snapshot.rev` is the rev this copy was merged from (0 = the account had none). */
    async push<T>(storeKey: string, _userId: string, snapshot: { rev: number; updatedAt: number; data: T }) {
      if (!ACCOUNT_STORES.has(storeKey)) return { rev: snapshot.rev };
      const res = await call('PUT', { baseRev: snapshot.rev, data: snapshot.data });
      if (res.status === 409) throw new SyncConflictError();
      if (!res.ok) throw new Error(`push ${res.status}`);
      const body = (await res.json()) as { rev: number };
      return { rev: body.rev };
    },

    async deleteAccountData() {
      const res = await call('DELETE');
      if (!res.ok) throw new Error(`delete ${res.status}`);
    },
  };
}
