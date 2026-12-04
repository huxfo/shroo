/**
 * Some retailer image CDNs (e.g. Zara's `static.zara.net`) return 403 to
 * non-browser user-agents, so React Native's `<Image>` can't load them
 * directly. `proxied()` routes a URL through wsrv.nl, which fetches it
 * server-side with a browser UA and re-serves it (also resizing / recompressing).
 *
 * Only wrap URLs from hosts that actually need it — pass others through untouched.
 */
export function proxied(url: string): string {
  return `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=800&q=72&output=jpg`;
}

/**
 * Shopify can resize any product photo on its own CDN: add `width=` to the URL
 * and it serves a smaller file (a full-size photo can be 1.3 MB; at 640px wide
 * it's typically under 100 KB). Applies to `cdn.shopify.com/…` and a shop's own
 * `/cdn/shop/…` paths; any other URL is returned unchanged.
 */
export function shopifySized(url: string, width: number): string {
  if (!/^https?:\/\//i.test(url)) return url;
  if (!/(^https?:\/\/cdn\.shopify\.com\/)|(\/cdn\/shop\/)/i.test(url)) return url;
  try {
    const u = new URL(url);
    const current = Number(u.searchParams.get('width'));
    if (Number.isFinite(current) && current > 0 && current <= width) return url;
    u.searchParams.set('width', String(Math.round(width)));
    return u.toString();
  } catch {
    return url;
  }
}
