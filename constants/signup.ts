/**
 * The marketing site's email sign-up — collecting an address to tell someone
 * when Shroo's ready, nothing more. Kept separate from `constants/auth.ts`
 * (Clerk sign-in): this isn't an account, isn't tied to one, and doesn't need
 * a password.
 *
 * There's no backend behind this yet, the same honest gap `@clerk/expo`
 * already has in this codebase (`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` — see
 * `.env.example`). `EXPO_PUBLIC_SIGNUP_ENDPOINT` is the endpoint, read once at
 * module scope the same way. Until it's set the landing page shows no form at
 * all (`signupConfigured()` — it never asks for an address it can't keep), and
 * `submitSignup` still refuses plainly if called, rather than pretending the
 * email went anywhere — this project never shows a fake success state.
 */

const SIGNUP_ENDPOINT = process.env.EXPO_PUBLIC_SIGNUP_ENDPOINT;

/** Whether a sign-up endpoint is configured for this build. */
export function signupConfigured(): boolean {
  return !!SIGNUP_ENDPOINT;
}

/** A plain, deliberately permissive check — catches typos, not edge cases. One @, something on each side. */
export function isValidEmail(raw: string): boolean {
  const email = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export type SignupResult = { ok: true } | { ok: false; error: string };

/**
 * POSTs `{ email }` as JSON to `EXPO_PUBLIC_SIGNUP_ENDPOINT`. Never throws —
 * every failure path (no endpoint configured, network error, a non-2xx
 * response) comes back as `{ ok: false, error }` with a message safe to show
 * directly, matching the rest of this app's error-handling convention
 * (`constants/errorReporting.ts`): callers never have to catch, and the UI
 * never has to guess what went wrong.
 */
export async function submitSignup(rawEmail: string): Promise<SignupResult> {
  const email = rawEmail.trim();
  if (!isValidEmail(email)) return { ok: false, error: 'that doesn’t look like a valid email — check it and try again.' };

  if (!SIGNUP_ENDPOINT) {
    return { ok: false, error: 'sign-ups aren’t connected yet on this build — nothing was sent.' };
  }

  try {
    const res = await fetch(SIGNUP_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) return { ok: false, error: 'something went wrong on our end — try again in a bit.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'couldn’t reach the server — check your connection and try again.' };
  }
}
