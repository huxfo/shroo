import type { Handler } from '../../_lib/cf';
import { loadShopStats, loadStats, renderShopPage, renderStatsPage, statsCsv } from '../../_lib/statsPage';
import { ensureSchema } from '../../_lib/store';
import { authorised, csvCell } from './export';

/**
 * GET /api/admin/stats — how well shroo turns visits into clicks to buy.
 *   ?days=7|30|90|all  (default 30)   ?by=day|week   ?shop=<name>   ?format=csv[&list=searches]
 * Same password box as /api/admin/export: any username, ADMIN_TOKEN as the password.
 */
export const onRequestGet: Handler = async ({ request, env }) => {
  if (!authorised(request.headers.get('authorization'), env.ADMIN_TOKEN)) {
    return new Response('password needed', { status: 401, headers: { 'www-authenticate': 'Basic realm="shroo admin", charset="UTF-8"', 'cache-control': 'no-store' } });
  }
  if (!env.SIGNUPS_DB) return new Response('no database bound', { status: 503 });
  await ensureSchema(env.SIGNUPS_DB);

  const q = new URL(request.url).searchParams;
  const asked = q.get('days');
  const days = asked === 'all' ? null : [7, 30, 90].includes(Number(asked)) ? Number(asked) : 30;
  const by = q.get('by') === 'week' ? 'week' : 'day';

  if (q.get('format') === 'csv') {
    const list = q.get('list') === 'searches' ? 'searches' : 'events';
    const rows = await statsCsv(env.SIGNUPS_DB, days, list);
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    return new Response(`﻿${csv}\r\n`, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="shroo-stats-${list}-${new Date().toISOString().slice(0, 10)}.csv"`,
        'cache-control': 'no-store',
      },
    });
  }

  const shop = (q.get('shop') ?? '').trim().slice(0, 120);
  const html = shop
    ? renderShopPage(shop, days, by, await loadShopStats(env.SIGNUPS_DB, shop, days, by))
    : renderStatsPage(await loadStats(env.SIGNUPS_DB, days, by));
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
  });
};
