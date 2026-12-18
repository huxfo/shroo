/**
 * Affiliate tracking for outbound shop links, so a sale Shroo sends a shop
 * earns commission. Shroo still never takes payment: the link just passes
 * through the affiliate network's redirect on its way to the same shop page.
 *
 * Turned on either by environment variables (Cloudflare Pages → the project →
 * Settings → Variables and secrets, then redeploy) or by filling in
 * `AFFILIATE_IDS` below and pushing. Unset, every link goes straight to the
 * shop exactly as before. In order of preference:
 *
 *   1. Awin, per shop: EXPO_PUBLIC_AWIN_ID (your publisher id) plus that
 *      shop's advertiser id in `AWIN_MIDS` below, once the shop approves you.
 *   2. Rakuten Advertising, per shop: EXPO_PUBLIC_RAKUTEN_ID (your publisher
 *      site id) plus that shop's advertiser id ("MID") in `RAKUTEN_MIDS`
 *      below, once Rakuten has approved you for that shop.
 *   3. Skimlinks, any shop it covers: EXPO_PUBLIC_SKIMLINKS_ID — the
 *      "publisher id" from Skimlinks Hub (looks like 123456X1234567).
 *   4. Sovrn Commerce (formerly VigLink): EXPO_PUBLIC_SOVRN_KEY — the API key
 *      from Sovrn → Settings → Sites.
 *
 * Only links to shops Shroo lists are wrapped; anything else (a news story,
 * an email link) is left alone. These ids are public by design: they appear
 * in every affiliate link anyone can see.
 */
import { ALL_SHOPIFY_STORES } from '@/constants/catalog/live/stores';
import { buyHosts, isBuyLink, withBuyDetails } from '@/constants/catalog/live/buyLinks';

/** Publisher ids kept in code, used when the matching environment variable is unset. */
export const AFFILIATE_IDS: { awinId?: string; rakutenId?: string; skimlinksId?: string; sovrnKey?: string } = {
  // Sovrn Commerce site "shroo.uk" (campaign 6643801), added 2026-12-04.
  sovrnKey: '4689a32362229820ee28d8aeef105587',
  // Awin publisher account "Shroo", approved by Awin; added 2026-12-18.
  awinId: '3181755',
};

const AWIN_ID = process.env.EXPO_PUBLIC_AWIN_ID?.trim() || AFFILIATE_IDS.awinId;
const RAKUTEN_ID = process.env.EXPO_PUBLIC_RAKUTEN_ID?.trim() || AFFILIATE_IDS.rakutenId;
const SKIMLINKS_ID = process.env.EXPO_PUBLIC_SKIMLINKS_ID?.trim() || AFFILIATE_IDS.skimlinksId;
const SOVRN_KEY = process.env.EXPO_PUBLIC_SOVRN_KEY?.trim() || AFFILIATE_IDS.sovrnKey;

/**
 * Awin advertiser ids for shops that have approved you, keyed by domain as in
 * `constants/catalog/live/stores.ts`. Find it in Awin → Advertisers → My
 * Programmes (the number in the shop's profile link). One line per shop:
 *   'www.publicdesire.com': '6343',
 */
export const AWIN_MIDS: Record<string, string> = {
  // Applied 2026-12-18, waiting for each shop to approve. Move a line up out
  // of this comment once Awin shows the shop as "Joined": a link through a
  // shop that hasn't approved Shroo earns nothing.
  // 'www.sugarhillbrighton.com': '77924',
  // 'www.sootandty.com': '22323',
  // 'stuarttrevor.com': '112972',
  // 'wearebound.com': '22626',
  // 'secondstories.co.uk': '114506',
  // 'www.busbyandfox.com': '99149',
  // 'www.aym-studio.com': '73153',
  // 'www.peregrineclothing.co.uk': '80262',
  // 'beeinspiredclothing.com': '126701',
  // 'www.baukjen.com': '117651',
  // 'www.aspiga.com': '30353',
  // 'maebe.co.uk': '125114',
  // 'www.jadedldn.com': '35137',
  // 'hudsonshoes.com': '125558',
  // 'www.drakes.com': '16843',
  // 'www.waxlondon.com': '31261',
  // 'www.neverfullydressed.com': '21908',
};

/**
 * Rakuten advertiser ids (MIDs) for shops you've been approved for, keyed by
 * the shop's domain as in `constants/catalog/live/stores.ts`. Find a MID in
 * Rakuten → Advertisers → the shop's page. Add one line per approved shop:
 *   'www.jigsaw-online.com': '12345',
 */
export const RAKUTEN_MIDS: Record<string, string> = {};

// A shop's buy links can live on another of its hosts (see `catalog/live/buyLinks.ts`).
const SHOP_HOSTS = new Set([...ALL_SHOPIFY_STORES.map((s) => s.domain.toLowerCase()), ...buyHosts()]);

function hostOf(url: string): string | undefined {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url);
  return m ? m[1].toLowerCase() : undefined;
}

export type AffiliateConfig = { awinId?: string; awinMids?: Record<string, string>; rakutenId?: string; skimlinksId?: string; sovrnKey?: string; rakutenMids?: Record<string, string> };

/**
 * Marks a link to a listed shop as coming from Shroo, so each shop sees
 * Shroo visitors and sales in its own analytics (Shopify: Analytics →
 * Reports → "Sessions by referrer" / "Sales by traffic source").
 * `campaign` says which button it was: buy, cart, shop_visit, wardrobe.
 * Any other link (a news story, an email) is left exactly as it was.
 */
export function withShrooTag(url: string, campaign = 'link'): string {
  const host = hostOf(url);
  if (!host || !SHOP_HOSTS.has(host)) return url;
  // A Shopify buy link only reads its own `attribution/…` keys, and a plain
  // utm_source next to them would be a key Shopify doesn't know.
  if (isBuyLink(url)) return withBuyDetails(url, { campaign });
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', 'shroo');
    u.searchParams.set('utm_medium', 'referral');
    u.searchParams.set('utm_campaign', campaign);
    return u.toString();
  } catch {
    return url;
  }
}

/** `url` wrapped in the first affiliate network that covers its shop, or `url` unchanged. */
export function affiliateUrl(
  url: string,
  config: AffiliateConfig = { awinId: AWIN_ID, awinMids: AWIN_MIDS, rakutenId: RAKUTEN_ID, skimlinksId: SKIMLINKS_ID, sovrnKey: SOVRN_KEY, rakutenMids: RAKUTEN_MIDS },
): string {
  const host = hostOf(url);
  if (!host || !SHOP_HOSTS.has(host)) return url;
  const encoded = encodeURIComponent(url);
  const awinMid = config.awinMids?.[host];
  if (config.awinId && awinMid) {
    return `https://www.awin1.com/cread.php?awinmid=${encodeURIComponent(awinMid)}&awinaffid=${encodeURIComponent(config.awinId)}&ued=${encoded}`;
  }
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
  return Boolean(
    SKIMLINKS_ID || SOVRN_KEY || (RAKUTEN_ID && Object.keys(RAKUTEN_MIDS).length) || (AWIN_ID && Object.keys(AWIN_MIDS).length),
  );
}
