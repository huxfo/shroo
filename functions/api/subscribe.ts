import type { Handler } from '../_lib/cf';
import { isBot, parseSubscriber } from '../_lib/forms';
import { fail, json, readJsonObject, sameOrigin } from '../_lib/http';
import { lines, notify } from '../_lib/notify';
import { addSubscriber, ensureSchema, rateKey, underRateLimit } from '../_lib/store';

/**
 * POST /api/subscribe — a shopper joins the email list.
 * Body: { email, firstName?, city?, consent: true, source? }.
 * Saves to D1 (`subscribers`), then emails contact@shroo.uk.
 */
export const onRequestPost: Handler = async ({ request, env, waitUntil }) => {
  if (!sameOrigin(request)) return fail(403, 'sign up from shroo.uk itself.');
  const db = env.SIGNUPS_DB;
  if (!db) return fail(503, 'sign-ups aren’t switched on yet — nothing was saved. try again soon.');

  const body = await readJsonObject(request);
  if (!body) return fail(400, 'something went wrong sending that — try again.');
  // Pretend it worked, so a bot learns nothing.
  if (isBot(body)) return json({ ok: true });

  const parsed = parseSubscriber(body);
  if (!parsed.ok) return fail(400, parsed.error, parsed.field);

  await ensureSchema(db);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await underRateLimit(db, await rateKey(ip, 'subscribe'), 5))) return fail(429, 'that’s a lot of sign-ups from one place — try again in an hour.');

  const source = typeof body.source === 'string' ? body.source : '';
  const added = await addSubscriber(db, parsed.value, source);
  if (added) {
    const s = parsed.value;
    waitUntil(
      notify(env, {
        subject: `New Shroo sign-up${s.city ? ` from ${s.city}` : ''}`,
        text: `Someone joined the Shroo email list.\n\n${lines([
          ['Email', s.email],
          ['First name', s.firstName],
          ['City', s.city],
          ['Signed up from', source],
        ])}\n\nConsent wording and time are saved with them in the subscribers table.`,
      }),
    );
  }
  // Same answer whether they were new or already on the list, so nobody can use this to check who's signed up.
  return json({ ok: true });
};
