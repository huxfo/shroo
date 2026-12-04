/**
 * An optional `ErrorSink` (see `constants/errorReporting.ts`) that posts a
 * minimal, scrubbed report to an HTTPS webhook — not a vendor SDK. Point
 * `EXPO_PUBLIC_ERROR_WEBHOOK_URL` at anything that accepts a JSON POST: a
 * logging service's ingest URL, a small serverless function, a Slack/Make
 * webhook. Unset, this does nothing — same "works with zero required
 * secrets" rule as Clerk (`.env.example`).
 *
 * This is deliberately not a drop-in Sentry integration: Sentry's real
 * ingest endpoint expects its own envelope format and project auth, which
 * needs its SDK to get right, and there's no account here to verify
 * delivery against. A generic webhook is something every field below can
 * actually be checked.
 *
 * What ships, and the reasoning for each field — the brief for this file was
 * "monitoring that avoids collecting fit-profile or other personal data":
 *   - `message`/`name` — the thrown `Error`'s own text. Every call site in
 *     this app constructs errors from fixed, app-authored strings or a
 *     retailer/storage failure reason — never from a user's typed search,
 *     fit measurements, or wardrobe contents (verified by reading every
 *     `reportError` call site; see the code review that added this file).
 *   - `scope`/`detail` — `ErrorContext`'s own fields, already contracted to
 *     be "non-sensitive breadcrumbs... never user content" by
 *     `errorReporting.ts`'s own type.
 *   - `platform`, `at` — device OS and a timestamp. Nothing else: no stack
 *     trace (can embed local file paths), no cookies, no user id or email,
 *     no IP address added deliberately — though the receiving server will
 *     still see the caller's IP at the network level, the same as any HTTP
 *     request to any host; nothing here adds to that.
 */

import { Platform } from 'react-native';

import type { ErrorSink } from './errorReporting';

/** `null` when no webhook is configured — the app runs the same either way. */
export function createErrorWebhookSink(fetchImpl: typeof fetch = fetch): ErrorSink | null {
  // Read fresh on each call, not captured at module load: Expo inlines
  // EXPO_PUBLIC_* vars at build time either way, but reading it here (rather
  // than into a module-level const) is what lets a test toggle it per case.
  const url = process.env.EXPO_PUBLIC_ERROR_WEBHOOK_URL;
  if (!url) return null;
  return (error, context) => {
    const payload = {
      name: error.name,
      message: error.message,
      scope: context.scope,
      detail: context.detail ?? {},
      platform: Platform.OS,
      at: new Date().toISOString(),
    };
    fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {
      /* best-effort, matching reportError's own never-throws/never-blocks contract */
    });
  };
}
