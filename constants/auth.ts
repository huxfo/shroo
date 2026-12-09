/**
 * Pure logic for the sign-in second-factor step — kept out of `app/sign-in.tsx`
 * so it's testable without a live Clerk account.
 *
 * Shroo's sign-up only ever sets up a password + email verification, so most
 * accounts never hit `needs_second_factor`. An account *can* still arrive here
 * with 2FA turned on some other way (the Clerk dashboard, a different client) —
 * when that happens, this app should complete the step it reasonably can
 * rather than dead-ending with "not supported".
 *
 * All four second-factor strategies Clerk's `SignInFuture` resource exposes
 * (`totp`, `backup_code`, `email_code`, `phone_code`) resolve with a plain
 * `{ code: string }`, so one text input and one picked strategy covers every
 * case — `email_link` is the only second factor this doesn't handle: it's a
 * tap-the-link-in-your-inbox flow that doesn't fit a single code field, and
 * would need its own deep-link handling to do honestly.
 */

export type SecondFactorStrategy = 'totp' | 'backup_code' | 'email_code' | 'phone_code';

const SUPPORTED_ORDER: SecondFactorStrategy[] = ['totp', 'backup_code', 'email_code', 'phone_code'];

/**
 * Which strategy to use, given what the account supports. `totp` and
 * `backup_code` go first — no "send a code" round trip, since the user
 * already has the authenticator app or saved codes in hand — then the two
 * that need a code sent first.
 */
export function pickSecondFactor(supported: { strategy: string }[]): SecondFactorStrategy | null {
  const available = new Set(supported.map((f) => f.strategy));
  return SUPPORTED_ORDER.find((s) => available.has(s)) ?? null;
}

/** Whether this strategy needs a "send code" call before the user can enter one. */
export function needsSentCode(strategy: SecondFactorStrategy): boolean {
  return strategy === 'email_code' || strategy === 'phone_code';
}

export const SECOND_FACTOR_LABEL: Record<SecondFactorStrategy, string> = {
  totp: 'the 6-digit code from your authenticator app',
  backup_code: 'one of your backup codes',
  email_code: 'the code we emailed you',
  phone_code: 'the code we texted you',
};

/**
 * True when every strategy the account supports is one this screen can't
 * complete (today: only `email_link`). Drives the honest fallback message —
 * naming what's missing rather than a blanket "not supported".
 */
export function unsupportedSecondFactorMessage(supported: { strategy: string }[]): string {
  const names = [...new Set(supported.map((f) => f.strategy))];
  const list = names.length ? names.join(', ') : 'an additional step';
  return `this account needs ${list} to finish signing in, which this app doesn’t support yet — sign in from the web dashboard instead.`;
}

/**
 * Whether it's safe to hand Clerk's `tokenCache` (from `@clerk/expo/token-cache`)
 * to `<ClerkProvider>` on this platform. It isn't on web: that cache is backed
 * by `expo-secure-store`, whose web implementation is a literal empty object
 * (`node_modules/expo-secure-store/build/ExpoSecureStore.web.js` exports
 * `{}`), so every call the cache makes — `getValueWithKeyAsync`,
 * `setValueWithKeyAsync`, `deleteValueWithKeyAsync` — would throw rather than
 * silently no-op.
 *
 * Takes `Platform.OS` as a parameter rather than importing `react-native`
 * directly, so this stays a pure function `app/_layout.tsx` can test against
 * without mounting the real provider tree.
 */
export function webSafeTokenCache<T>(cache: T, platformOS: string): T | undefined {
  return platformOS === 'web' ? undefined : cache;
}

/**
 * The machine-readable code of a Clerk error. A server answer
 * (ClerkAPIResponseError) carries the useful code in `errors[0].code`; its own
 * top-level `code` is just "api_response_error", so look in `errors` first.
 */
export function clerkErrorCode(e: unknown): string | undefined {
  const err = e as { code?: unknown; errors?: { code?: unknown }[] } | null | undefined;
  const first = Array.isArray(err?.errors) ? err.errors[0]?.code : undefined;
  if (typeof first === 'string') return first;
  return typeof err?.code === 'string' ? err.code : undefined;
}

/** A message Clerk itself wrote to be shown to people — never a raw/internal error. */
export function clerkMessage(e: unknown): string {
  const err = e as { longMessage?: string; errors?: { longMessage?: string; message?: string }[] } | null | undefined;
  const first = Array.isArray(err?.errors) ? err.errors[0] : undefined;
  return err?.longMessage || first?.longMessage || first?.message || 'something went wrong. check your email address and try again.';
}

/** Clerk's answer when the email has no profile yet, so the code should make one instead. */
export function isNewEmail(e: unknown): boolean {
  return clerkErrorCode(e) === 'form_identifier_not_found';
}
