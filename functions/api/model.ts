import type { Handler } from '../_lib/cf';
import { isBot, parseModelSignup } from '../_lib/forms';
import { fail, json, readJsonObject, sameOrigin } from '../_lib/http';
import { lines, notify } from '../_lib/notify';
import { addModelSignup, ensureSchema, rateKey, underRateLimit } from '../_lib/store';

/**
 * POST /api/model — someone would like to be in a shroo advert. Saves to D1
 * (`model_signups`, one row per email) and emails contact@shroo.uk with their
 * Instagram, with their email as reply-to so replying reaches them directly.
 */
export const onRequestPost: Handler = async ({ request, env, waitUntil }) => {
  if (!sameOrigin(request)) return fail(403, 'sign up from shroo.uk itself.');
  const db = env.SIGNUPS_DB;
  if (!db) return fail(503, `sign-ups aren’t switched on yet, nothing was saved. email contact@shroo.uk instead.`);

  const body = await readJsonObject(request);
  if (!body) return fail(400, 'something went wrong sending that, try again.');
  if (isBot(body)) return json({ ok: true });

  const parsed = parseModelSignup(body);
  if (!parsed.ok) return fail(400, parsed.error, parsed.field);

  await ensureSchema(db);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await underRateLimit(db, await rateKey(ip, 'model'), 5))) return fail(429, 'that’s a lot of sign-ups from one place, try again in an hour.');

  const m = parsed.value;
  await addModelSignup(db, m);
  waitUntil(
    notify(env, {
      subject: `Model sign-up: ${m.firstName} (${m.instagram})`,
      replyTo: m.email,
      text: `Someone would like to be in a shroo advert.\n\n${lines([
        ['First name', m.firstName],
        ['Email', m.email],
        ['Instagram', `${m.instagram} (https://instagram.com/${m.instagram.slice(1)})`],
        ['Town or city', m.city],
      ])}\n\nThey confirmed they're 18 or over and agreed to be contacted. Saved in the model_signups table. Reply to this email to answer them.`,
    }),
  );
  return json({ ok: true });
};
