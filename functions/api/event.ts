import type { Handler } from '../_lib/cf';
import { readJsonObject, sameOrigin } from '../_lib/http';
import { isRobot, parseEvents, recordEvents } from '../_lib/stats';
import { ensureSchema, rateKey, underRateLimit } from '../_lib/store';

/**
 * POST /api/event — the site reporting what happened on a page, for the
 * anonymous counters on /api/admin/stats. Body: { events: [{ kind, shop?,
 * valueMinor?, items?, term? }] }. Always answers 204 quickly: counting must
 * never get in a shopper's way, so any failure is swallowed.
 */
export const onRequestPost: Handler = async ({ request, env, waitUntil }) => {
  const done = new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  const db = env.SIGNUPS_DB;
  if (!db || !sameOrigin(request) || isRobot(request.headers.get('user-agent'))) return done;
  const body = await readJsonObject(request, 6_000).catch(() => null);
  const events = body ? parseEvents(body) : [];
  if (!events.length) return done;
  waitUntil(
    (async () => {
      await ensureSchema(db);
      // Stops one browser (or script) inflating the numbers. The IP is only
      // ever kept as a one-day hash, as for the sign-up forms.
      const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
      if (!(await underRateLimit(db, await rateKey(ip, 'event'), 200))) return;
      await recordEvents(db, events);
    })().catch(() => {}),
  );
  return done;
};
