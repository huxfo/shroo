/**
 * @jest-environment node
 *
 * Shroo's own sign-in, end to end: code email → verify → session → sign out /
 * delete, against real SQLite standing in for D1 and with Resend replaced by
 * a recorder.
 */
import { DatabaseSync } from 'node:sqlite';

import { CODE_MAX_TRIES, newCode, SESSION_COOKIE } from '@/functions/_lib/auth';
import type { Context, D1Database, D1PreparedStatement, Env } from '@/functions/_lib/cf';
import { signInCodeEmail } from '@/functions/_lib/email';
import { ensureSchema, putAccountData } from '@/functions/_lib/store';
import { importUsers, parseClerkExport } from '@/functions/api/admin/import-users';
import { onRequestDelete as deleteAccount } from '@/functions/api/auth/account';
import { onRequestPost as sendCode } from '@/functions/api/auth/code';
import { onRequestPost as start } from '@/functions/api/auth/start';
import { onRequestGet as me } from '@/functions/api/auth/me';
import { onRequestPost as signOut } from '@/functions/api/auth/sign-out';
import { onRequestPost as verify } from '@/functions/api/auth/verify';
import { onRequestGet as wardrobeGet } from '@/functions/api/account/wardrobe';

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

let env: Env;
let mails: { to: string[]; subject: string; html: string; text: string; from: string }[];
let resendUp: boolean;
const realFetch = global.fetch;

beforeEach(() => {
  env = { SIGNUPS_DB: fakeD1(), RESEND_API_KEY: 're_test' };
  mails = [];
  resendUp = true;
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url) !== 'https://api.resend.com/emails') return new Response('nope', { status: 404 });
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer re_test');
    if (!resendUp) return new Response('down', { status: 500 });
    mails.push(JSON.parse(String(init?.body)));
    return new Response('{"id":"x"}');
  }) as typeof fetch;
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterAll(() => {
  global.fetch = realFetch;
});

let ipCounter = 0;
function ctx(path: string, init: { method?: string; json?: unknown; cookie?: string; bearer?: string; app?: boolean; ip?: string; origin?: string } = {}): Context {
  const headers = new Headers({ 'cf-connecting-ip': init.ip ?? `203.0.113.${++ipCounter % 250}` });
  if (init.json !== undefined) headers.set('content-type', 'application/json');
  if (init.cookie) headers.set('cookie', init.cookie);
  if (init.bearer) headers.set('authorization', `Bearer ${init.bearer}`);
  if (init.app) headers.set('x-shroo-app', '1');
  if (init.origin) headers.set('origin', init.origin);
  return {
    request: new Request(`https://shroo.uk${path}`, { method: init.method ?? 'POST', headers, body: init.json !== undefined ? JSON.stringify(init.json) : undefined }),
    env,
    waitUntil: () => {},
  };
}

const lastCode = () => /\b(\d{6})\b/.exec(mails[mails.length - 1].text)![1];
const cookieOf = (res: Response) => /^([^;]+)/.exec(res.headers.get('set-cookie') ?? '')![1];
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

describe('sign-in codes', () => {
  it('emails a Shroo-designed code, signs in with it, and remembers the device', async () => {
    const res = await sendCode(ctx('/api/auth/code', { json: { email: '  Sam@Example.com ' } }));
    expect(res.status).toBe(200);
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toEqual(['sam@example.com']);
    expect(mails[0].from).toBe('shroo <contact@shroo.uk>');
    expect(mails[0].subject).toMatch(/^Your shroo code: \d{6}$/);
    expect(mails[0].html).toContain('https://shroo.uk/emails/logo-red.png');
    expect(mails[0].text).toContain('Confirm your email');

    const v = await verify(ctx('/api/auth/verify', { json: { email: 'sam@example.com', code: lastCode() } }));
    expect(v.status).toBe(200);
    const body = (await v.json()) as { user: { id: string; email: string }; isNew: boolean; token?: string };
    expect(body.isNew).toBe(true);
    expect(body.user.email).toBe('sam@example.com');
    expect(body.token).toBeUndefined(); // the website never sees the token
    const setCookie = v.headers.get('set-cookie')!;
    expect(setCookie).toMatch(new RegExp(`^${SESSION_COOKIE}=[0-9a-f]{64};`));
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');

    const who = (await (await me(ctx('/api/auth/me', { method: 'GET', cookie: cookieOf(v) }))).json()) as { configured: boolean; user: unknown };
    expect(who).toEqual({ ok: true, configured: true, user: body.user });

    // The code is used up.
    const again = await verify(ctx('/api/auth/verify', { json: { email: 'sam@example.com', code: lastCode() } }));
    expect(again.status).toBe(410);
  });

  it('signs a returning person into the same profile, and the phone app gets a token', async () => {
    await sendCode(ctx('/api/auth/code', { json: { email: 'a@example.com' } }));
    const first = (await (await verify(ctx('/api/auth/verify', { json: { email: 'a@example.com', code: lastCode() } }))).json()) as { user: { id: string } };
    await env.SIGNUPS_DB!.prepare('UPDATE sign_in_codes SET sent_at = 0').run();
    await env.SIGNUPS_DB!.prepare('DELETE FROM sign_in_codes').run();
    await sendCode(ctx('/api/auth/code', { json: { email: 'A@example.com' } }));
    expect(mails[1].text).toContain('Your sign-in code');
    const v = await verify(ctx('/api/auth/verify', { json: { email: 'a@example.com', code: lastCode() }, app: true }));
    const second = (await v.json()) as { user: { id: string }; isNew: boolean; token: string };
    expect(second.user.id).toBe(first.user.id);
    expect(second.isNew).toBe(false);
    expect(second.token).toMatch(/^[0-9a-f]{64}$/);
    expect(v.headers.get('set-cookie')).toBeNull();
    expect((await wardrobeGet(ctx('/api/account/wardrobe', { method: 'GET', bearer: second.token }))).status).toBe(200);
  });

  it('kills a code after too many wrong tries', async () => {
    await sendCode(ctx('/api/auth/code', { json: { email: 'b@example.com' } }));
    const code = lastCode();
    for (let i = 0; i < CODE_MAX_TRIES; i++) {
      const r = await verify(ctx('/api/auth/verify', { json: { email: 'b@example.com', code: wrong(code) } }));
      expect(r.status).toBe(i < CODE_MAX_TRIES - 1 ? 400 : 410);
    }
    const right = await verify(ctx('/api/auth/verify', { json: { email: 'b@example.com', code } }));
    expect(right.status).toBe(410);
    expect(((await right.json()) as { error: string }).error).toMatch(/too many/);
  });

  it('refuses an expired code', async () => {
    await sendCode(ctx('/api/auth/code', { json: { email: 'c@example.com' } }));
    await env.SIGNUPS_DB!.prepare('UPDATE sign_in_codes SET expires_at = 1').run();
    expect((await verify(ctx('/api/auth/verify', { json: { email: 'c@example.com', code: lastCode() } }))).status).toBe(410);
  });

  it('waits between codes for one address, and limits codes per hour', async () => {
    await sendCode(ctx('/api/auth/code', { json: { email: 'd@example.com' } }));
    const soon = await sendCode(ctx('/api/auth/code', { json: { email: 'd@example.com' } }));
    expect(soon.status).toBe(429);
    expect(mails).toHaveLength(1);
    for (let i = 0; i < 4; i++) {
      await env.SIGNUPS_DB!.prepare('UPDATE sign_in_codes SET sent_at = 0').run();
      expect((await sendCode(ctx('/api/auth/code', { json: { email: 'd@example.com' } }))).status).toBe(200);
    }
    await env.SIGNUPS_DB!.prepare('UPDATE sign_in_codes SET sent_at = 0').run();
    expect((await sendCode(ctx('/api/auth/code', { json: { email: 'd@example.com' } }))).status).toBe(429);
  });

  it('limits codes from one place', async () => {
    for (let i = 0; i < 10; i++) expect((await sendCode(ctx('/api/auth/code', { json: { email: `p${i}@example.com` }, ip: '198.51.100.1' }))).status).toBe(200);
    expect((await sendCode(ctx('/api/auth/code', { json: { email: 'p10@example.com' }, ip: '198.51.100.1' }))).status).toBe(429);
  });

  it('says so if the email couldn’t be sent, and lets them try again straight away', async () => {
    resendUp = false;
    expect((await sendCode(ctx('/api/auth/code', { json: { email: 'e@example.com' } }))).status).toBe(502);
    resendUp = true;
    expect((await sendCode(ctx('/api/auth/code', { json: { email: 'e@example.com' } }))).status).toBe(200);
  });

  it('turns away bad addresses, other sites, and is off until set up', async () => {
    expect((await sendCode(ctx('/api/auth/code', { json: { email: 'nope' } }))).status).toBe(400);
    expect((await sendCode(ctx('/api/auth/code', { json: { email: 'f@example.com' }, origin: 'https://evil.example' }))).status).toBe(403);
    env.RESEND_API_KEY = undefined;
    expect((await sendCode(ctx('/api/auth/code', { json: { email: 'f@example.com' } }))).status).toBe(503);
    expect(await (await me(ctx('/api/auth/me', { method: 'GET' }))).json()).toEqual({ ok: true, configured: false, user: null });
  });

  it('makes uniformly random 6-digit codes', () => {
    const seen = new Set(Array.from({ length: 200 }, newCode));
    for (const c of seen) expect(c).toMatch(/^\d{6}$/);
    expect(seen.size).toBeGreaterThan(190);
  });

  it('puts the code in the email and the subject', () => {
    const e = signInCodeEmail('123456', false);
    expect(e.html).toContain('123456');
    expect(e.subject).toBe('Your shroo code: 123456');
  });
});

async function signedIn(email: string): Promise<string> {
  await sendCode(ctx('/api/auth/code', { json: { email } }));
  return cookieOf(await verify(ctx('/api/auth/verify', { json: { email, code: lastCode() } })));
}

describe('sign out and delete', () => {
  it('sign-out ends only this device’s session', async () => {
    const laptop = await signedIn('g@example.com');
    await env.SIGNUPS_DB!.prepare('DELETE FROM sign_in_codes').run();
    const phone = await signedIn('g@example.com');
    const out = await signOut(ctx('/api/auth/sign-out', { cookie: laptop }));
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(((await (await me(ctx('/api/auth/me', { method: 'GET', cookie: laptop }))).json()) as { user: unknown }).user).toBeNull();
    expect(((await (await me(ctx('/api/auth/me', { method: 'GET', cookie: phone }))).json()) as { user: unknown }).user).not.toBeNull();
  });

  it('deleting removes the profile, every session and the wardrobes', async () => {
    const c = await signedIn('h@example.com');
    const db = env.SIGNUPS_DB!;
    const { id } = (await db.prepare('SELECT id FROM users').first<{ id: string }>())!;
    await putAccountData(db, id, 'wardrobe', 0, '{}');
    expect((await deleteAccount(ctx('/api/auth/account', { method: 'DELETE', cookie: c }))).status).toBe(200);
    for (const t of ['users', 'sessions', 'account_data']) expect((await db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())!.n).toBe(0);
    expect((await deleteAccount(ctx('/api/auth/account', { method: 'DELETE', cookie: c }))).status).toBe(401);
  });
});

describe('moving Clerk profiles across', () => {
  const CSV = 'id,first_name,last_name,username,primary_email_address,primary_phone_number\n' + 'user_2abcDEF,,,,Old@Example.com,\n' + '"user_2xyz","Jo, J",,,jo@example.com,\n' + 'junk,,,,nope,\n';

  it('reads Clerk’s export', () => {
    expect(parseClerkExport(CSV)).toEqual([
      { id: 'user_2abcDEF', email: 'old@example.com' },
      { id: 'user_2xyz', email: 'jo@example.com' },
    ]);
    expect(parseClerkExport('a,b\n1,2')).toEqual([]);
  });

  it('keeps the Clerk id, so the saved wardrobe is there at the first sign-in', async () => {
    const db = env.SIGNUPS_DB!;
    await ensureSchema(db);
    await putAccountData(db, 'user_2abcDEF', 'wardrobe', 0, '{"items":[],"userCategories":["Winter"]}');
    expect(await importUsers(db, parseClerkExport(CSV))).toBe(2);
    expect(await importUsers(db, parseClerkExport(CSV))).toBe(0); // safe to run twice

    await sendCode(ctx('/api/auth/code', { json: { email: 'old@example.com' } }));
    expect(mails[0].text).toContain('Your sign-in code'); // known, not new
    const v = await verify(ctx('/api/auth/verify', { json: { email: 'old@example.com', code: lastCode() } }));
    const got = (await (await wardrobeGet(ctx('/api/account/wardrobe', { method: 'GET', cookie: cookieOf(v) }))).json()) as { snapshot: { data: unknown } };
    expect(got.snapshot.data).toEqual({ items: [], userCategories: ['Winter'] });
  });

  it('hands the wardrobe over if they signed in before the move', async () => {
    const db = env.SIGNUPS_DB!;
    await ensureSchema(db);
    await putAccountData(db, 'user_2abcDEF', 'wardrobe', 0, '{"userCategories":["Winter"]}');
    const c = await signedIn('old@example.com');
    await importUsers(db, parseClerkExport(CSV));
    const got = (await (await wardrobeGet(ctx('/api/account/wardrobe', { method: 'GET', cookie: c }))).json()) as { snapshot: { data: unknown } };
    expect(got.snapshot.data).toEqual({ userCategories: ['Winter'] });
  });
});

describe('signing in with just an email', () => {
  it('a new address is signed straight in, no email sent', async () => {
    const res = await start(ctx('/api/auth/start', { json: { email: 'New@Example.com' } }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { signedIn: boolean; isNew: boolean; user: { email: string } };
    expect(body).toMatchObject({ signedIn: true, isNew: true, user: { email: 'new@example.com' } });
    expect(mails).toHaveLength(0);
    const who = (await (await me(ctx('/api/auth/me', { method: 'GET', cookie: cookieOf(res) }))).json()) as { user: { email: string } };
    expect(who.user.email).toBe('new@example.com');
    const row = await env.SIGNUPS_DB!.prepare('SELECT verified FROM users').first<{ verified: number }>();
    expect(row!.verified).toBe(0);
  });

  it('the phone app gets a token instead of a cookie', async () => {
    const res = await start(ctx('/api/auth/start', { json: { email: 'app@example.com' }, app: true }));
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(((await res.json()) as { token: string }).token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('an address already used needs a code, so nobody opens someone else’s wardrobes', async () => {
    await start(ctx('/api/auth/start', { json: { email: 'owner@example.com' } }));
    const again = await start(ctx('/api/auth/start', { json: { email: 'owner@example.com' } }));
    const body = (await again.json()) as { signedIn: boolean; needsCode: boolean };
    expect(body).toEqual({ ok: true, signedIn: false, needsCode: true });
    expect(again.headers.get('set-cookie')).toBeNull();
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toEqual(['owner@example.com']);
    // Asking again straight away doesn't send a second email.
    await start(ctx('/api/auth/start', { json: { email: 'owner@example.com' } }));
    expect(mails).toHaveLength(1);
  });

  it('the real owner’s code signs out whoever got in on the address alone', async () => {
    const db = env.SIGNUPS_DB!;
    const squatter = cookieOf(await start(ctx('/api/auth/start', { json: { email: 'mine@example.com' } })));
    await start(ctx('/api/auth/start', { json: { email: 'mine@example.com' } }));
    const v = await verify(ctx('/api/auth/verify', { json: { email: 'mine@example.com', code: lastCode() } }));
    expect(v.status).toBe(200);
    expect(((await v.json()) as { isNew: boolean }).isNew).toBe(false);
    expect(((await (await me(ctx('/api/auth/me', { method: 'GET', cookie: squatter }))).json()) as { user: unknown }).user).toBeNull();
    expect(((await (await me(ctx('/api/auth/me', { method: 'GET', cookie: cookieOf(v) }))).json()) as { user: unknown }).user).not.toBeNull();
    expect((await db.prepare('SELECT verified FROM users').first<{ verified: number }>())!.verified).toBe(1);

    // Once proven, a later code sign-in on another device leaves the first one signed in.
    await db.prepare('DELETE FROM sign_in_codes').run();
    await start(ctx('/api/auth/start', { json: { email: 'mine@example.com' } }));
    await verify(ctx('/api/auth/verify', { json: { email: 'mine@example.com', code: lastCode() } }));
    expect(((await (await me(ctx('/api/auth/me', { method: 'GET', cookie: cookieOf(v) }))).json()) as { user: unknown }).user).not.toBeNull();
  });

  it('profiles from before this change count as proven', async () => {
    const db = env.SIGNUPS_DB!;
    await ensureSchema(db);
    await db.prepare("INSERT INTO users (id, email, created_at) VALUES ('user_old', 'old@example.com', 1)").run();
    expect((await db.prepare('SELECT verified FROM users').first<{ verified: number }>())!.verified).toBe(1);
  });

  it('limits new profiles from one place, and turns away bad addresses', async () => {
    for (let i = 0; i < 20; i++) expect((await start(ctx('/api/auth/start', { json: { email: `s${i}@example.com` }, ip: '198.51.100.9' }))).status).toBe(200);
    expect((await start(ctx('/api/auth/start', { json: { email: 's20@example.com' }, ip: '198.51.100.9' }))).status).toBe(429);
    expect((await start(ctx('/api/auth/start', { json: { email: 'nope' } }))).status).toBe(400);
    expect((await start(ctx('/api/auth/start', { json: { email: 'x@example.com' }, origin: 'https://evil.example' }))).status).toBe(403);
  });
});
