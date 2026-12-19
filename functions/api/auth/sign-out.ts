import { clearedSessionCookie, endSession, sessionToken } from '../../_lib/auth';
import type { Handler } from '../../_lib/cf';
import { fail, sameOrigin } from '../../_lib/http';
import { ensureSchema } from '../../_lib/store';

/** POST /api/auth/sign-out — ends this device's session (other devices stay signed in). */
export const onRequestPost: Handler = async ({ request, env }) => {
  if (!sameOrigin(request)) return fail(403, 'sign out from shroo.uk itself.');
  const db = env.SIGNUPS_DB;
  const token = sessionToken(request);
  if (db && token) {
    await ensureSchema(db);
    await endSession(db, token);
  }
  return new Response('{"ok":true}', {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': clearedSessionCookie() },
  });
};
