/**
 * The questions the little pop-up asks (`components/AskPrompt.tsx`), and the
 * check the server applies to an answer. Pure TypeScript, shared by the
 * website and `functions/api/answer.ts`, so the wording saved next to each
 * answer is exactly the wording the shopper saw.
 *
 * Sam's rules (9 Dec 2026): three questions, shown now and then at random
 * (`constants/survey.ts` has the timing). To change or add a question, edit this list: give a new question a new id, and never
 * reuse an old id for different words.
 */
export const SURVEY_QUESTIONS = [
  { id: 'shop-wish', text: 'what shop would you like to see on shroo?', placeholder: 'a shop you love' },
  { id: 'cant-find', text: 'anything you couldn’t find today?', placeholder: 'tell us what you were after' },
  // Sam, 9 Dec 2026: the "how's it going" comment, only after about 5 minutes
  // on the site, with room to write more. Replaced "what would make shroo better?".
  // Just the box, no heading (Sam, 9 Dec 2026); `text` is what's saved with each answer.
  { id: 'thoughts', text: 'tell us what you think, it’s anonymous', placeholder: 'tell us what you think, it’s anonymous', long: true, boxOnly: true, minMsOnSite: 300_000 },
] as const satisfies readonly { id: string; text: string; placeholder: string; long?: boolean; boxOnly?: boolean; minMsOnSite?: number }[];

export type SurveyQuestion = { id: string; text: string; placeholder: string; long?: boolean; boxOnly?: boolean; minMsOnSite?: number };

/** Questions no longer asked, still accepted for a while from pages opened before the change. */
const RETIRED: SurveyQuestion[] = [{ id: 'better', text: 'what would make shroo better?', placeholder: '' }];

export const MAX_ANSWER = 1000;

export type SurveyAnswer = { questionId: string; question: string; answer: string; page: string };

/** Checks a posted answer: a known question, and a short, non-empty reply. */
export function parseSurveyAnswer(body: Record<string, unknown>): { ok: true; value: SurveyAnswer } | { ok: false; error: string } {
  const q = [...SURVEY_QUESTIONS, ...RETIRED].find((x) => x.id === body.questionId);
  if (!q) return { ok: false, error: 'that question isn’t one we ask any more.' };
  const answer = typeof body.answer === 'string' ? body.answer.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim() : '';
  if (!answer) return { ok: false, error: 'type an answer first.' };
  if (answer.length > MAX_ANSWER) return { ok: false, error: `keep it under ${MAX_ANSWER} characters.` };
  const page = typeof body.page === 'string' && body.page.startsWith('/') ? body.page.slice(0, 120) : '';
  return { ok: true, value: { questionId: q.id, question: q.text, answer, page } };
}
