import { useSyncExternalStore } from 'react';

import { isQuietPage } from '@/constants/survey';

/**
 * The sign-in prompt shown once when someone first arrives
 * (`components/WelcomePrompt.tsx`).
 *
 * Sam's rules (13 Dec 2026): a card in the middle of the screen asking people
 * to sign in, one short line on why (wardrobes), and a "view as guest" button
 * at the bottom so it never blocks anyone. Shown once per visitor, never to
 * someone signed in, and never on forms, checkout or legal pages (it waits
 * for the first ordinary page instead). Whatever they pick is remembered in
 * this browser.
 *
 * It also has an unticked box for joining the email list (Sam's card, 13 Dec
 * 2026). Signing in alone never adds anyone to the list: only that box does,
 * and only once they're signed in (`app/sign-in.tsx`).
 */
const KEY = 'shroo:welcome';

/**
 * Not the moment they land (Sam, 13 Dec 2026; lengthened 14 Dec): it waits until they've had a
 * look round, either this long on the site or this many clicks, whichever
 * comes first.
 */
export const WELCOME_AFTER_MS = 45_000;
export const WELCOME_AFTER_CLICKS = 6;

/** Whether they've looked round long enough for the card. Pure, for tests. */
export function lookedRound(o: { msOnSite: number; clicks: number }): boolean {
  return o.msOnSite >= WELCOME_AFTER_MS || o.clicks >= WELCOME_AFTER_CLICKS;
}

// Once it has shown, the question card stays away for the rest of the visit.
let shownThisVisit = false;
export function welcomeShownThisVisit(): boolean {
  return shownThisVisit;
}
let memorySeen = false;

export function welcomeSeen(): boolean {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) return true;
  } catch {
    // Storage blocked: fall back to this visit.
  }
  return memorySeen;
}

/** Never show it again in this browser, whichever button was pressed. */
export function markWelcomeSeen(choice: 'sign-in' | 'guest'): void {
  memorySeen = true;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, choice);
  } catch {
    // Remembered for this visit only.
  }
}

/** Whether this is a moment the prompt may appear. Pure, for tests. */
export function shouldShowWelcome(o: { platform: string; configured: boolean; status: 'loading' | 'anonymous' | 'authenticated'; pathname: string; seen: boolean }): boolean {
  return o.platform === 'web' && o.configured && o.status === 'anonymous' && !o.seen && !isQuietPage(o.pathname);
}

// While the prompt is open, the cookie banner and the question card wait, so
// only one thing ever asks something of the visitor at a time.
let open = false;
const listeners = new Set<() => void>();

export function setWelcomeOpen(next: boolean): void {
  if (next) shownThisVisit = true;
  if (open === next) return;
  open = next;
  listeners.forEach((l) => l());
}

export function welcomeOpen(): boolean {
  return open;
}

export function useWelcomeOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => false,
  );
}

/**
 * What was typed in the prompt, handed to the sign-in page so it can send the
 * code straight away. Kept in memory only, and taken once.
 */
/** `codeSent`: the prompt already found this email has a profile and a code is on its way. */
export type PendingSignIn = { email: string; joinEmails: boolean; codeSent?: boolean };
let pending: PendingSignIn | null = null;

export function setPendingSignIn(p: PendingSignIn): void {
  pending = p;
}

export function peekPendingSignIn(): PendingSignIn | null {
  return pending;
}

export function takePendingSignIn(): PendingSignIn | null {
  const p = pending;
  pending = null;
  return p;
}
