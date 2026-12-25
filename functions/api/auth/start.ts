import { accountsConfigured, codeWait, createUnverifiedUser, normaliseEmail, signedInResponse, startSession } from '../../_lib/auth';
import type { Handler } from '../../_lib/cf';
import { fail, json, readJsonObject, sameOrigin } from '../../_lib/http';
import { ensureSchema, rateKey, underRateLimit } from '../../_lib/store';
import { sendSignInCode } from './code';

/**
 * POST /api/auth/start { email } — the one step most people ever see.
 *   - A new address: a profile is made and this device is signed in at once,
 *     no inbox trip. → { ok, signedIn: true, user }
 *   - An address that already has a profile: a code is emailed, because only
 *     the owner should open its wardrobes. → { ok, signedIn: false, needsCode: true }
 */
export const onRequestPost: Handler = async ({ request, env }) => {
  if (!sameOrigin(request)) return fail(403, 'sign in from shroo.uk itself.');
  if (!accountsConfigured(env)) return fail(503, 'sign-in isn’t switched on yet.');
  const db = env.SIGNUPS_DB!;

  const body = await readJsonObject(request);
  const email = normaliseEmail(body?.email);
  if (!email) return fail(400, 'enter your email address.', 'email');

  await ensureSchema(db);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await underRateLimit(db, await rateKey(ip, 'auth-start-ip'), 20))) return fail(429, 'that’s a lot of sign-ins from one place, try again in an hour.');

  const user = await createUnverifiedUser(db, email);
  if (user) return signedInResponse(request, user, await startSession(db, user.id), { isNew: true });

  // Already has a profile. A code sent moments ago is still on its way: don't send another.
  if (!(await codeWait(db, email))) {
    const failed = await sendSignInCode(env, db, email, request);
    if (failed) return failed;
  }
  return json({ ok: true, signedIn: false, needsCode: true });
};
