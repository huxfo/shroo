import { accountsConfigured, checkCode, findOrCreateUser, normaliseEmail, sessionCookie, startSession } from '../../_lib/auth';
import type { Handler } from '../../_lib/cf';
import { fail, readJsonObject, sameOrigin } from '../../_lib/http';
import { ensureSchema, rateKey, underRateLimit } from '../../_lib/store';

/**
 * POST /api/auth/verify { email, code } — checks the code, makes the profile
 * if it's new, and signs this device in. The website gets an HttpOnly cookie;
 * the phone app (header `x-shroo-app: 1`) gets the token in the answer to keep
 * in its secure storage.
 */
const MESSAGES = {
  wrong: 'that code isn’t right, check it and try again.',
  expired: 'that code has run out, ask for a new one.',
  'too-many': 'too many wrong tries, ask for a new code.',
} as const;

export const onRequestPost: Handler = async ({ request, env }) => {
  if (!sameOrigin(request)) return fail(403, 'sign in from shroo.uk itself.');
  if (!accountsConfigured(env)) return fail(503, 'sign-in isn’t switched on yet.');
  const db = env.SIGNUPS_DB!;

  const body = await readJsonObject(request);
  const email = normaliseEmail(body?.email);
  const code = typeof body?.code === 'string' ? body.code.replace(/\s/g, '') : '';
  if (!email || !code) return fail(400, 'enter the code we emailed you.', 'code');

  await ensureSchema(db);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await underRateLimit(db, await rateKey(ip, 'auth-verify-ip'), 30))) return fail(429, 'too many tries from one place, try again in an hour.');

  const result = await checkCode(db, email, code);
  if (result !== 'ok') return fail(result === 'wrong' ? 400 : 410, MESSAGES[result], 'code');

  const user = await findOrCreateUser(db, email);
  const token = await startSession(db, user.id);
  const app = request.headers.get('x-shroo-app') === '1';
  return new Response(JSON.stringify({ ok: true, user: { id: user.id, email: user.email }, isNew: user.isNew, ...(app ? { token } : {}) }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(app ? {} : { 'set-cookie': sessionCookie(token) }) },
  });
};
