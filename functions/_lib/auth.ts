import type { Context, D1Database } from './cf';
import { fail } from './http';
import { ensureSchema } from './store';

/**
 * Shroo's own sign-in: an emailed 6-digit code, no passwords, no outside
 * sign-in company. Everything lives in the same D1 database as the rest.
 *
 *   1. POST /api/auth/start  { email }        → a new address is signed straight in (no inbox
 *      trip); an address that already has a profile gets a code instead
 *   2. POST /api/auth/code   { email }        → emails a code (kept hashed, 10 minutes, 5 tries)
 *   3. POST /api/auth/verify { email, code }  → makes the profile if new, starts a session
 *   3. Every later call carries the session: an HttpOnly cookie on the website,
 *      or `Authorization: Bearer <token>` from the phone app.
 *
 * A profile made with just an email is "unverified" until a code is used on it.
 * The code is what proves the address: using one ends every other session on
 * that profile, so whoever typed the address first without owning it is out.
 *
 * Only SHA-256 hashes of codes and session tokens are stored, so a copy of the
 * database can't be used to sign in as anyone.
 */

export const CODE_TTL_MS = 10 * 60 * 1000;
export const CODE_MAX_TRIES = 5;
/** A new code for the same address no sooner than this. */
export const RESEND_GAP_MS = 30 * 1000;
export const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE = '__Host-shroo_session';

export function normaliseEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** A uniformly random 6-digit code (rejection sampling, so no digit is favoured). */
export function newCode(): string {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

const codeHash = (email: string, code: string) => sha256Hex(`code|${email}|${code}`);

function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Seconds to wait before another code can go to this address (0 = now). */
export async function codeWait(db: D1Database, email: string, now = Date.now()): Promise<number> {
  const row = await db.prepare('SELECT sent_at FROM sign_in_codes WHERE email = ?').bind(email).first<{ sent_at: number }>();
  if (!row) return 0;
  const left = row.sent_at + RESEND_GAP_MS - now;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/** Makes and stores a fresh code for this address (replacing any older one), and returns it to be emailed. */
export async function issueCode(db: D1Database, email: string, now = Date.now()): Promise<string> {
  const code = newCode();
  await db
    .prepare(
      `INSERT INTO sign_in_codes (email, code_hash, expires_at, attempts, sent_at) VALUES (?, ?, ?, 0, ?)
       ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = excluded.sent_at`,
    )
    .bind(email, await codeHash(email, code), now + CODE_TTL_MS, now)
    .run();
  return code;
}

/** Forgets a code that never reached the inbox, so the person can ask again straight away. */
export async function dropCode(db: D1Database, email: string): Promise<void> {
  await db.prepare('DELETE FROM sign_in_codes WHERE email = ?').bind(email).run();
}

export type CodeCheck = 'ok' | 'wrong' | 'expired' | 'too-many';

/** Checks a typed code. A right code is used up; each wrong one counts towards the limit. */
export async function checkCode(db: D1Database, email: string, code: string, now = Date.now()): Promise<CodeCheck> {
  const row = await db
    .prepare('SELECT code_hash, expires_at, attempts FROM sign_in_codes WHERE email = ?')
    .bind(email)
    .first<{ code_hash: string; expires_at: number; attempts: number }>();
  if (!row || row.expires_at < now) return 'expired';
  if (row.attempts >= CODE_MAX_TRIES) return 'too-many';
  // Count the try before comparing, so parallel guesses can't slip past the limit.
  const counted = await db.prepare('UPDATE sign_in_codes SET attempts = attempts + 1 WHERE email = ? AND attempts < ?').bind(email, CODE_MAX_TRIES).run();
  if (!counted.meta.changes) return 'too-many';
  if (!/^\d{6}$/.test(code) || !safeEqual(await codeHash(email, code), row.code_hash)) {
    return row.attempts + 1 >= CODE_MAX_TRIES ? 'too-many' : 'wrong';
  }
  await dropCode(db, email);
  return 'ok';
}

export type User = { id: string; email: string };

/** The profile for this address, made now if it's new. */
export async function findOrCreateUser(db: D1Database, email: string, now = Date.now()): Promise<User & { isNew: boolean }> {
  const id = `u_${randomHex(12)}`;
  const made = await db
    .prepare(`INSERT INTO users (id, email, created_at, last_sign_in, source) VALUES (?, ?, ?, ?, 'shroo') ON CONFLICT(email) DO NOTHING`)
    .bind(id, email, now, now)
    .run();
  if (made.meta.changes) return { id, email, isNew: true };
  await db.prepare('UPDATE users SET last_sign_in = ? WHERE email = ?').bind(now, email).run();
  const row = await db.prepare('SELECT id, email FROM users WHERE email = ?').bind(email).first<User>();
  if (!row) throw new Error('user vanished');
  return { ...row, isNew: false };
}

/** A new profile for an address nobody has used yet, signed in without a code. Null if the address is taken. */
export async function createUnverifiedUser(db: D1Database, email: string, now = Date.now()): Promise<User | null> {
  const id = `u_${randomHex(12)}`;
  const made = await db
    .prepare(`INSERT INTO users (id, email, created_at, last_sign_in, source, verified) VALUES (?, ?, ?, ?, 'shroo', 0) ON CONFLICT(email) DO NOTHING`)
    .bind(id, email, now, now)
    .run();
  return made.meta.changes ? { id, email } : null;
}

/**
 * After a right code: the address is proven. If the profile hadn't been,
 * sign out every other device on it (someone may have typed this address
 * without owning it), and mark it proven.
 */
export async function markVerified(db: D1Database, userId: string): Promise<void> {
  const row = await db.prepare('SELECT verified FROM users WHERE id = ?').bind(userId).first<{ verified: number }>();
  if (!row || row.verified) return;
  await db.batch([db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId), db.prepare('UPDATE users SET verified = 1 WHERE id = ?').bind(userId)]);
}

/** Starts a session; the returned token is only ever handed to the device, never stored. */
export async function startSession(db: D1Database, userId: string, now = Date.now()): Promise<string> {
  const token = randomHex(32);
  await db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run();
  await db
    .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), userId, now, now + SESSION_TTL_MS)
    .run();
  return token;
}

export async function endSession(db: D1Database, token: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
}

/** The session token a request carries: the phone app's Bearer header, else the website's cookie. */
export function sessionToken(request: Request): string | null {
  const auth = request.headers.get('authorization') ?? '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim() || null;
  const cookies = request.headers.get('cookie') ?? '';
  for (const part of cookies.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === SESSION_COOKIE) return v.join('=') || null;
  }
  return null;
}

export async function userForToken(db: D1Database, token: string, now = Date.now()): Promise<User | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const row = await db
    .prepare('SELECT u.id AS id, u.email AS email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at >= ?')
    .bind(await sha256Hex(token), now)
    .first<User>();
  return row ?? null;
}

/** Deletes a profile and everything kept for it: sign-in, sessions and saved wardrobes. */
export async function deleteUser(db: D1Database, userId: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM account_data WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
  ]);
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * The answer that signs this device in: the website gets an HttpOnly cookie;
 * the phone app (header `x-shroo-app: 1`) gets the token to keep in secure storage.
 */
export function signedInResponse(request: Request, user: User, token: string, extra: Record<string, unknown> = {}): Response {
  const app = request.headers.get('x-shroo-app') === '1';
  return new Response(JSON.stringify({ ok: true, signedIn: true, user: { id: user.id, email: user.email }, ...extra, ...(app ? { token } : {}) }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(app ? {} : { 'set-cookie': sessionCookie(token) }) },
  });
}

/** Whether sign-in is switched on: a database to keep profiles, and a way to email codes. */
export function accountsConfigured(env: Context['env']): boolean {
  return !!env.SIGNUPS_DB && !!env.RESEND_API_KEY;
}

/** The signed-in user for this request, or a ready-made error response. */
export async function requireUser({ request, env }: Context): Promise<User | Response> {
  const db = env.SIGNUPS_DB;
  if (!db) return fail(503, 'accounts aren’t switched on yet.');
  const token = sessionToken(request);
  if (!token) return fail(401, 'sign in first.');
  await ensureSchema(db);
  return (await userForToken(db, token)) ?? fail(401, 'sign in again.');
}
