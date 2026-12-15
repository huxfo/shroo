import type { Handler } from '../_lib/cf';
import { readJsonObject, sameOrigin } from '../_lib/http';
import { forgetOldJourneys, isRobot, parseCountId, parseEvents, recordEvents, recordJourney } from '../_lib/stats';
import { ensureSchema, rateKey, underRateLimit } from '../_lib/store';

/**
 * POST /api/event — the site reporting what happened on a page, for the
 * anonymous counters on /api/admin/stats. Body: { events: [{ kind, shop?,
 * valueMinor?, items?, term? }], id?, visit? }. `id` is the counting cookie's
 * random number, sent only by browsers that said yes to it; `visit: true` with
 * no events means "count this page load's visit for this id" (sent once, right
 * after the yes). Always answers 204 quickly: counting must
 * never get in a shopper's way, so any failure is swallowed.
 */
export const onRequestPost: Handler = async ({ request, env, waitUntil }) => {
  const done = new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  const db = env.SIGNUPS_DB;
  if (!db || !sameOrigin(request) || isRobot(request.headers.get('user-agent'))) return done;
  const body = await readJsonObject(request, 6_000).catch(() => null);
  const events = body ? parseEvents(body) : [];
  const id = body ? parseCountId(body.id) : '';
  const extraVisit = Boolean(id) && body?.visit === true;
  if (!events.length && !extraVisit) return done;
  waitUntil(
    (async () => {
      await ensureSchema(db);
      // Stops one browser (or script) inflating the numbers. The IP is only
      // ever kept as a one-day hash, as for the sign-up forms.
      const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
      if (!(await underRateLimit(db, await rateKey(ip, 'event'), 200))) return;
      await recordEvents(db, events);
      if (id) await recordJourney(db, id, events, extraVisit);
      if (Math.random() < 0.01) await forgetOldJourneys(db);
    })().catch(() => {}),
  );
  return done;
};
