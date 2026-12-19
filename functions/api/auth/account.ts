import { clearedSessionCookie, deleteUser, requireUser } from '../../_lib/auth';
import type { Handler } from '../../_lib/cf';
import { fail, sameOrigin } from '../../_lib/http';

/** DELETE /api/auth/account — deletes the signed-in profile, every session and the saved wardrobes. */
export const onRequestDelete: Handler = async (ctx) => {
  if (!sameOrigin(ctx.request)) return fail(403, 'delete from shroo.uk itself.');
  const user = await requireUser(ctx);
  if (user instanceof Response) return user;
  await deleteUser(ctx.env.SIGNUPS_DB!, user.id);
  return new Response('{"ok":true}', {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': clearedSessionCookie() },
  });
};
