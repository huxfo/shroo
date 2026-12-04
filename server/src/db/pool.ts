import pg from 'pg';

/**
 * One connection pool for the process. Supabase requires TLS; its pooler
 * presents a certificate Node can't chain to a public root by default, so we
 * encrypt without pinning the CA (the standard setting for Supabase from Node).
 */
export function createPool(databaseUrl: string, log: (line: string) => void = console.error): pg.Pool {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    // Keep-alives stop Supabase's pooler dropping a connection that sits idle
    // for a while (the refresh lock holds one for the whole run).
    keepAlive: true,
    ssl: local ? undefined : { rejectUnauthorized: false },
  });
  // An idle connection the database drops (ECONNRESET) is reported here.
  // Without a handler Node treats it as fatal and prints the whole client —
  // connection details included. Log one line, never the object; the pool
  // simply opens a new connection next time.
  pool.on('error', (e) => log(`database connection dropped (${errorCode(e)}) — will reconnect`));
  return pool;
}

/** A short, secret-free description of a database error. */
export function errorCode(e: unknown): string {
  const code = (e as { code?: unknown })?.code;
  return typeof code === 'string' ? code : e instanceof Error ? e.name : 'unknown error';
}
