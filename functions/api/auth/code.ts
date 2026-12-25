import { accountsConfigured, codeWait, dropCode, issueCode, normaliseEmail } from '../../_lib/auth';
import type { D1Database, Env, Handler } from '../../_lib/cf';
import { sendEmail, signInCodeEmail } from '../../_lib/email';
import { fail, json, readJsonObject, sameOrigin } from '../../_lib/http';
import { ensureSchema, rateKey, underRateLimit } from '../../_lib/store';

/**
 * POST /api/auth/code { email } — emails a 6-digit sign-in code. The same code
 * makes a profile if the address is new. Answers the same either way, so the
 * page never reveals who has a profile.
 */
export const onRequestPost: Handler = async ({ request, env }) => {
  if (!sameOrigin(request)) return fail(403, 'sign in from shroo.uk itself.');
  if (!accountsConfigured(env)) return fail(503, 'sign-in isn’t switched on yet.');
  const db = env.SIGNUPS_DB!;

  const body = await readJsonObject(request);
  const email = normaliseEmail(body?.email);
  if (!email) return fail(400, 'enter your email address.', 'email');

  await ensureSchema(db);
  return (await sendSignInCode(env, db, email, request)) ?? json({ ok: true });
};

/** Emails a code to this address, or returns why not (too soon, too many, couldn't send). */
export async function sendSignInCode(env: Env, db: D1Database, email: string, request: Request): Promise<Response | null> {
  const wait = await codeWait(db, email);
  if (wait) return fail(429, `we just sent a code. you can ask for another in ${wait} seconds.`);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await underRateLimit(db, await rateKey(ip, 'auth-code-ip'), 10))) return fail(429, 'that’s a lot of codes from one place, try again in an hour.');
  if (!(await underRateLimit(db, await rateKey(email, 'auth-code-email'), 5))) return fail(429, 'that’s a lot of codes for one address, try again in an hour.');

  const known = await db.prepare('SELECT 1 AS x FROM users WHERE email = ?').bind(email).first();
  const code = await issueCode(db, email);
  const sent = await sendEmail(env, { to: email, ...signInCodeEmail(code, !known) });
  if (!sent) {
    await dropCode(db, email);
    return fail(502, 'we couldn’t send the code just now, try again in a minute.');
  }
  return null;
}
