import { Platform } from 'react-native';

import { HONEYPOT_FIELD } from '@/functions/_lib/forms';
import { SURVEY_QUESTIONS, type SurveyQuestion } from '@/functions/_lib/survey';

/**
 * When the little question pop-up (`components/AskPrompt.tsx`) may show.
 *
 * Sam's rules (9 Dec 2026): three questions, appearing now and then at random,
 * never intrusive. Each question has its own timer, and every time someone
 * closes it with the cross, that question's wait doubles. Once answered, a
 * question never comes back.
 *
 * In practice:
 * - never on someone's first page, nor before they've been on the site a
 *   while (a random 40 seconds to 2 minutes), and at most once per visit;
 * - after any question has shown, nothing else shows for a random 3 to 7 days;
 * - a question someone closed waits 7 days, then 14, 28, 56…;
 * - the shop question goes first; after that the order is random;
 * - the "how's shroo doing?" comment only once someone's been on the site
 *   about 5 minutes that visit;
 * - never on forms, checkout or legal pages, nor while the cookie banner is up.
 *
 * All of this is remembered in this browser only, as a few dates per question.
 */
const KEY = 'shroo:ask';
const DAY = 86_400_000;

/** The shortest and longest time on the site, this visit, before a question may appear. */
export const ASK_AFTER_MS = [40_000, 120_000] as const;
/** The quiet spell after any question has shown, before another may. */
export const GAP_DAYS = [3, 7] as const;
/** How long a closed question waits the first time; it doubles with each close. */
export const CLOSED_WAIT_DAYS = 7;

/** Pages where it never appears: forms, checkout and the legal pages. */
const QUIET_PAGES = ['/checkout', '/join', '/list-your-shop', '/privacy', '/terms', '/cookies', '/contact', '/sign-in', '/sign-up', '/reset-password', '/account'];

export type AskState = {
  /** Nothing shows before this time (ms), whichever question. */
  quietUntil?: number;
  questions: Record<string, { answered?: boolean; closes?: number; waitUntil?: number }>;
};

const empty = (): AskState => ({ questions: {} });
let memory: AskState = empty();

export function readAskState(): AskState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as AskState;
      if (parsed && typeof parsed === 'object' && parsed.questions && typeof parsed.questions === 'object') return parsed;
    }
  } catch {
    // Unreadable or blocked: fall back to this visit's memory.
  }
  return memory;
}

function save(state: AskState): void {
  memory = state;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Kept for this visit only.
  }
}

const between = ([lo, hi]: readonly [number, number], random: () => number) => lo + random() * (hi - lo);

/** A random delay for this visit, so the question doesn't always pop up at the same moment. */
export const visitDelay = (random = Math.random) => between(ASK_AFTER_MS, random);

export function isQuietPage(pathname: string): boolean {
  return QUIET_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * The question that's due now, if any. The shop question first; then any due
 * one, at random. `msOnSite` leaves out a question that needs a longer visit.
 */
export function dueQuestion(state: AskState, now: number, random = Math.random, msOnSite = Infinity): SurveyQuestion | null {
  if (state.quietUntil && now < state.quietUntil) return null;
  const due = (SURVEY_QUESTIONS as readonly SurveyQuestion[]).filter((q) => {
    const st = state.questions[q.id];
    return !st?.answered && !(st?.waitUntil && now < st.waitUntil) && msOnSite >= (q.minMsOnSite ?? 0);
  });
  if (!due.length) return null;
  if (due[0].id === SURVEY_QUESTIONS[0].id && !state.questions[due[0].id]) return due[0];
  return due[Math.floor(random() * due.length)] ?? due[0];
}

/** Whether this moment of this visit suits a question. Pure, so the rules can be tested. */
export function goodMoment(o: { platform: string; shownThisVisit: boolean; pathname: string; pagesSeen: number; msOnSite: number; delayMs: number; otherBannerShowing: boolean }): boolean {
  return o.platform === 'web' && !o.shownThisVisit && !o.otherBannerShowing && !isQuietPage(o.pathname) && o.pagesSeen >= 2 && o.msOnSite >= o.delayMs;
}

/** A question has just appeared: start the quiet spell before any other. */
export function markShown(id: string, now = Date.now(), random = Math.random): void {
  const state = readAskState();
  save({ ...state, quietUntil: now + between(GAP_DAYS, random) * DAY, questions: { ...state.questions, [id]: { ...state.questions[id] } } });
}

/** Closed with the cross: this question waits twice as long as last time. */
export function markClosed(id: string, now = Date.now()): void {
  const state = readAskState();
  const closes = (state.questions[id]?.closes ?? 0) + 1;
  save({ ...state, questions: { ...state.questions, [id]: { ...state.questions[id], closes, waitUntil: now + CLOSED_WAIT_DAYS * 2 ** (closes - 1) * DAY } } });
}

export function markAnswered(id: string): void {
  const state = readAskState();
  save({ ...state, questions: { ...state.questions, [id]: { ...state.questions[id], answered: true } } });
}

/** Test helper: forget everything. */
export function resetAskState(): void {
  memory = empty();
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
  } catch {}
}

const API_BASE = process.env.EXPO_PUBLIC_SIGNUP_API_BASE ?? (Platform.OS === 'web' ? '' : 'https://shroo.uk');

/** Sends one answer. Resolves to `{ ok, error }`, never throws. */
export async function sendAnswer(input: { questionId: string; answer: string; page: string; trap?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const { trap, ...rest } = input;
  try {
    const res = await fetch(`${API_BASE}/api/answer`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...rest, ...(trap ? { [HONEYPOT_FIELD]: trap } : {}) }),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (res.ok && data?.ok) return { ok: true };
    return { ok: false, error: data?.error ?? 'something went wrong on our end — try again in a bit.' };
  } catch {
    return { ok: false, error: 'couldn’t reach the server — check your connection and try again.' };
  }
}
