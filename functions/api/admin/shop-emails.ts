import type { D1Database, Env, Handler } from '../../_lib/cf';
import { sendEmail, shopListedEmail } from '../../_lib/email';
import { escapeHtml, sameOrigin } from '../../_lib/http';
import { SHOP_EMAIL_BATCHES, SHOP_EMAIL_TARGETS, type ShopEmailTarget } from '../../_lib/shopEmails';
import { ensureSchema } from '../../_lib/store';
import { authorised } from './export';

/**
 * /api/admin/shop-emails — sends the "you're listed" email to the shops on
 * Shroo, through Resend, one batch at a time. Each shop is emailed once at
 * most: a sent shop is recorded and skipped by every later batch. Preview any
 * email, or send one test to yourself, before a batch goes.
 * Same password box as the rest of /api/admin.
 */

/** Resend's free plan allows 100 emails a day; keep some for sign-in codes. */
export const DAILY_SHOP_EMAIL_CAP = 80;
/** Resend allows 2 requests a second. */
const GAP_MS = 600;

type SentRow = { shop_id: string; sent_at: number };

async function sentRows(db: D1Database): Promise<Map<string, number>> {
  const r = await db.prepare('SELECT shop_id, sent_at FROM shop_emails_sent').all<SentRow>();
  return new Map(r.results.map((x) => [x.shop_id, x.sent_at]));
}

function sentToday(sent: Map<string, number>, now: number): number {
  const day = new Date(now).toISOString().slice(0, 10);
  let n = 0;
  for (const t of sent.values()) if (new Date(t).toISOString().slice(0, 10) === day) n++;
  return n;
}

/** Sends every not-yet-sent email in a batch, stopping at the daily cap. */
export async function sendBatch(
  env: Env,
  db: D1Database,
  batch: number,
  opts: { now?: () => number; wait?: (ms: number) => Promise<void> } = {},
): Promise<{ sent: string[]; failed: string[]; capped: number }> {
  const now = opts.now ?? Date.now;
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const sent = await sentRows(db);
  const todo = SHOP_EMAIL_TARGETS.filter((s) => s.batch === batch && !sent.has(s.id));
  const room = Math.max(0, DAILY_SHOP_EMAIL_CAP - sentToday(sent, now()));
  const result = { sent: [] as string[], failed: [] as string[], capped: Math.max(0, todo.length - room) };
  for (const [i, shop] of todo.slice(0, room).entries()) {
    if (i) await wait(GAP_MS);
    const ok = await sendEmail(env, { to: shop.to, ...shopListedEmail(shop) });
    if (ok) {
      await db.prepare('INSERT INTO shop_emails_sent (shop_id, email, sent_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(shop.id, shop.to, now()).run();
      result.sent.push(shop.name);
    } else result.failed.push(shop.name);
  }
  return result;
}

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src https://shroo.uk; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-security-policy': CSP };

const page = (body: string) =>
  new Response(
    `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>email the shops</title>
<style>body{font-family:Helvetica,Arial,sans-serif;background:#F4F1EC;color:#1E1B18;max-width:760px;margin:40px auto;padding:0 20px}table{border-collapse:collapse;width:100%;font-size:14px}td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #e2ddd5}button{background:#C8242B;color:#fff;border:0;border-radius:999px;padding:11px 20px;font-weight:bold;font-size:15px;cursor:pointer}input{font-size:15px;padding:9px;border:1px solid #ccc;border-radius:8px;width:260px}a{color:#C8242B}.note{background:#fff;border-radius:12px;padding:14px 18px;margin:16px 0}.sent{color:#2e7d32}.muted{color:#7E7870}</style></head>
<body><h1>email the shops</h1>${body}<p><a href="/api/admin">back to admin</a></p></body></html>`,
    { headers },
  );

const needPassword = () =>
  new Response('password needed', { status: 401, headers: { 'www-authenticate': 'Basic realm="shroo admin", charset="UTF-8"', 'cache-control': 'no-store' } });

function overview(sent: Map<string, number>, now: number, message = ''): string {
  const when = (t: number) => new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const parts = [message ? `<div class="note">${message}</div>` : ''];
  parts.push(
    `<p>The "you're listed" email, from <b>Sam from shroo &lt;contact@shroo.uk&gt;</b>. Replies go to contact@shroo.uk. Each shop is emailed once at most. Sent today: ${sentToday(sent, now)} of ${DAILY_SHOP_EMAIL_CAP} (Resend's free plan allows 100 a day, the rest is kept for sign-in codes).</p>`,
    `<form method="post" class="note"><b>Send one test to yourself first</b><br><span class="muted">Goes to the address you type, with "[test]" in the subject. Doesn't count as sent to the shop.</span><br><br>
<input type="hidden" name="action" value="test"><input type="email" name="to" placeholder="your email" required> <button type="submit">send test</button></form>`,
  );
  for (const [b, label] of Object.entries(SHOP_EMAIL_BATCHES)) {
    const shops = SHOP_EMAIL_TARGETS.filter((s) => s.batch === Number(b));
    const left = shops.filter((s) => !sent.has(s.id)).length;
    const rows = shops
      .map(
        (s: ShopEmailTarget) =>
          `<tr><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.to)}</td><td>${sent.has(s.id) ? `<span class="sent">sent ${when(sent.get(s.id)!)}</span>` : 'not sent'}</td><td><a href="?preview=${encodeURIComponent(s.id)}" target="_blank" rel="noopener">preview</a></td></tr>`,
      )
      .join('');
    parts.push(
      `<h2>batch ${b}: ${escapeHtml(label)} (${shops.length})</h2><table><tr><th>shop</th><th>to</th><th></th><th></th></tr>${rows}</table>`,
      left
        ? `<form method="post" style="margin:14px 0 28px"><input type="hidden" name="action" value="batch"><input type="hidden" name="batch" value="${b}"><button type="submit">send batch ${b} (${left} email${left === 1 ? '' : 's'})</button></form>`
        : '<p class="sent" style="margin-bottom:28px">all sent</p>',
    );
  }
  return parts.join('');
}

export const onRequestGet: Handler = async ({ request, env }) => {
  if (!authorised(request.headers.get('authorization'), env.ADMIN_TOKEN)) return needPassword();
  const preview = new URL(request.url).searchParams.get('preview');
  if (preview) {
    const shop = SHOP_EMAIL_TARGETS.find((s) => s.id === preview);
    if (!shop) return new Response('no such shop', { status: 404 });
    const e = shopListedEmail(shop);
    return new Response(e.html.replace('<body style="', `<body style="padding-top:0;`).replace('<table role="presentation" width="100%"', `<p style="font:13px Helvetica,Arial,sans-serif;color:#7E7870;text-align:center;margin:16px">To: ${escapeHtml(shop.to)} · Subject: ${escapeHtml(e.subject)}</p><table role="presentation" width="100%"`), { headers });
  }
  if (!env.SIGNUPS_DB) return new Response('no database bound', { status: 503 });
  await ensureSchema(env.SIGNUPS_DB);
  return page(overview(await sentRows(env.SIGNUPS_DB), Date.now()));
};

export const onRequestPost: Handler = async ({ request, env }) => {
  if (!authorised(request.headers.get('authorization'), env.ADMIN_TOKEN)) return needPassword();
  if (!sameOrigin(request)) return new Response('forbidden', { status: 403 });
  if (!env.SIGNUPS_DB) return new Response('no database bound', { status: 503 });
  if (!env.RESEND_API_KEY) return page('<p><b>Resend isn\'t set up</b> (no RESEND_API_KEY), so nothing can be sent.</p>');
  await ensureSchema(env.SIGNUPS_DB);
  const form = new URLSearchParams(await request.text());
  let message: string;
  if (form.get('action') === 'test') {
    const to = (form.get('to') ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) message = '<b>That email address doesn\'t look right.</b>';
    else {
      const e = shopListedEmail(SHOP_EMAIL_TARGETS[0]);
      const ok = await sendEmail(env, { to, ...e, subject: `[test] ${e.subject}` });
      message = ok ? `<b>Test sent to ${escapeHtml(to)}.</b> Check it looks right (and isn't in spam) before sending a batch.` : '<b>The test didn\'t send.</b> Resend refused it: check the Resend dashboard.';
    }
  } else {
    const batch = Number(form.get('batch'));
    if (!(batch in SHOP_EMAIL_BATCHES)) message = '<b>No such batch.</b>';
    else {
      const r = await sendBatch(env, env.SIGNUPS_DB, batch);
      message = `<b>Batch ${batch}: sent ${r.sent.length}.</b>` +
        (r.failed.length ? ` Didn't send: ${escapeHtml(r.failed.join(', '))} (press the button again to retry them).` : '') +
        (r.capped ? ` ${r.capped} left for tomorrow: that's today's limit reached.` : '');
    }
  }
  return page(overview(await sentRows(env.SIGNUPS_DB), Date.now(), message));
};
