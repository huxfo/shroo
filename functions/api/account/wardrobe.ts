import type { Context, Handler } from '../../_lib/cf';
import { requireUser } from '../../_lib/auth';
import { fail, json, sameOrigin } from '../../_lib/http';
import { deleteAccountData, ensureSchema, getAccountData, putAccountData } from '../../_lib/store';

/**
 * /api/account/wardrobe — a signed-in shopper's wardrobes, so they follow
 * them to any device.
 *   GET    → { ok, snapshot: { rev, updatedAt, data } | null }
 *   PUT    { baseRev, data } → { ok, rev }  (409 if another device saved first)
 *   DELETE → wipes the saved wardrobes (deleting the whole profile is /api/auth/account)
 * Every call needs a sign-in session (`functions/_lib/auth.ts`): the website's
 * cookie, or `Authorization: Bearer <token>` from the phone app.
 */

const STORE = 'wardrobe';
/** D1 rows top out around 2 MB; a wardrobe of several hundred pieces is well under this. */
const MAX_BYTES = 1_000_000;

async function signedInUser(ctx: Context): Promise<string | Response> {
  const user = await requireUser(ctx);
  return user instanceof Response ? user : user.id;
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
  if (text.length > MAX_BYTES) return fail(413, 'that wardrobe is too big to save, remove a few pieces and try again.');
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
