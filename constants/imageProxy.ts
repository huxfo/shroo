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
