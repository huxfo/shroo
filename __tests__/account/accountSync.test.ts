/**
 * @jest-environment node
 *
 * Profiles: the Clerk token check, the /api/account/wardrobe function (against
 * real SQLite standing in for D1), the wardrobe merge, and a full sync round
 * between two devices.
 */
import { DatabaseSync } from 'node:sqlite';

import type { Context, D1Database, D1PreparedStatement, Env } from '@/functions/_lib/cf';
import { clearJwksCache, issuerFromPublishableKey, verifyClerkToken } from '@/functions/_lib/clerkAuth';
import { onRequestDelete, onRequestGet, onRequestPut } from '@/functions/api/account/wardrobe';
import { createAccountProvider, type RemoteSnapshot, SyncConflictError, type SyncProvider } from '@/constants/sync';
import { EMPTY_WARDROBE, mergeWardrobeState, wardrobeSnapshotKey, type WardrobeSnapshot } from '@/contexts/WardrobeContext';
import { syncWardrobeOnce } from '@/hooks/useWardrobeSync';

import { makeWardrobeItem } from '../helpers/factories';

const HOST = 'clerk.shroo.uk';
const ISSUER = `https://${HOST}`;
const PK = `pk_live_${btoa(`${HOST}$`)}`;

function b64url(bytes: ArrayBuffer | Uint8Array | string): string {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  raw.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let keys: CryptoKeyPair;
let jwk: JsonWebKey & { kid: string };
const realFetch = global.fetch;

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1' };
});

beforeEach(() => {
  clearJwksCache();
  global.fetch = jest.fn(async (url: string | URL | Request) => {
    if (String(url) === `${ISSUER}/.well-known/jwks.json`) return new Response(JSON.stringify({ keys: [jwk] }));
    return new Response('nope', { status: 404 });
  }) as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

async function token(claims: Record<string, unknown> = {}, kid = 'k1'): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const body = b64url(JSON.stringify({ iss: ISSUER, sub: 'user_1', azp: 'https://shroo.uk', exp: now + 60, nbf: now - 5, ...claims }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

describe('Clerk token check', () => {
  const opts = { issuer: ISSUER, allowedOrigins: ['https://shroo.uk'] };

  it('reads the instance address from the publishable key', () => {
    expect(issuerFromPublishableKey(PK)).toBe(ISSUER);
    expect(issuerFromPublishableKey('nonsense')).toBeNull();
    expect(issuerFromPublishableKey(undefined)).toBeNull();
  });

  it('accepts a current token from this instance', async () => {
    expect(await verifyClerkToken(await token(), opts)).toBe('user_1');
  });

  it('refuses expired, foreign, wrongly-addressed or tampered tokens', async () => {
    expect(await verifyClerkToken(await token({ exp: Math.floor(Date.now() / 1000) - 120 }), opts)).toBeNull();
    expect(await verifyClerkToken(await token({ iss: 'https://evil.example' }), opts)).toBeNull();
    expect(await verifyClerkToken(await token({ azp: 'https://evil.example' }), opts)).toBeNull();
    expect(await verifyClerkToken(await token({}, 'unknown-kid'), opts)).toBeNull();
    const [h, , s] = (await token()).split('.');
    const forged = b64url(JSON.stringify({ iss: ISSUER, sub: 'user_2', exp: Math.floor(Date.now() / 1000) + 60 }));
    expect(await verifyClerkToken(`${h}.${forged}.${s}`, opts)).toBeNull();
  });
});

function fakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  const statement = (sql: string, params: unknown[] = []): D1PreparedStatement => ({
    bind: (...values) => statement(sql, values),
    first: async <T,>() => (db.prepare(sql).get(...(params as never[])) as T) ?? null,
    all: async <T,>() => ({ results: db.prepare(sql).all(...(params as never[])) as T[], success: true, meta: {} }),
    run: async () => {
      const r = db.prepare(sql).run(...(params as never[]));
      return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  return { prepare: (sql) => statement(sql), batch: async (stmts) => Promise.all(stmts.map((s) => s.run())), exec: async (sql) => db.exec(sql) };
}

describe('/api/account/wardrobe', () => {
  let env: Env;
  beforeEach(() => {
    env = { SIGNUPS_DB: fakeD1(), EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: PK };
  });
  const ctx = (method: string, auth?: string, body?: unknown): Context => ({
    request: new Request('https://shroo.uk/api/account/wardrobe', {
      method,
      headers: { ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...(body ? { 'content-type': 'application/json', origin: 'https://shroo.uk' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }),
    env,
    waitUntil: () => {},
  });

  it('needs a sign-in', async () => {
    expect((await onRequestGet(ctx('GET'))).status).toBe(401);
    expect((await onRequestGet(ctx('GET', 'not.a.token'))).status).toBe(401);
  });

  it('is off until Clerk is set up', async () => {
    env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = undefined;
    expect((await onRequestGet(ctx('GET', await token()))).status).toBe(503);
  });

  it('saves, refuses a stale save, reads back, and deletes', async () => {
    const t = await token();
    expect(await (await onRequestGet(ctx('GET', t))).json()).toEqual({ ok: true, snapshot: null });

    const first = await onRequestPut(ctx('PUT', t, { baseRev: 0, data: { items: [], userCategories: ['Work'] } }));
    expect(await first.json()).toEqual({ ok: true, rev: 1 });

    const stale = await onRequestPut(ctx('PUT', t, { baseRev: 0, data: { items: [], userCategories: ['Old'] } }));
    expect(stale.status).toBe(409);

    const second = await onRequestPut(ctx('PUT', t, { baseRev: 1, data: { items: [], userCategories: ['Work', 'Winter'] } }));
    expect(await second.json()).toEqual({ ok: true, rev: 2 });

    const got = (await (await onRequestGet(ctx('GET', t))).json()) as { snapshot: { rev: number; data: unknown } };
    expect(got.snapshot.rev).toBe(2);
    expect(got.snapshot.data).toEqual({ items: [], userCategories: ['Work', 'Winter'] });

    // Another shopper sees nothing of it.
    const other = await token({ sub: 'user_2' });
    expect(await (await onRequestGet(ctx('GET', other))).json()).toEqual({ ok: true, snapshot: null });

    expect((await onRequestDelete(ctx('DELETE', t))).status).toBe(200);
    expect(await (await onRequestGet(ctx('GET', t))).json()).toEqual({ ok: true, snapshot: null });
  });
});

const snap = (over: Partial<WardrobeSnapshot>): WardrobeSnapshot => ({ ...EMPTY_WARDROBE, ...over });

describe('mergeWardrobeState', () => {
  const now = 1_700_000_100_000;

  it('keeps pieces from both devices', () => {
    const a = snap({ items: [makeWardrobeItem({ id: 'a', wardrobes: ['Work'] })], userCategories: ['Work'], categoriesUpdatedAt: 1 });
    const b = snap({ items: [makeWardrobeItem({ id: 'b' })], userCategories: [], categoriesUpdatedAt: 0 });
    const m = mergeWardrobeState(a, b, now);
    expect(m.items.map((i) => i.id).sort()).toEqual(['a', 'b']);
    expect(m.userCategories).toEqual(['Work']);
  });

  it('a wardrobe deleted on one device stays deleted', () => {
    const laptop = snap({ userCategories: ['Work', 'Old'], categoriesUpdatedAt: 10 });
    const phone = snap({ userCategories: ['Work'], categoriesUpdatedAt: 20 });
    expect(mergeWardrobeState(laptop, phone, now).userCategories).toEqual(['Work']);
  });

  it('never loses a wardrobe a kept piece is still in', () => {
    const laptop = snap({ items: [makeWardrobeItem({ id: 'a', wardrobes: ['Holiday'], updatedAt: 30 })], userCategories: ['Holiday'], categoriesUpdatedAt: 5 });
    const phone = snap({ userCategories: [], categoriesUpdatedAt: 20 });
    expect(mergeWardrobeState(laptop, phone, now).userCategories).toEqual(['Holiday']);
  });

  it('a newer delete beats an older copy', () => {
    const item = makeWardrobeItem({ id: 'a', updatedAt: 10 });
    const deleted = { ...item, updatedAt: now - 1000, rev: 1, deletedAt: now - 1000 };
    const m = mergeWardrobeState(snap({ items: [item] }), snap({ tombstones: { a: deleted } }), now);
    expect(m.items).toHaveLength(0);
    expect(m.tombstones.a).toBeDefined();
  });

  it('is the same whichever side is "local"', () => {
    const a = snap({ items: [makeWardrobeItem({ id: 'a', updatedAt: 5 })], userCategories: ['X'], categoriesUpdatedAt: 3 });
    const b = snap({ items: [makeWardrobeItem({ id: 'b', updatedAt: 6 })], userCategories: ['Y'], categoriesUpdatedAt: 4 });
    expect(wardrobeSnapshotKey(mergeWardrobeState(a, b, now))).toBe(wardrobeSnapshotKey(mergeWardrobeState(b, a, now)));
  });
});

/** An in-memory account, with the same "only if nobody saved since" rule as the real one. */
function memoryAccount(): SyncProvider & { saved: RemoteSnapshot<unknown>; pushes: number } {
  const acct = {
    saved: null as RemoteSnapshot<unknown>,
    pushes: 0,
    info: { id: 'mem', status: 'linked' as const, label: '', disclaimer: '' },
    async pull<T>() {
      return acct.saved as RemoteSnapshot<T>;
    },
    async push<T>(_k: string, _u: string, s: { rev: number; updatedAt: number; data: T }) {
      if ((acct.saved?.rev ?? 0) !== s.rev) throw new SyncConflictError();
      acct.pushes++;
      acct.saved = { rev: s.rev + 1, updatedAt: s.updatedAt, data: JSON.parse(JSON.stringify(s.data)) };
      return { rev: s.rev + 1 };
    },
    async deleteAccountData() {
      acct.saved = null;
    },
  };
  return acct;
}

function device(initial: WardrobeSnapshot) {
  let state = initial;
  return { local: () => state, apply: (m: WardrobeSnapshot) => (state = m), get: () => state };
}

describe('syncing two devices', () => {
  it('signing in on a second device brings both wardrobes together, then stays still', async () => {
    const acct = memoryAccount();
    const laptop = device(snap({ items: [makeWardrobeItem({ id: 'coat', wardrobes: ['Winter'] })], userCategories: ['Winter'], categoriesUpdatedAt: 1 }));
    const phone = device(snap({ items: [makeWardrobeItem({ id: 'boots' })] }));

    await syncWardrobeOnce({ provider: acct, userId: 'u', ...laptop });
    await syncWardrobeOnce({ provider: acct, userId: 'u', ...phone });
    await syncWardrobeOnce({ provider: acct, userId: 'u', ...laptop });

    expect(laptop.get().items.map((i) => i.id).sort()).toEqual(['boots', 'coat']);
    expect(wardrobeSnapshotKey(phone.get())).toBe(wardrobeSnapshotKey(laptop.get()));

    const before = acct.pushes;
    await syncWardrobeOnce({ provider: acct, userId: 'u', ...phone });
    expect(acct.pushes).toBe(before); // nothing new: no save
  });

  it('tries again when another device saved in between', async () => {
    const acct = memoryAccount();
    const dev = device(snap({ items: [makeWardrobeItem({ id: 'a' })] }));
    let sneaked = false;
    const racing: SyncProvider = {
      ...acct,
      pull: async <T,>() => {
        const s = (await acct.pull<T>('shroo.wardrobe', 'u')) as RemoteSnapshot<T>;
        if (!sneaked) {
          sneaked = true;
          await acct.push('shroo.wardrobe', 'u', { rev: 0, updatedAt: 1, data: snap({ items: [makeWardrobeItem({ id: 'b' })] }) });
        }
        return s;
      },
      push: (k, u, s) => acct.push(k, u, s),
    };
    const key = await syncWardrobeOnce({ provider: racing, userId: 'u', ...dev });
    expect(key).not.toBeNull();
    expect(dev.get().items.map((i) => i.id).sort()).toEqual(['a', 'b']);
  });
});

describe('account provider', () => {
  it('sends the sign-in token and turns a 409 into a conflict', async () => {
    const calls: RequestInit[] = [];
    const fetcher = (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response(JSON.stringify({ ok: false }), { status: 409 });
    }) as unknown as typeof fetch;
    const p = createAccountProvider(async () => 'tok', fetcher);
    await expect(p.push('shroo.wardrobe', 'u', { rev: 3, updatedAt: 1, data: {} })).rejects.toBeInstanceOf(SyncConflictError);
    expect((calls[0].headers as Record<string, string>).authorization).toBe('Bearer tok');
    expect(JSON.parse(String(calls[0].body))).toEqual({ baseRev: 3, data: {} });
    // Stores an account doesn't keep never leave the device.
    expect(await p.pull('shroo.searchHistory', 'u')).toBeNull();
  });
});
