/**
 * Non-blocking error reporting.
 *
 * Shroo has no crash-reporting backend in this prototype. `reportError` is the
 * one place handled errors are funnelled through, so wiring up Sentry (or
 * similar) later is `setErrorSink(...)` at startup and nothing else.
 *
 * Guarantees:
 *   - never throws (reporting a problem must not create a worse one)
 *   - never blocks (fire-and-forget)
 *   - never shows the user a stack trace or raw message — screens show their own
 *     friendly copy; the details here go to the console in development and to the
 *     sink (if any) in production.
 */

const DEV = typeof __DEV__ !== 'undefined' && __DEV__;

export type ErrorScope =
  | 'route'
  | 'image'
  | 'video'
  | 'catalog'
  | 'shop-checkout'
  | 'external-link'
  | 'auth'
  | 'sync'
  | `storage:${string}`
  | 'unknown';

export type ErrorContext = {
  scope: ErrorScope;
  /** Short, non-sensitive breadcrumbs (ids, counts, flags) — never user content. */
  detail?: Record<string, string | number | boolean | null | undefined>;
  /**
   * 'warning' for something expected to happen now and then that the UI
   * already handles (a shop's photo gone missing) — still sent to the sink,
   * but logged in development as a warning rather than a console error.
   * Defaults to 'error'.
   */
  severity?: 'error' | 'warning';
};

export type ErrorSink = (error: Error, context: ErrorContext) => void;

let sink: ErrorSink | null = null;

/** Install a real reporter (e.g. Sentry). Pass `null` to remove it. */
export function setErrorSink(next: ErrorSink | null): void {
  sink = next;
}

function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (value == null) return new Error('Unknown error');
  try {
    return new Error(typeof value === 'string' ? value : JSON.stringify(value) || String(value));
  } catch {
    return new Error('Unknown error');
  }
}

/** Report a handled error. Safe to call from anywhere, including render. */
export function reportError(value: unknown, context: ErrorContext): void {
  const error = toError(value);
  try {
    if (DEV) {
      // Full detail for the developer only.
      const log = context.severity === 'warning' ? console.warn : console.error;
      log(`[shroo:${context.scope}]`, error, context.detail ?? {});
    }
    sink?.(error, context);
  } catch {
    /* reporting is best-effort — swallow its own failure, nothing else */
  }
}

/**
 * A compact, developer-only description of an error for on-screen dev panels.
 * Returns `null` in production so nothing internal can leak. Never includes a
 * stack trace.
 */
export function devErrorDetail(value: unknown): string | null {
  if (!DEV || value == null) return null;
  const error = toError(value);
  return `${error.name}: ${error.message}`;
}
