import type { Handler } from '../_lib/cf';
import { escapeHtml } from '../_lib/http';
import { ensureSchema, removeSubscriber } from '../_lib/store';

/**
 * /api/unsubscribe?t=<token> — the link at the bottom of every list email.
 *
 * GET shows a page with one button; the POST it sends deletes the address
 * outright (not just flags it). The extra click is there because email
 * scanners open every link in a message, and a GET that deleted would
 * unsubscribe people who never asked to be.
 */
function page(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)} · shroo</title>
<style>body{font:17px/1.5 system-ui,sans-serif;background:#F7F3EC;color:#141210;margin:0;display:grid;place-items:center;min-height:100vh}main{max-width:440px;padding:32px}h1{color:#C8242B;font-size:34px;margin:0 0 12px}button{font:inherit;font-weight:600;background:#C8242B;color:#fff;border:0;border-radius:999px;padding:12px 22px;cursor:pointer}a{color:#C8242B}</style></head>
<body><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );
}

export const onRequestGet: Handler = ({ request }) => {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  return page(
    'unsubscribe',
    `<p>stop getting emails from shroo? we’ll delete your address from our list straight away.</p>
<form method="post" action="/api/unsubscribe?t=${encodeURIComponent(token)}"><button type="submit">yes, unsubscribe me</button></form>`,
  );
};

export const onRequestPost: Handler = async ({ request, env }) => {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  if (!env.SIGNUPS_DB) return page('something went wrong', '<p>we couldn’t reach the list just now. email <a href="mailto:contact@shroo.uk">contact@shroo.uk</a> and we’ll remove you by hand.</p>', 503);
  await ensureSchema(env.SIGNUPS_DB);
  const removed = await removeSubscriber(env.SIGNUPS_DB, token);
  return removed
    ? page('you’re unsubscribed', '<p>your email address has been deleted from the shroo list. sorry to see you go.</p><p><a href="/">back to shroo</a></p>')
    : page('already gone', '<p>that link didn’t match anyone on the list — you may already be unsubscribed. if you’re still getting emails, write to <a href="mailto:contact@shroo.uk">contact@shroo.uk</a>.</p>');
};
