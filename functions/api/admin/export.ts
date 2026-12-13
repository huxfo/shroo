import type { Handler } from '../../_lib/cf';
import { ensureSchema } from '../../_lib/store';

/**
 * GET /api/admin/export?list=subscribers|shops|answers|models — downloads a list as a CSV
 * you can open in Excel or Numbers.
 *
 * Protected by the browser's own password box (HTTP Basic auth): any
 * username, and the `ADMIN_TOKEN` secret set in the Pages project as the
 * password. With no ADMIN_TOKEN set, the export is switched off entirely.
 */
const LISTS = {
  subscribers: {
    table: 'subscribers',
    columns: ['id', 'created_at', 'email', 'first_name', 'city', 'source', 'consent_version', 'consent_text', 'unsubscribe_token'],
  },
  shops: {
    table: 'shop_applications',
    columns: ['id', 'created_at', 'status', 'shop_name', 'website', 'contact_name', 'email', 'city', 'sells', 'instagram', 'on_shopify', 'price_range', 'sizes', 'physical_shop', 'notes', 'consent_version', 'listing_consent_text'],
  },
  models: {
    table: 'model_signups',
    columns: ['id', 'created_at', 'first_name', 'email', 'instagram', 'city', 'consent_version', 'age_confirm_text', 'consent_text'],
  },
  answers: {
    table: 'survey_answers',
    columns: ['id', 'created_at', 'question', 'answer', 'page'],
  },
} as const;

/** Constant-time comparison, so the password can't be guessed one character at a time from response timing. */
function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

export function authorised(header: string | null, token: string | undefined): boolean {
  if (!token || token.length < 16 || !header?.startsWith('Basic ')) return false;
  try {
    const decoded = atob(header.slice(6));
    return safeEqual(decoded.slice(decoded.indexOf(':') + 1), token);
  } catch {
    return false;
  }
}

/** One CSV cell: quoted, with formula-starting characters defused so a spreadsheet never runs a submitted value. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export const onRequestGet: Handler = async ({ request, env }) => {
  if (!authorised(request.headers.get('authorization'), env.ADMIN_TOKEN)) {
    return new Response('password needed', { status: 401, headers: { 'www-authenticate': 'Basic realm="shroo admin", charset="UTF-8"', 'cache-control': 'no-store' } });
  }
  if (!env.SIGNUPS_DB) return new Response('no database bound', { status: 503 });
  const asked = new URL(request.url).searchParams.get('list');
  const list: keyof typeof LISTS = asked === 'shops' || asked === 'answers' || asked === 'models' ? asked : 'subscribers';
  await ensureSchema(env.SIGNUPS_DB);
  const { table, columns } = LISTS[list];
  const { results } = await env.SIGNUPS_DB.prepare(`SELECT ${columns.join(', ')} FROM ${table} ORDER BY id`).all<Record<string, unknown>>();
  // Each subscriber's own unsubscribe link, ready to paste into a mail merge.
  const origin = new URL(request.url).origin;
  const withLinks = list === 'subscribers' ? results.map(({ unsubscribe_token, ...row }) => ({ ...row, unsubscribe_link: `${origin}/api/unsubscribe?t=${unsubscribe_token}` })) : results;
  const header = list === 'subscribers' ? [...columns.filter((c) => c !== 'unsubscribe_token'), 'unsubscribe_link'] : [...columns];
  const csv = [header.map(csvCell).join(','), ...withLinks.map((row) => header.map((col) => csvCell((row as Record<string, unknown>)[col])).join(','))].join('\r\n');
  return new Response(`﻿${csv}\r\n`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="shroo-${list}-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
};
