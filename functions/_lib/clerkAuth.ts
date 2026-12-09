/**
 * Checks a Clerk session token (a short-lived RS256 JWT the app gets from
 * `getToken()`) without calling Clerk's servers on every request: the public
 * keys come from the instance's own JWKS address and are cached per running
 * instance. No secret key needed.
 *
 * Which Clerk instance to trust comes from the publishable key the site is
 * built with (`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, set once in Pages for both
 * the build and these functions): it encodes the instance's address, so a
 * token signed by any other Clerk instance is refused.
 */

type Jwk = JsonWebKey & { kid?: string };

/** `pk_live_<base64("clerk.shroo.uk$")>` → `https://clerk.shroo.uk`. */
export function issuerFromPublishableKey(key: string | undefined): string | null {
  if (!key) return null;
  const m = /^pk_(?:test|live)_(.+)$/.exec(key.trim());
  if (!m) return null;
  try {
    const decoded = atob(m[1]);
    const host = decoded.endsWith('$') ? decoded.slice(0, -1) : decoded;
    if (!/^[a-z0-9.-]+$/i.test(host)) return null;
    return `https://${host}`;
  } catch {
    return null;
  }
}

function b64urlBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlJson(s: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const jwksCache = new Map<string, { at: number; keys: Jwk[] }>();
const JWKS_TTL_MS = 60 * 60 * 1000;

async function loadKeys(issuer: string, fetcher: typeof fetch, force = false): Promise<Jwk[]> {
  const hit = jwksCache.get(issuer);
  if (hit && !force && Date.now() - hit.at < JWKS_TTL_MS) return hit.keys;
  const res = await fetcher(`${issuer}/.well-known/jwks.json`);
  if (!res.ok) throw new Error(`jwks ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache.set(issuer, { at: Date.now(), keys });
  return keys;
}

export type VerifyOptions = {
  issuer: string;
  /** Origins a token may have been made for (its `azp`), e.g. the request's own origin. */
  allowedOrigins: string[];
  now?: number;
  fetcher?: typeof fetch;
};

/** The signed-in user's id (`sub`), or null if the token isn't a valid, current one from this Clerk instance. */
export async function verifyClerkToken(token: string, opts: VerifyOptions): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const header = b64urlJson(parts[0]);
  const payload = b64urlJson(parts[1]);
  if (!header || !payload || header.alg !== 'RS256') return null;

  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  const skew = 5;
  if (payload.iss !== opts.issuer) return null;
  if (typeof payload.exp !== 'number' || payload.exp < now - skew) return null;
  if (typeof payload.nbf === 'number' && payload.nbf > now + skew) return null;
  if (typeof payload.sub !== 'string' || !payload.sub) return null;
  if (typeof payload.azp === 'string' && payload.azp && !opts.allowedOrigins.includes(payload.azp)) return null;

  const fetcher = opts.fetcher ?? fetch;
  const pick = (keys: Jwk[]) => keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  let jwk = pick(await loadKeys(opts.issuer, fetcher));
  if (!jwk) jwk = pick(await loadKeys(opts.issuer, fetcher, true)); // keys rotated since we cached them
  if (!jwk) return null;

  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64urlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  return ok ? payload.sub : null;
}

/** For tests: forget cached keys. */
export function clearJwksCache(): void {
  jwksCache.clear();
}
