import type { Handler } from '../_lib/cf';
import { isBot } from '../_lib/forms';
import { fail, json, readJsonObject, sameOrigin } from '../_lib/http';
import { addSurveyAnswer, ensureSchema, rateKey, underRateLimit } from '../_lib/store';
import { parseSurveyAnswer } from '../_lib/survey';

/**
 * POST /api/answer — one answer from the question pop-up.
 * Body: { questionId, answer, page? }. Saved anonymously to D1 (`survey_answers`);
 * no email is sent, so a busy day doesn't flood the inbox. Download them from
 * /api/admin/export?list=answers.
 */
export const onRequestPost: Handler = async ({ request, env }) => {
  if (!sameOrigin(request)) return fail(403, 'answer from shroo.uk itself.');
  const db = env.SIGNUPS_DB;
  if (!db) return fail(503, 'answers aren’t switched on yet — nothing was saved.');

  const body = await readJsonObject(request, 4_000);
  if (!body) return fail(400, 'something went wrong sending that — try again.');
  if (isBot(body)) return json({ ok: true });

  const parsed = parseSurveyAnswer(body);
  if (!parsed.ok) return fail(400, parsed.error);

  await ensureSchema(db);
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await underRateLimit(db, await rateKey(ip, 'answer'), 10))) return fail(429, 'thanks — that’s plenty for now.');

  await addSurveyAnswer(db, parsed.value);
  return json({ ok: true });
};
