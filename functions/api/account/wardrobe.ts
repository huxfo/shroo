import type { Context, Handler } from '../../_lib/cf';
import { issuerFromPublishableKey, verifyClerkToken } from '../../_lib/clerkAuth';
import { fail, json, sameOrigin } from '../../_lib/http';
import { deleteAccountData, ensureSchema, getAccountData, putAccountData } from '../../_lib/store';

/**
 * /api/account/wardrobe — a signed-in shopper's wardrobes, so they follow
 * them to any device.
 *   GET    → { ok, snapshot: { rev, updatedAt, data } | null }
 *   PUT    { baseRev, data } → { ok, rev }  (409 if another device saved first)
 *   DELETE → wipes everything kept for this account (account deletion)
 * Every call needs `Authorization: Bearer <Clerk session token>`.
 */

const STORE = 'wardrobe';
/** D1 rows top out around 2 MB; a wardrobe of several hundred pieces is well under this. */
const MAX_BYTES = 1_000_000;

async function signedInUser({ request, env }: Context): Promise<string | Response> {
  const issuer = issuerFromPublishableKey(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);
  if (!issuer || !env.SIGNUPS_DB) return fail(503, 'accounts aren’t switched on yet.');
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return fail(401, 'sign in first.');
  const origin = new URL(request.url).origin;
  try {
    const userId = await verifyClerkToken(token, { issuer, allowedOrigins: [origin, 'https://shroo.uk', 'https://www.shroo.uk'] });
    return userId ?? fail(401, 'sign in again.');
  } catch {
    return fail(503, 'couldn’t check your sign-in just now — try again.');
  }
}

export const onRequestGet: Handler = async (ctx) => {
  const user = await signedInUser(ctx);
  if (user instanceof Response) return user;
  const db = ctx.env.SIGNUPS_DB!;
  await ensureSchema(db);
  return json({ ok: true, snapshot: await getAccountData(db, user, STORE) });
};

export const onRequestPut: Handler = async (ctx) => {
  if (!sameOrigin(ctx.request)) return fail(403, 'save from shroo.uk itself.');
  const user = await signedInUser(ctx);
  if (user instanceof Response) return user;

  const text = await ctx.request.text();
  if (text.length > MAX_BYTES) return fail(413, 'that wardrobe is too big to save — remove a few pieces and try again.');
  let body: { baseRev?: unknown; data?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, 'something went wrong saving that.');
  }
  const baseRev = body.baseRev;
  if (typeof baseRev !== 'number' || !Number.isInteger(baseRev) || baseRev < 0) return fail(400, 'something went wrong saving that.');
  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) return fail(400, 'something went wrong saving that.');

  const db = ctx.env.SIGNUPS_DB!;
  await ensureSchema(db);
  const rev = await putAccountData(db, user, STORE, baseRev, JSON.stringify(body.data));
  if (rev === null) return json({ ok: false, error: 'changed on another device', conflict: true }, 409);
  return json({ ok: true, rev });
};

export const onRequestDelete: Handler = async (ctx) => {
  if (!sameOrigin(ctx.request)) return fail(403, 'delete from shroo.uk itself.');
  const user = await signedInUser(ctx);
  if (user instanceof Response) return user;
  const db = ctx.env.SIGNUPS_DB!;
  await ensureSchema(db);
  await deleteAccountData(db, user);
  return json({ ok: true });
};
