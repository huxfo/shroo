/**
 * The Pages Functions end to end, against a real SQLite database standing in
 * for D1 (`node:sqlite`, which speaks the same SQL), with the notify Worker
 * replaced by a recorder.
 */
import { DatabaseSync } from 'node:sqlite';

import type { Context, D1Database, D1PreparedStatement, Env } from '@/functions/_lib/cf';
import { authorised, csvCell, onRequestGet as exportGet } from '@/functions/api/admin/export';
import { onRequestPost as answer } from '@/functions/api/answer';
import { onRequestPost as apply } from '@/functions/api/apply';
import { onRequestPost as model } from '@/functions/api/model';
import { onRequestPost as subscribe } from '@/functions/api/subscribe';
import { onRequestGet as unsubscribeGet, onRequestPost as unsubscribePost } from '@/functions/api/unsubscribe';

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
  return {
    prepare: (sql) => statement(sql),
    batch: async (stmts) => Promise.all(stmts.map((s) => s.run())),
    exec: async (sql) => db.exec(sql),
  };
}

let env: Env;
let sent: { subject: string; text: string; replyTo?: string }[];
let pending: Promise<unknown>[];

beforeEach(() => {
  sent = [];
  pending = [];
  env = {
    SIGNUPS_DB: fakeD1(),
    NOTIFY: { fetch: async (_url, init) => (sent.push(JSON.parse(String(init?.body))), new Response('{"ok":true}')) },
    ADMIN_TOKEN: 'a-long-enough-admin-token',
  };
});

function ctx(url: string, init: RequestInit & { json?: unknown; ip?: string } = {}): Context {
  const headers = new Headers(init.headers);
  if (init.json !== undefined) headers.set('content-type', 'application/json');
  headers.set('cf-connecting-ip', init.ip ?? '203.0.113.7');
  const request = new Request(`https://shroo.uk${url}`, { method: init.method ?? 'GET', headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body });
  return { request, env, waitUntil: (p) => void pending.push(p) };
}

const post = (url: string, json: unknown, extra: RequestInit & { ip?: string } = {}) => ctx(url, { method: 'POST', json, ...extra });

describe('/api/subscribe', () => {
  it('saves a subscriber with the consent wording and emails contact@shroo.uk', async () => {
    const res = await subscribe(post('/api/subscribe', { email: 'Sam@Example.com', firstName: 'Sam', city: 'Manchester', consent: true, source: 'home page' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    await Promise.all(pending);
    const row = await env.SIGNUPS_DB!.prepare('SELECT * FROM subscribers').first<Record<string, string>>();
    expect(row).toMatchObject({ email: 'sam@example.com', first_name: 'Sam', city: 'Manchester', source: 'home page', consent_version: '2026-12-09' });
    expect(row!.consent_text).toMatch(/stop/);
    expect(row!.unsubscribe_token).toMatch(/^[0-9a-f]{48}$/);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe('New Shroo sign-up from Manchester');
    expect(sent[0].text).toContain('sam@example.com');
  });

  it('gives the same answer for a repeat sign-up, without a second row or email', async () => {
    await subscribe(post('/api/subscribe', { email: 'a@b.com', consent: true }));
    const again = await subscribe(post('/api/subscribe', { email: 'A@B.com', consent: true }));
    expect(await again.json()).toEqual({ ok: true });
    await Promise.all(pending);
    expect((await env.SIGNUPS_DB!.prepare('SELECT COUNT(*) AS n FROM subscribers').first<{ n: number }>())!.n).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it('refuses without consent, naming the field', async () => {
    const res = await subscribe(post('/api/subscribe', { email: 'a@b.com' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, field: 'consent' });
  });

  it('pretends to accept a bot that filled the hidden box, and saves nothing', async () => {
    const res = await subscribe(post('/api/subscribe', { email: 'a@b.com', consent: true, leave_this_empty: 'http://x' }));
    expect(await res.json()).toEqual({ ok: true });
    await expect(env.SIGNUPS_DB!.prepare('SELECT COUNT(*) AS n FROM subscribers').first()).rejects.toThrow(); // table never even created
  });

  it('refuses posts from other websites', async () => {
    const res = await subscribe(post('/api/subscribe', { email: 'a@b.com', consent: true }, { headers: { origin: 'https://evil.example' } }));
    expect(res.status).toBe(403);
  });

  it('says plainly when the database isn’t bound yet', async () => {
    env.SIGNUPS_DB = undefined;
    const res = await subscribe(post('/api/subscribe', { email: 'a@b.com', consent: true }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/nothing was saved/);
  });

  it('still saves when there’s no notify Worker bound', async () => {
    env.NOTIFY = undefined;
    const res = await subscribe(post('/api/subscribe', { email: 'a@b.com', consent: true }));
    expect(res.status).toBe(200);
  });

  it('limits one address to five sign-ups an hour', async () => {
    for (let i = 0; i < 5; i++) expect((await subscribe(post('/api/subscribe', { email: `p${i}@b.com`, consent: true }))).status).toBe(200);
    expect((await subscribe(post('/api/subscribe', { email: 'p6@b.com', consent: true }))).status).toBe(429);
    expect((await subscribe(post('/api/subscribe', { email: 'p7@b.com', consent: true }, { ip: '198.51.100.1' }))).status).toBe(200);
  });

  it('never stores the visitor’s IP address', async () => {
    await subscribe(post('/api/subscribe', { email: 'a@b.com', consent: true }));
    const { results } = await env.SIGNUPS_DB!.prepare('SELECT key FROM submission_log').all<{ key: string }>();
    expect(results[0].key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(results)).not.toContain('203.0.113.7');
  });
});

describe('/api/apply', () => {
  const shop = { shopName: 'Yards', website: 'yardsstore.com', contactName: 'Alex', email: 'alex@yardsstore.com', city: 'Manchester', sells: 'menswear', onShopify: 'yes', sizes: ['tall'], listingConsent: true };

  it('saves the application as "new" and emails it with the shop as reply-to', async () => {
    const res = await apply(post('/api/apply', shop));
    expect(res.status).toBe(200);
    await Promise.all(pending);
    const row = await env.SIGNUPS_DB!.prepare('SELECT * FROM shop_applications').first<Record<string, string>>();
    expect(row).toMatchObject({ shop_name: 'Yards', website: 'https://yardsstore.com', status: 'new', sizes: 'tall', on_shopify: 'yes' });
    expect(row!.listing_consent_text).toMatch(/permission to show/);
    expect(sent[0]).toMatchObject({ subject: 'Shop application: Yards (Manchester)', replyTo: 'alex@yardsstore.com' });
    expect(sent[0].text).toContain('Application #1');
  });

  it('refuses without permission to list', async () => {
    const res = await apply(post('/api/apply', { ...shop, listingConsent: false }));
    expect(await res.json()).toMatchObject({ ok: false, field: 'listingConsent' });
  });
});

describe('/api/model', () => {
  const person = { firstName: 'Jo', email: 'Jo@Uni.ac.uk', instagram: 'instagram.com/jo.styles', city: 'Manchester', over18: true, consent: true };

  it('saves the sign-up with both ticks’ wording, and emails it with their email as reply-to', async () => {
    const res = await model(post('/api/model', person));
    expect(res.status).toBe(200);
    await Promise.all(pending);
    const row = await env.SIGNUPS_DB!.prepare('SELECT * FROM model_signups').first<Record<string, string>>();
    expect(row).toMatchObject({ first_name: 'Jo', email: 'jo@uni.ac.uk', instagram: '@jo.styles', city: 'Manchester' });
    expect(row!.age_confirm_text).toMatch(/18 or over/);
    expect(row!.consent_text).toMatch(/deleted at any time/);
    expect(sent[0]).toMatchObject({ subject: 'Model sign-up: Jo (@jo.styles)', replyTo: 'jo@uni.ac.uk' });
  });

  it('updates rather than duplicates when the same email signs up again', async () => {
    await model(post('/api/model', person));
    await model(post('/api/model', { ...person, instagram: '@jo2' }));
    const rows = await env.SIGNUPS_DB!.prepare('SELECT instagram FROM model_signups').all<{ instagram: string }>();
    expect(rows.results).toEqual([{ instagram: '@jo2' }]);
  });

  it('refuses anyone who hasn’t confirmed they’re 18 or over', async () => {
    const res = await model(post('/api/model', { ...person, over18: false }));
    expect(await res.json()).toMatchObject({ ok: false, field: 'over18' });
    expect(await (await model(post('/api/model', { ...person, over18: 'yes' }))).json()).toMatchObject({ ok: false, field: 'over18' });
  });

  it('needs an Instagram and consent', async () => {
    expect(await (await model(post('/api/model', { ...person, instagram: '' }))).json()).toMatchObject({ field: 'instagram' });
    expect(await (await model(post('/api/model', { ...person, consent: false }))).json()).toMatchObject({ field: 'consent' });
  });
});

describe('/api/unsubscribe', () => {
  it('GET only asks; POST deletes the address', async () => {
    await subscribe(post('/api/subscribe', { email: 'a@b.com', consent: true }));
    const { unsubscribe_token: t } = (await env.SIGNUPS_DB!.prepare('SELECT unsubscribe_token FROM subscribers').first<{ unsubscribe_token: string }>())!;

    const page = await unsubscribeGet(ctx(`/api/unsubscribe?t=${t}`));
    expect(await page.text()).toContain('yes, unsubscribe me');
    expect((await env.SIGNUPS_DB!.prepare('SELECT COUNT(*) AS n FROM subscribers').first<{ n: number }>())!.n).toBe(1);

    const done = await unsubscribePost(ctx(`/api/unsubscribe?t=${t}`, { method: 'POST' }));
    expect(await done.text()).toContain('you’re unsubscribed');
    expect((await env.SIGNUPS_DB!.prepare('SELECT COUNT(*) AS n FROM subscribers').first<{ n: number }>())!.n).toBe(0);
  });

  it('escapes whatever is in the link', async () => {
    const page = await unsubscribeGet(ctx('/api/unsubscribe?t="><script>'));
    expect(await page.text()).not.toContain('<script>');
  });
});

describe('/api/admin/export', () => {
  const basic = (pw: string) => ({ authorization: `Basic ${btoa(`sam:${pw}`)}` });

  it('asks for the password, and refuses a wrong one', async () => {
    expect((await exportGet(ctx('/api/admin/export'))).status).toBe(401);
    expect((await exportGet(ctx('/api/admin/export', { headers: basic('wrong') }))).status).toBe(401);
  });

  it('is switched off entirely without an ADMIN_TOKEN', () => {
    expect(authorised(`Basic ${btoa('x:')}`, undefined)).toBe(false);
    expect(authorised(`Basic ${btoa('x:short')}`, 'short')).toBe(false);
  });

  it('downloads subscribers as CSV with each person’s unsubscribe link', async () => {
    await subscribe(post('/api/subscribe', { email: 'a@b.com', firstName: '=HYPERLINK("x")', consent: true }));
    const res = await exportGet(ctx('/api/admin/export?list=subscribers', { headers: basic('a-long-enough-admin-token') }));
    expect(res.headers.get('content-type')).toContain('text/csv');
    const csv = await res.text();
    expect(csv).toContain('"a@b.com"');
    expect(csv).toMatch(/"https:\/\/shroo\.uk\/api\/unsubscribe\?t=[0-9a-f]{48}"/);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).not.toContain('unsubscribe_token');
  });

  it('downloads model sign-ups', async () => {
    await model(post('/api/model', { firstName: 'Jo', email: 'jo@uni.ac.uk', instagram: '@jo', over18: true, consent: true }));
    const csv = await (await exportGet(ctx('/api/admin/export?list=models', { headers: basic('a-long-enough-admin-token') }))).text();
    expect(csv).toContain(`"'@jo"`);
    expect(csv).toContain('age_confirm_text');
  });

  it('csvCell defuses formulas and quotes', () => {
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell('a "b"')).toBe('"a ""b"""');
    expect(csvCell(null)).toBe('""');
  });
});

describe('/api/answer', () => {
  it('saves an anonymous answer with the question wording, and sends no email', async () => {
    const res = await answer(post('/api/answer', { questionId: 'shop-wish', answer: '  Oi Polloi  ', page: '/search' }));
    expect(await res.json()).toEqual({ ok: true });
    await Promise.all(pending);
    const row = await env.SIGNUPS_DB!.prepare('SELECT * FROM survey_answers').first<Record<string, string>>();
    expect(row).toMatchObject({ question_id: 'shop-wish', question: 'what shop would you like to see on shroo?', answer: 'Oi Polloi', page: '/search' });
    expect(sent).toHaveLength(0);
  });

  it('refuses an unknown question or an empty answer', async () => {
    expect((await answer(post('/api/answer', { questionId: 'nope', answer: 'x' }))).status).toBe(400);
    expect((await answer(post('/api/answer', { questionId: 'shop-wish', answer: '   ' }))).status).toBe(400);
    expect((await answer(post('/api/answer', { questionId: 'shop-wish', answer: 'x'.repeat(1001) }))).status).toBe(400);
  });

  it('refuses another site posting', async () => {
    const res = await answer(post('/api/answer', { questionId: 'shop-wish', answer: 'x' }, { headers: { origin: 'https://evil.example' } }));
    expect(res.status).toBe(403);
  });

  it('turns up in the export as its own list', async () => {
    await answer(post('/api/answer', { questionId: 'shop-wish', answer: '=HYPERLINK("x")' }));
    const res = await exportGet(ctx('/api/admin/export?list=answers', { headers: { authorization: `Basic ${btoa('sam:a-long-enough-admin-token')}` } }));
    const csv = await res.text();
    expect(res.headers.get('content-disposition')).toContain('shroo-answers-');
    expect(csv).toContain('"question","answer","page"');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
