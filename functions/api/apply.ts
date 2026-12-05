import type { Handler } from '../_lib/cf';
import { isBot, parseShopApplication } from '../_lib/forms';
import { fail, json, readJsonObject, sameOrigin } from '../_lib/http';
import { lines, notify } from '../_lib/notify';
import { addShopApplication, ensureSchema, rateKey, underRateLimit } from '../_lib/store';

/**
 * POST /api/apply — an independent shop applies to be listed on Shroo.
 * Saves to D1 (`shop_applications`, status "new"), then emails
 * contact@shroo.uk with the details and the shop's email as reply-to, so
 * replying to the notification answers the shop directly.
 */
export const onRequestPost: Handler = async ({ request, env, waitUntil }) => {
  if (!sameOrigin(request)) return fail(403, 'apply from shroo.uk itself.');
  const db = env.SIGNUPS_DB;
  if (!db) return fail(503, `applications aren’t switched on yet — nothing was saved. email contact@shroo.uk instead.`);

  const body = await readJsonObject(request);
  if (!body) return fail(400, 'something went wrong sending that — try again.');
  if (isBot(body)) return json({ ok: true });

  const parsed = parseShopApplication(body);
  if (!parsed.ok) return fail(400, parsed.error, parsed.field);

  await ensureSchema(db);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await underRateLimit(db, await rateKey(ip, 'apply'), 5))) return fail(429, 'that’s a lot of applications from one place — try again in an hour.');

  const a = parsed.value;
  const id = await addShopApplication(db, a);
  waitUntil(
    notify(env, {
      subject: `Shop application: ${a.shopName} (${a.city})`,
      replyTo: a.email,
      text: `A shop has applied to be listed on Shroo.\n\n${lines([
        ['Shop', a.shopName],
        ['Website', a.website],
        ['Contact', a.contactName],
        ['Email', a.email],
        ['Town or city', a.city],
        ['Sells', a.sells],
        ['Instagram', a.instagram],
        ['On Shopify', a.onShopify],
        ['Price range', a.priceRange],
        ['Sizes', a.sizes.join(', ')],
        ['Physical shop', a.physicalShop],
        ['Anything else', a.notes],
      ])}\n\nThey gave permission to be listed if accepted. Application #${id ?? '?'} is saved with status "new" in the shop_applications table. Reply to this email to answer them.`,
    }),
  );
  return json({ ok: true });
};
