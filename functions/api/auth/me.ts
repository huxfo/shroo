import { accountsConfigured, sessionToken, userForToken } from '../../_lib/auth';
import type { Handler } from '../../_lib/cf';
import { json } from '../../_lib/http';
import { ensureSchema } from '../../_lib/store';

/** GET /api/auth/me → { ok, configured, user: { id, email } | null }. */
export const onRequestGet: Handler = async ({ request, env }) => {
  if (!accountsConfigured(env)) return json({ ok: true, configured: false, user: null });
  const db = env.SIGNUPS_DB!;
  const token = sessionToken(request);
  if (!token) return json({ ok: true, configured: true, user: null });
  await ensureSchema(db);
  return json({ ok: true, configured: true, user: await userForToken(db, token) });
};
