/**
 * Shopify Universal Checkout: one checkout window for pieces from several
 * shops, paid with Shop Pay. Each shop still gets its own order and its own
 * money; Shroo only asks Shopify to put the shops' carts side by side.
 * https://shopify.dev/docs/agents/carts-and-checkout/universal-checkout
 *
 * Steps, all server-side because they need Shroo's Shopify key:
 *   1. an access token from the Catalogs API key (client credentials);
 *   2. one cart per shop, with Cart MCP `create_cart` on that shop;
 *   3. one session from those carts, with Checkout MCP `create_checkout` on
 *      Shopify's global endpoint. Its `continue_url` is what the site opens.
 *
 * Off until both SHOPIFY_CATALOG_CLIENT_ID and SHOPIFY_CATALOG_CLIENT_SECRET
 * are set in Cloudflare Pages, and until Shopify has switched Universal
 * Checkout on for that key (early access). Whenever it can't make a session,
 * the site falls back to opening each shop's checkout in turn.
 */

export const TOKEN_URL = 'https://api.shopify.com/auth/access_token';
export const GLOBAL_MCP_URL = 'https://catalog.shopify.com/api/ucp/mcp';
/** Shopify's limit on shops in one Universal Checkout. */
export const MAX_SHOPS = 15;
const MAX_LINES = 50;
const TIMEOUT_MS = 15_000;
/** Some Shopify edges refuse requests with no user agent, which is how Workers send them. */
const USER_AGENT = 'shroo/1.0 (+https://shroo.uk)';

export type ShopCart = { domain: string; lines: { variantId: number; quantity: number }[] };

export type SessionResult =
  /** One checkout window for every shop. A secret: never log it. */
  | { mode: 'universal'; continueUrl: string }
  /** Shopify made the carts but couldn't join them: one checkout per shop. */
  | { mode: 'per-shop'; continueUrls: { domain: string; url: string }[]; reason: string }
  /** Not switched on, or something failed: the site uses its own per-shop flow. */
  | { mode: 'unavailable'; reason: string };

export type Deps = {
  clientId?: string;
  clientSecret?: string;
  /** Where Shroo's agent profile is served, e.g. https://shroo.uk/ucp/agent-profile.json */
  profileUrl: string;
  /** The shopper's IP, which Shopify asks for on authenticated calls. */
  buyerIp?: string;
  fetcher?: typeof fetch;
};

/** Validates the request body: known shops only, sane quantities, nothing else. */
export function parseShopCarts(value: unknown, knownDomains: ReadonlySet<string>): ShopCart[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SHOPS) return null;
  const out: ShopCart[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const domain = typeof entry?.domain === 'string' ? entry.domain.trim().toLowerCase() : '';
    if (!knownDomains.has(domain) || seen.has(domain)) return null;
    seen.add(domain);
    const lines = Array.isArray(entry?.lines) ? entry.lines : [];
    if (lines.length === 0 || lines.length > MAX_LINES) return null;
    const parsed: ShopCart['lines'] = [];
    for (const l of lines) {
      const variantId = Number(l?.variantId);
      const quantity = Number(l?.quantity ?? 1);
      if (!Number.isSafeInteger(variantId) || variantId <= 0) return null;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return null;
      parsed.push({ variantId, quantity });
    }
    out.push({ domain, lines: parsed });
  }
  return out;
}

async function post(
  url: string,
  body: unknown,
  headers: Record<string, string>,
  fetcher: typeof fetch,
  redirect: RequestRedirect = 'manual',
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetcher(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': USER_AGENT, ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(res: Response | null): Promise<any> {
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * A token, or why there isn't one: the HTTP status plus Shopify's short error
 * code when it sends one (letters and underscores only, never anything else
 * from the body).
 */
export async function accessToken(
  clientId: string,
  clientSecret: string,
  fetcher: typeof fetch,
): Promise<{ token: string } | { failed: string }> {
  const res = await post(
    TOKEN_URL,
    { client_id: clientId.trim(), client_secret: clientSecret.trim(), grant_type: 'client_credentials' },
    {},
    fetcher,
    'follow',
  );
  if (!res) return { failed: 'network' };
  if (!res.ok) {
    let code = '';
    try {
      const body: any = await res.json();
      const raw = typeof body?.error === 'string' ? body.error : typeof body?.errors === 'string' ? body.errors : '';
      if (/^[a-z_]{1,40}$/i.test(raw)) code = `_${raw.toLowerCase()}`;
    } catch {
      // not JSON
    }
    return { failed: `${res.status}${code}` };
  }
  const data = await readJson(res);
  return typeof data?.access_token === 'string' && data.access_token ? { token: data.access_token } : { failed: 'no_token' };
}

function rpc(name: string, args: Record<string, unknown>) {
  return { jsonrpc: '2.0', method: 'tools/call', id: 1, params: { name, arguments: args } };
}

/** The shop's cart endpoint on *.myshopify.com (from its UCP profile), or null. */
export async function myshopifyEndpoint(domain: string, fetcher: typeof fetch): Promise<string | null> {
  const endpoint = await shopEndpoint(domain, fetcher);
  return /^https:\/\/[a-z0-9-]+\.myshopify\.com\/api\/ucp\/mcp$/.test(endpoint) ? endpoint : null;
}

/** The shop's UCP endpoint: from its /.well-known/ucp profile, else the standard path. */
export async function shopEndpoint(domain: string, fetcher: typeof fetch): Promise<string> {
  const fallback = `https://${domain}/api/ucp/mcp`;
  try {
    const res = await fetcher(`https://${domain}/.well-known/ucp`, { headers: { accept: 'application/json', 'user-agent': USER_AGENT } });
    if (!res.ok) return fallback;
    const profile: any = await res.json();
    const services = profile?.ucp?.services?.['dev.ucp.shopping'];
    const list = Array.isArray(services) ? services : services ? [services] : [];
    for (const s of list) {
      const endpoint = s?.mcp?.endpoint ?? (s?.transport === 'mcp' ? s?.endpoint : undefined);
      if (typeof endpoint === 'string' && endpoint.startsWith('https://')) return endpoint;
    }
  } catch {
    // fall through
  }
  return fallback;
}

/** Shopify's own short error code or message from a failed tool call, made safe to log. */
function toolErrorText(result: any): string {
  const sc = result?.structuredContent;
  const msg = Array.isArray(sc?.messages) ? sc.messages[0] : undefined;
  let text = typeof msg?.code === 'string' ? msg.code : typeof msg?.content === 'string' ? msg.content : '';
  if (!text) {
    const first = Array.isArray(result?.content) ? result.content[0]?.text : '';
    try {
      const parsed = JSON.parse(first);
      const m = Array.isArray(parsed?.messages) ? parsed.messages[0] : undefined;
      text = m?.code ?? m?.content ?? parsed?.error ?? '';
    } catch {
      text = typeof first === 'string' ? first : '';
    }
  }
  return String(text).replace(/[^\w .:-]/g, '').slice(0, 120) || 'unknown';
}

/** One attempt at a shop's cart: its id, or a short reason (status or JSON-RPC code, never the body). */
async function tryCart(
  endpoint: string,
  body: unknown,
  headers: Record<string, string>,
  fetcher: typeof fetch,
): Promise<{ id: string } | { failed: string }> {
  const res = await post(endpoint, body, headers, fetcher);
  if (!res) return { failed: 'network' };
  if (!res.ok) return { failed: String(res.status) };
  const data = await readJson(res);
  if (!data) return { failed: 'not_json' };
  if (data.error) return { failed: `rpc${Number(data.error.code) || ''}` };
  if (data.result?.isError) return { failed: `tool_error(${toolErrorText(data.result)})` };
  // Live shops answer with the cart itself as structuredContent ({ id, line_items, ... });
  // older examples wrapped it as { cart: { id } }.
  const content = data.result?.structuredContent;
  const id = content?.cart?.id ?? content?.id;
  return typeof id === 'string' && id ? { id } : { failed: 'no_id' };
}

export async function createCart(
  shop: ShopCart,
  auth: Record<string, string>,
  profileUrl: string,
  fetcher: typeof fetch,
): Promise<{ id: string } | { failed: string }> {
  const endpoint = await shopEndpoint(shop.domain, fetcher);
  const body = rpc('create_cart', {
    meta: { 'ucp-agent': { profile: profileUrl } },
    cart: {
      line_items: shop.lines.map((l) => ({ quantity: l.quantity, item: { id: `gid://shopify/ProductVariant/${l.variantId}` } })),
      context: { address_country: 'GB' },
      attribution: { utm_source: 'shroo', utm_medium: 'referral', utm_campaign: 'universal' },
    },
  });
  // With Shroo's token first: unauthenticated calls from Cloudflare's shared
  // addresses get throttled. Without it second, in case a shop won't take it.
  const first = await tryCart(endpoint, body, auth, fetcher);
  if ('id' in first || !auth.authorization) return first;
  const { authorization: _token, ...plain } = auth;
  const second = await tryCart(endpoint, body, plain, fetcher);
  if ('id' in second) return second;
  return { failed: first.failed === second.failed ? first.failed : `${first.failed}/${second.failed}` };
}

/** Cart ids from the shopper's browser: Shopify cart gids only, one per shop. */
export function parseCartIds(value: unknown, shopCount: number): string[] | null {
  if (!Array.isArray(value) || value.length !== shopCount) return null;
  const ids = value.map((v) => (typeof v === 'string' ? v.trim() : ''));
  return ids.every((id) => /^gid:\/\/shopify\/Cart\/[A-Za-z0-9_-]{8,80}(\?key=[A-Za-z0-9]{8,80})?$/.test(id)) ? ids : null;
}

/**
 * Carts made in the shopper's own browser are preferred: Shopify throttles
 * cart calls from Cloudflare's shared addresses, even with Shroo's token.
 * Pass them as `cartIds` (same order as `shops`); otherwise the server tries.
 */
export async function createSession(shops: ShopCart[], deps: Deps & { cartIds?: string[] | null }): Promise<SessionResult> {
  const fetcher = deps.fetcher ?? fetch;
  if (!deps.clientId || !deps.clientSecret) return { mode: 'unavailable', reason: 'not_configured' };
  if (shops.length < 2) return { mode: 'unavailable', reason: 'one_shop' };

  // Shopify's MCP servers also answer without a token (Shopify staff: the token
  // mainly raises rate limits), so a refused token doesn't stop the attempt;
  // it's only reported if the session then fails too.
  const got = await accessToken(deps.clientId, deps.clientSecret, fetcher);
  const auth: Record<string, string> = {};
  if ('token' in got) {
    auth.authorization = `Bearer ${got.token}`;
    if (deps.buyerIp) auth['Shopify-Storefront-Buyer-IP'] = deps.buyerIp;
  }
  const tokenNote = 'failed' in got ? `token_failed_${got.failed}:` : '';

  let cartIds = deps.cartIds ?? null;
  if (!cartIds) {
    const made = await Promise.all(shops.map((s) => createCart(s, auth, deps.profileUrl, fetcher)));
    const failed = made.map((c, i) => ('failed' in c ? `${shops[i].domain}=${c.failed}` : '')).filter(Boolean);
    if (failed.length) return { mode: 'unavailable', reason: `${tokenNote}cart_failed:${failed.join(',')}` };
    cartIds = made.map((c) => ('id' in c ? c.id : ''));
  }

  const data = await readJson(
    await post(GLOBAL_MCP_URL, rpc('create_checkout', { meta: { 'ucp-agent': { profile: deps.profileUrl } }, cart_ids: cartIds }), auth, fetcher),
  );
  const result = data?.result;
  if (!result || result.isError) {
    const why = data?.error ? `rpc${Number(data.error.code) || ''}` : result?.isError ? toolErrorText(result) : 'no_answer';
    return { mode: 'unavailable', reason: `${tokenNote}session_failed(${why})` };
  }
  const content = result.structuredContent ?? {};
  const continueUrl = content.continue_url;
  if (typeof continueUrl === 'string' && continueUrl.startsWith('https://')) return { mode: 'universal', continueUrl };

  // Shopify made the carts but couldn't put them in one checkout (for example,
  // two currencies): it hands back each shop's own checkout instead.
  const carts: any[] = Array.isArray(content.carts) ? content.carts : [];
  const continueUrls = carts
    .map((c, i) => ({ domain: shops[i]?.domain ?? '', url: c?.continue_url }))
    .filter((c): c is { domain: string; url: string } => !!c.domain && typeof c.url === 'string' && c.url.startsWith('https://'));
  const code = Array.isArray(content.messages) && typeof content.messages[0]?.code === 'string' ? content.messages[0].code : 'not_combined';
  return continueUrls.length === shops.length ? { mode: 'per-shop', continueUrls, reason: code } : { mode: 'unavailable', reason: code };
}
