/**
 * @jest-environment node
 *
 * The "you're listed" shop emails: the list matches the shops Shroo shows,
 * the email reads right, and a batch sends each shop once, within the cap.
 */
import { DatabaseSync } from 'node:sqlite';

import { SHOPIFY_STORES } from '@/constants/catalog/live/stores';
import type { D1Database, D1PreparedStatement, Env } from '@/functions/_lib/cf';
import { shopListedEmail } from '@/functions/_lib/email';
import { SHOP_EMAIL_TARGETS } from '@/functions/_lib/shopEmails';
import { ensureSchema } from '@/functions/_lib/store';
import { DAILY_SHOP_EMAIL_CAP, sendBatch } from '@/functions/api/admin/shop-emails';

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

const realFetch = global.fetch;
let mails: { to: string[]; subject: string; from: string; reply_to?: string }[];
let failFor: string | null;

beforeEach(() => {
  mails = [];
  failFor = null;
  global.fetch = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (failFor && body.to[0] === failFor) return new Response('nope', { status: 422 });
    mails.push(body);
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

const env: Env = { RESEND_API_KEY: 're_test' };
const noWait = { wait: async () => {} };

test('every emailed shop is a shop Shroo shows, once each', () => {
  const shown = new Set(SHOPIFY_STORES.map((s) => s.retailerId));
  const ids = SHOP_EMAIL_TARGETS.map((s) => s.id);
  expect(ids.filter((id) => !shown.has(id))).toEqual([]);
  expect(new Set(ids).size).toBe(ids.length);
});

test('the email names the shop, links its page and escapes its name', () => {
  const e = shopListedEmail({ id: 'busby-and-fox', name: 'Busby & Fox' });
  expect(e.subject).toBe('Busby & Fox is on Shroo. Happy to keep you, or take you off');
  expect(e.html).toContain('Hi Busby &amp; Fox team,');
  expect(e.html).toContain('https://shroo.uk/shops/busby-and-fox');
  expect(e.text).toContain('https://shroo.uk/shops/busby-and-fox');
  expect(e.from).toBe('Sam from shroo <contact@shroo.uk>');
  expect(e.replyTo).toBe('contact@shroo.uk');
  expect(e.html).toContain('Google Meet call');
  expect(e.text).toContain('Google Meet call');
});

test('a batch sends each shop once, and a failed one is retried next time', async () => {
  const db = fakeD1();
  await ensureSchema(db);
  const batch1 = SHOP_EMAIL_TARGETS.filter((s) => s.batch === 1);
  failFor = batch1[1].to;
  const first = await sendBatch(env, db, 1, noWait);
  expect(first.sent).toHaveLength(batch1.length - 1);
  expect(first.failed).toEqual([batch1[1].name]);
  expect(mails[0].from).toBe('Sam from shroo <contact@shroo.uk>');
  expect(mails[0].reply_to).toBe('contact@shroo.uk');

  failFor = null;
  mails = [];
  const again = await sendBatch(env, db, 1, noWait);
  expect(again.sent).toEqual([batch1[1].name]);
  expect(mails.map((m) => m.to[0])).toEqual([batch1[1].to]);
});

test('stops at the daily cap and leaves the rest for tomorrow', async () => {
  const db = fakeD1();
  await ensureSchema(db);
  const now = Date.UTC(2026, 11, 19, 12);
  for (let i = 0; i < DAILY_SHOP_EMAIL_CAP - 3; i++) {
    await db.prepare('INSERT INTO shop_emails_sent (shop_id, email, sent_at) VALUES (?, ?, ?)').bind(`x${i}`, 'x@x.uk', now).run();
  }
  const r = await sendBatch(env, db, 2, { ...noWait, now: () => now });
  expect(r.sent).toHaveLength(3);
  expect(r.capped).toBe(SHOP_EMAIL_TARGETS.filter((s) => s.batch === 2).length - 3);
});
