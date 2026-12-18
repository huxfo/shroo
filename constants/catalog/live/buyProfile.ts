/**
 * Reading a shop's buy-link endpoint out of its `/.well-known/ucp` profile.
 * Plain code with no imports, so the nightly catalogue script
 * (`scripts/refreshCatalog.mjs`) can use it as well as the app. See
 * `./buyLinks.ts` for what buy links are.
 */

export const BUY_CAPABILITY = 'dev.ucp.shopping.permalink';

/** `https://host/path` with no query, fragment or trailing slash; anything else is refused. */
export function cleanEndpoint(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) return undefined;
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return undefined;
  }
}

/**
 * The buy-link endpoint a shop's `/.well-known/ucp` profile declares, or
 * `undefined` if it declares none. Capabilities are keyed by name, each a
 * list of versions; an older list-of-objects shape is read too.
 */
export function buyEndpointFromProfile(profile: unknown): string | undefined {
  const caps = (profile as { ucp?: { capabilities?: unknown } } | null)?.ucp?.capabilities;
  let entries: unknown[] = [];
  if (Array.isArray(caps)) entries = caps.filter((c) => (c as { name?: unknown })?.name === BUY_CAPABILITY);
  else if (caps && typeof caps === 'object') {
    const v = (caps as Record<string, unknown>)[BUY_CAPABILITY];
    entries = Array.isArray(v) ? v : v ? [v] : [];
  }
  for (const e of entries) {
    const endpoint = cleanEndpoint((e as { config?: { endpoint?: unknown } })?.config?.endpoint);
    if (endpoint) return endpoint;
  }
  return undefined;
}

