/**
 * shroo-notify — a tiny Cloudflare Worker whose only job is to email
 * contact@shroo.uk when someone signs up on shroo.uk.
 *
 * It exists because Cloudflare Pages Functions can't send email themselves;
 * only a Worker can have the "send email" binding. The site's functions
 * (functions/api/subscribe.ts and apply.ts) reach it through a service
 * binding called NOTIFY, never over the internet: `workers_dev = false` in
 * wrangler.toml means it has no public address at all.
 *
 * Plain JavaScript in one file, so it can be pasted straight into the
 * Cloudflare dashboard's editor if that's easier than `wrangler deploy`.
 *
 * Bindings and settings (wrangler.toml, or Worker → Settings in the dashboard):
 *   EMAIL       send email binding
 *   NOTIFY_TO   where notifications go (default contact@shroo.uk), set in the
 *               dashboard. On the free
 *               plan this must be a verified destination address in Email
 *               Routing; if contact@shroo.uk is refused, use the address it
 *               forwards to.
 *   NOTIFY_FROM sender on shroo.uk (default notifications@shroo.uk)
 */
export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('not found', { status: 404 });
    let msg;
    try {
      msg = await request.json();
    } catch {
      return new Response('bad json', { status: 400 });
    }
    if (typeof msg.subject !== 'string' || typeof msg.text !== 'string') return new Response('subject and text needed', { status: 400 });

    try {
      const result = await env.EMAIL.send({
        from: { email: env.NOTIFY_FROM || 'notifications@shroo.uk', name: 'Shroo sign-ups' },
        to: env.NOTIFY_TO || 'contact@shroo.uk',
        subject: msg.subject.slice(0, 200),
        text: msg.text.slice(0, 10000),
        ...(typeof msg.replyTo === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(msg.replyTo) ? { replyTo: msg.replyTo } : {}),
      });
      console.log('sent', result.messageId, 'to', env.NOTIFY_TO || 'contact@shroo.uk');
      return Response.json({ ok: true, messageId: result.messageId });
    } catch (e) {
      // Shows in `npx wrangler tail` and the dashboard's logs, so a failed send says why.
      console.error('send failed', e.code, e.message, 'to', env.NOTIFY_TO || 'contact@shroo.uk');
      return Response.json({ ok: false, code: e.code, error: e.message }, { status: 502 });
    }
  },
};
