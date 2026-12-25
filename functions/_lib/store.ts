import type { D1Database } from './cf';
import { STATS_SCHEMA } from './stats';
import type { SurveyAnswer } from './survey';
import { CONSENT_VERSION, SHOP_CONTACT_CONSENT, SHOP_LISTING_CONSENT, SUBSCRIBER_CONSENT, type ShopApplication, type Subscriber } from './forms';

/**
 * Sign-ups live in one D1 database. The tables are created on first use, so
 * setting up only takes creating the database and binding it — no migration
 * step to forget. `schema.sql` beside this file is the same SQL, for anyone
 * who'd rather run it by hand in the D1 console.
 */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    first_name TEXT,
    city TEXT,
    consent_text TEXT NOT NULL,
    consent_version TEXT NOT NULL,
    source TEXT,
    unsubscribe_token TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS shop_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_name TEXT NOT NULL,
    website TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL,
    city TEXT NOT NULL,
    sells TEXT NOT NULL,
    instagram TEXT,
    on_shopify TEXT,
    price_range TEXT,
    sizes TEXT,
    physical_shop TEXT,
    notes TEXT,
    listing_consent_text TEXT NOT NULL,
    contact_consent_text TEXT NOT NULL,
    consent_version TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS survey_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    page TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS submission_log (
    key TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS submission_log_key ON submission_log (key, created_at)`,
  // One row per signed-in shopper per saved store (today only 'wardrobe').
  // `user_id` is the `users` id (older profiles keep the id Clerk gave them).
  `CREATE TABLE IF NOT EXISTS account_data (
    user_id TEXT NOT NULL,
    store TEXT NOT NULL,
    rev INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (user_id, store)
  )`,
  // Shroo's own sign-in (`functions/_lib/auth.ts`): one row per profile.
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at INTEGER NOT NULL,
    last_sign_in INTEGER,
    source TEXT NOT NULL DEFAULT 'shroo'
  )`,
  // The latest sign-in code per email, hashed. Gone once used.
  `CREATE TABLE IF NOT EXISTS sign_in_codes (
    email TEXT PRIMARY KEY COLLATE NOCASE,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER NOT NULL
  )`,
  // Signed-in devices. Only a SHA-256 of each session token is kept.
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
  // "You're listed" emails sent to shops from /api/admin/shop-emails: one row per shop, so none gets two.
  `CREATE TABLE IF NOT EXISTS shop_emails_sent (
    shop_id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    sent_at INTEGER NOT NULL
  )`,
  // Anonymous daily counters for the stats page (`functions/_lib/stats.ts`).
  ...STATS_SCHEMA,
];

/**
 * Columns added after a table first went live. Each fails harmlessly once the
 * column exists, so they simply run every time.
 */
export const MIGRATIONS = [
  // Signed in with just an email (no code yet) = 0. Everyone before this proved their address = 1.
  `ALTER TABLE users ADD COLUMN verified INTEGER NOT NULL DEFAULT 1`,
];

const schemaReady = new WeakMap<D1Database, Promise<unknown>>();

/** Creates the tables once per database per running instance (and tries again next time if it failed). */
export function ensureSchema(db: D1Database): Promise<unknown> {
  let ready = schemaReady.get(db);
  if (!ready) {
    ready = db
      .batch(SCHEMA.map((sql) => db.prepare(sql)))
      .then(() => Promise.all(MIGRATIONS.map((sql) => db.prepare(sql).run().catch(() => {}))))
      .catch((e) => {
      schemaReady.delete(db);
      throw e;
    });
    schemaReady.set(db, ready);
  }
  return ready;
}

/** A random, unguessable token for one-click unsubscribe links. */
export function newToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A hashed key for rate limiting: the visitor's IP is never stored, only a
 * SHA-256 of it mixed with today's date, and rows older than a day are
 * deleted on every check.
 */
export async function rateKey(ip: string, kind: string, now = new Date()): Promise<string> {
  const data = new TextEncoder().encode(`${kind}|${now.toISOString().slice(0, 10)}|${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** True if this key has made fewer than `limit` submissions in the last hour (and logs this one). */
export async function underRateLimit(db: D1Database, key: string, limit: number, nowMs = Date.now()): Promise<boolean> {
  const hourAgo = nowMs - 3_600_000;
  await db.prepare('DELETE FROM submission_log WHERE created_at < ?').bind(nowMs - 86_400_000).run();
  const row = await db.prepare('SELECT COUNT(*) AS n FROM submission_log WHERE key = ? AND created_at >= ?').bind(key, hourAgo).first<{ n: number }>();
  if ((row?.n ?? 0) >= limit) return false;
  await db.prepare('INSERT INTO submission_log (key, created_at) VALUES (?, ?)').bind(key, nowMs).run();
  return true;
}

/** Saves a subscriber. Returns false if the address was already on the list (nothing changes). */
export async function addSubscriber(db: D1Database, s: Subscriber, source: string): Promise<boolean> {
  const res = await db
    .prepare(
      `INSERT INTO subscribers (email, first_name, city, consent_text, consent_version, source, unsubscribe_token)
       VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING`,
    )
    .bind(s.email, s.firstName || null, s.city || null, SUBSCRIBER_CONSENT, CONSENT_VERSION, source.slice(0, 60) || null, newToken())
    .run();
  return (res.meta.changes ?? 0) > 0;
}

export async function addShopApplication(db: D1Database, a: ShopApplication): Promise<number | undefined> {
  const res = await db
    .prepare(
      `INSERT INTO shop_applications
        (shop_name, website, contact_name, email, city, sells, instagram, on_shopify, price_range, sizes, physical_shop, notes,
         listing_consent_text, contact_consent_text, consent_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      a.shopName,
      a.website,
      a.contactName,
      a.email,
      a.city,
      a.sells,
      a.instagram || null,
      a.onShopify,
      a.priceRange || null,
      a.sizes.join(', ') || null,
      a.physicalShop || null,
      a.notes || null,
      SHOP_LISTING_CONSENT,
      SHOP_CONTACT_CONSENT,
      CONSENT_VERSION,
    )
    .run();
  return res.meta.last_row_id;
}

/** Removes a subscriber by their unsubscribe token. Returns whether anyone was removed. */
export async function removeSubscriber(db: D1Database, token: string): Promise<boolean> {
  if (!/^[0-9a-f]{48}$/.test(token)) return false;
  const res = await db.prepare('DELETE FROM subscribers WHERE unsubscribe_token = ?').bind(token).run();
  return (res.meta.changes ?? 0) > 0;
}

/** Saves one answer from the question pop-up. Anonymous: no email, name or IP goes with it. */
export async function addSurveyAnswer(db: D1Database, a: SurveyAnswer): Promise<void> {
  await db.prepare('INSERT INTO survey_answers (question_id, question, answer, page) VALUES (?, ?, ?, ?)').bind(a.questionId, a.question, a.answer, a.page || null).run();
}

// ---------------------------------------------------------------------------
//  Account data (signed-in shoppers' wardrobes)
// ---------------------------------------------------------------------------

export type AccountSnapshot = { rev: number; updatedAt: number; data: unknown };

export async function getAccountData(db: D1Database, userId: string, store: string): Promise<AccountSnapshot | null> {
  const row = await db
    .prepare('SELECT rev, updated_at, data FROM account_data WHERE user_id = ? AND store = ?')
    .bind(userId, store)
    .first<{ rev: number; updated_at: number; data: string }>();
  if (!row) return null;
  return { rev: row.rev, updatedAt: row.updated_at, data: JSON.parse(row.data) };
}

/**
 * Saves a new copy only if nobody else saved since `baseRev` (0 = there was
 * none yet). Returns the new rev, or null when another device got there first:
 * the app then pulls, merges and tries again.
 */
export async function putAccountData(db: D1Database, userId: string, store: string, baseRev: number, data: string, now = Date.now()): Promise<number | null> {
  const next = baseRev + 1;
  const res =
    baseRev === 0
      ? await db
          .prepare('INSERT INTO account_data (user_id, store, rev, updated_at, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, store) DO NOTHING')
          .bind(userId, store, next, now, data)
          .run()
      : await db
          .prepare('UPDATE account_data SET rev = ?, updated_at = ?, data = ? WHERE user_id = ? AND store = ? AND rev = ?')
          .bind(next, now, data, userId, store, baseRev)
          .run();
  return res.meta.changes ? next : null;
}

export async function deleteAccountData(db: D1Database, userId: string): Promise<void> {
  await db.prepare('DELETE FROM account_data WHERE user_id = ?').bind(userId).run();
}
