/**
 * Affiliate tracking for outbound shop links, so a sale Shroo sends a shop
 * earns commission. Shroo still never takes payment: the link just passes
 * through the affiliate network's redirect on its way to the same shop page.
 *
 * Turned on by environment variables (set them in Netlify → Site settings →
 * Environment variables, then redeploy). Unset, every link goes straight to
 * the shop exactly as before. In order of preference:
 *
 *   1. Rakuten Advertising, per shop: EXPO_PUBLIC_RAKUTEN_ID (your publisher
 *      site id) plus that shop's advertiser id ("MID") in `RAKUTEN_MIDS`
 *      below, once Rakuten has approved you for that shop.
 *   2. Skimlinks, any shop it covers: EXPO_PUBLIC_SKIMLINKS_ID — the
 *      "publisher id" from Skimlinks Hub (looks like 123456X1234567).
 *   3. Sovrn Commerce (formerly VigLink): EXPO_PUBLIC_SOVRN_KEY — the API key
 *      from Sovrn → Settings → Sites.
 *
 * Only links to shops Shroo lists are wrapped; anything else (a news story,
 * an email link) is left alone. These ids are public by design: they appear
 * in every affiliate link anyone can see.
 */
import { ALL_SHOPIFY_STORES } from '@/constants/catalog/live/stores';

const RAKUTEN_ID = process.env.EXPO_PUBLIC_RAKUTEN_ID?.trim() || undefined;
const SKIMLINKS_ID = process.env.EXPO_PUBLIC_SKIMLINKS_ID?.trim() || undefined;
const SOVRN_KEY = process.env.EXPO_PUBLIC_SOVRN_KEY?.trim() || undefined;

/**
 * Rakuten advertiser ids (MIDs) for shops you've been approved for, keyed by
 * the shop's domain as in `constants/catalog/live/stores.ts`. Find a MID in
 * Rakuten → Advertisers → the shop's page. Add one line per approved shop:
 *   'www.jigsaw-online.com': '12345',
 */
export const RAKUTEN_MIDS: Record<string, string> = {};

const SHOP_HOSTS = new Set(ALL_SHOPIFY_STORES.map((s) => s.domain.toLowerCase()));

function hostOf(url: string): string | undefined {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url);
  return m ? m[1].toLowerCase() : undefined;
}

export type AffiliateConfig = { rakutenId?: string; skimlinksId?: string; sovrnKey?: string; rakutenMids?: Record<string, string> };

/** `url` wrapped in the first affiliate network that covers its shop, or `url` unchanged. */
export function affiliateUrl(
  url: string,
  config: AffiliateConfig = { rakutenId: RAKUTEN_ID, skimlinksId: SKIMLINKS_ID, sovrnKey: SOVRN_KEY, rakutenMids: RAKUTEN_MIDS },
): string {
  const host = hostOf(url);
  if (!host || !SHOP_HOSTS.has(host)) return url;
  const encoded = encodeURIComponent(url);
  const mid = config.rakutenMids?.[host];
  if (config.rakutenId && mid) {
    return `https://click.linksynergy.com/deeplink?id=${encodeURIComponent(config.rakutenId)}&mid=${encodeURIComponent(mid)}&murl=${encoded}`;
  }
  if (config.skimlinksId) return `https://go.skimresources.com/?id=${encodeURIComponent(config.skimlinksId)}&xs=1&url=${encoded}`;
  if (config.sovrnKey) return `https://redirect.viglink.com/?key=${encodeURIComponent(config.sovrnKey)}&u=${encoded}`;
  return url;
}

/** Whether any affiliate network is switched on — for the disclosure wording. */
export function affiliateLinksEnabled(): boolean {
  return Boolean(SKIMLINKS_ID || SOVRN_KEY || (RAKUTEN_ID && Object.keys(RAKUTEN_MIDS).length));
}
