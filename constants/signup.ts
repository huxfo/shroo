import { Platform } from 'react-native';

import { HONEYPOT_FIELD, isValidEmail } from '@/functions/_lib/forms';

export { isValidEmail };

/**
 * The website's two sign-ups — shoppers joining the email list, and
 * independent shops applying to be listed — and the calls that send them.
 * Kept separate from `constants/auth.ts` (Clerk sign-in): neither is an
 * account, and neither needs a password.
 *
 * Both go to Shroo's own Cloudflare Pages Functions (`functions/api/`), which
 * save to a D1 database and email contact@shroo.uk. On the website that's
 * the same site, so the path is relative; the app calls shroo.uk.
 * `EXPO_PUBLIC_SIGNUP_API_BASE` overrides the host (a preview deploy, say).
 *
 * Every call here resolves to `{ ok, error }` and never throws, with an
 * error that's safe to show as-is. If the database isn't bound yet the
 * server says so plainly and nothing is pretended — this project never shows
 * a fake success state.
 */

const API_BASE = process.env.EXPO_PUBLIC_SIGNUP_API_BASE ?? (Platform.OS === 'web' ? '' : 'https://shroo.uk');

/** Sign-ups are always offered now: the server behind them ships with the site. */
export function signupConfigured(): boolean {
  return true;
}

export type SignupResult = { ok: true } | { ok: false; error: string; field?: string };

async function post(path: string, body: Record<string, unknown>): Promise<SignupResult> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; field?: string } | null;
    if (res.ok && data?.ok) return { ok: true };
    if (data?.error) return { ok: false, error: data.error, field: data.field };
    return { ok: false, error: 'something went wrong on our end, try again in a bit.' };
  } catch {
    return { ok: false, error: 'couldn’t reach the server, check your connection and try again.' };
  }
}

export type SubscriberInput = {
  email: string;
  firstName?: string;
  city?: string;
  consent: boolean;
  source?: string;
  /** The hidden spam-trap box's value (`components/web/Honeypot.tsx`); empty for every real person. */
  trap?: string;
};

/** A shopper joins the email list. Checks the email and consent before touching the network. */
export async function submitSignup(input: SubscriberInput): Promise<SignupResult> {
  const email = input.email.trim();
  if (!isValidEmail(email)) return { ok: false, error: 'that doesn’t look like a valid email, check it and try again.', field: 'email' };
  if (!input.consent) return { ok: false, error: 'tick the box to say you’re happy for us to email you.', field: 'consent' };
  const { trap, ...rest } = input;
  return post('/api/subscribe', { ...rest, email, ...(trap ? { [HONEYPOT_FIELD]: trap } : {}) });
}

/** A shop applies to be listed. The server does the full check; this just sends it. */
export function submitShopApplication(input: Record<string, unknown>, trap = ''): Promise<SignupResult> {
  return post('/api/apply', { ...input, ...(trap ? { [HONEYPOT_FIELD]: trap } : {}) });
}

/** Someone signs up to be in a shroo advert (/models). The server does the full check. */
export function submitModelSignup(input: Record<string, unknown>, trap = ''): Promise<SignupResult> {
  return post('/api/model', { ...input, ...(trap ? { [HONEYPOT_FIELD]: trap } : {}) });
}
