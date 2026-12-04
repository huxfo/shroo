/**
 * Server configuration, read once from the environment (`server/.env`, loaded
 * by `tsx --env-file`). Secrets live only here — never in the app, never in
 * an EXPO_PUBLIC_ variable.
 */

const DEFAULT_ORIGINS = ['https://shroo.uk', 'https://www.shroo.uk', 'http://localhost:8081'];

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a non-negative number, got "${raw}"`);
  return n;
}

export type Config = {
  databaseUrl: string | undefined;
  port: number;
  ingestIntervalHours: number;
  ingestPageDelayMs: number;
  ingestMaxPages: number;
  capturePerShop: number;
  corsOrigins: string[];
  trustProxy: boolean;
};

export function loadConfig(): Config {
  const extra = (process.env.CORS_EXTRA_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    databaseUrl: process.env.DATABASE_URL || undefined,
    port: int('PORT', 8787),
    ingestIntervalHours: int('INGEST_INTERVAL_HOURS', 6),
    ingestPageDelayMs: int('INGEST_PAGE_DELAY_MS', 4000),
    ingestMaxPages: int('INGEST_MAX_PAGES', 40),
    capturePerShop: int('CAPTURE_PER_SHOP', 700),
    corsOrigins: [...new Set([...DEFAULT_ORIGINS, ...extra])],
    trustProxy: process.env.TRUST_PROXY === '1',
  };
}

/** The database URL, or a clear message saying where to put it. */
export function requireDatabaseUrl(config: Config): string {
  if (!config.databaseUrl) {
    throw new Error(
      'DATABASE_URL is not set. Copy server/.env.example to server/.env and paste your Supabase ' +
        '"Session pooler" connection string (Supabase → Connect → Session pooler → URI).',
    );
  }
  return config.databaseUrl;
}
