import { loadAdmin, renderAdminPage } from '../../_lib/adminPage';
import type { Handler } from '../../_lib/cf';
import { ensureSchema } from '../../_lib/store';
import { authorised } from './export';

/**
 * GET /api/admin — everything on one page: stats, every email sign-up, every
 * shop application, every pop-up answer, and links. ?days=7|30|90|all (stats only, default 30).
 * Same password box as the stats page and the CSV export: any username, ADMIN_TOKEN as the password.
 */
export const onRequestGet: Handler = async ({ request, env }) => {
  if (!authorised(request.headers.get('authorization'), env.ADMIN_TOKEN)) {
    return new Response('password needed', { status: 401, headers: { 'www-authenticate': 'Basic realm="shroo admin", charset="UTF-8"', 'cache-control': 'no-store' } });
  }
  if (!env.SIGNUPS_DB) return new Response('no database bound', { status: 503 });
  await ensureSchema(env.SIGNUPS_DB);

  const asked = new URL(request.url).searchParams.get('days');
  const days = asked === 'all' ? null : [7, 30, 90].includes(Number(asked)) ? Number(asked) : 30;
  const html = renderAdminPage(await loadAdmin(env.SIGNUPS_DB, days));
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
};
