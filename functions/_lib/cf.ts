/**
 * The few Cloudflare runtime types these functions use, written out here so
 * the app's own typecheck (`npm run typecheck`, which covers every .ts file)
 * passes without pulling `@cloudflare/workers-types` into an Expo project
 * whose global types it would clash with. Shapes follow
 * https://developers.cloudflare.com/d1/worker-api/ and
 * https://developers.cloudflare.com/pages/functions/api-reference/.
 */

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number; last_row_id?: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
  exec(query: string): Promise<unknown>;
}

/** A service binding: another Worker, reached without going over the internet. */
export interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

/** What the sign-up functions expect to find bound in the Pages project's settings. */
export interface Env {
  /** D1 database holding sign-ups. Bound as `SIGNUPS_DB` in Pages → Settings → Bindings. */
  SIGNUPS_DB?: D1Database;
  /** The `shroo-notify` Worker (workers/notify), bound as `NOTIFY`. Optional: without it sign-ups are still saved. */
  NOTIFY?: Fetcher;
  /** Password for the CSV export at /api/admin/export. Set as an encrypted variable. */
  ADMIN_TOKEN?: string;
  /** Resend API key: the pipe that delivers sign-in code emails (functions/_lib/email.ts). Encrypted secret. Without it, sign-in is off. */
  RESEND_API_KEY?: string;
  /** Optional sender, e.g. `shroo <contact@shroo.uk>` (the default). */
  EMAIL_FROM?: string;
  /** Shopify Dev Dashboard → Catalogs API key, for Universal Checkout (one checkout across shops). */
  SHOPIFY_CATALOG_CLIENT_ID?: string;
  /** Its secret. Set as an encrypted variable; never in the code. */
  SHOPIFY_CATALOG_CLIENT_SECRET?: string;
}

export interface Context {
  request: Request;
  env: Env;
  waitUntil(promise: Promise<unknown>): void;
}

export type Handler = (context: Context) => Promise<Response> | Response;
