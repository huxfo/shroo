import { Linking } from 'react-native';

import { affiliateUrl, withShrooTag } from '@/constants/affiliate';
import { track, type TrackDetails } from '@/constants/analytics';
import { affiliateConsent } from '@/constants/consent';
import { reportError } from '@/constants/errorReporting';
import { tell } from '@/constants/notice';

/**
 * Outbound links to real retailer sites. Shroo never processes a payment — every
 * "buy" action just opens the shop's own product page. These helpers make that
 * safe: a broken or missing URL is caught before we try to open it, and the user
 * gets a plain explanation instead of a dead tap.
 */

export function isValidHttpUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(url.trim());
}

type OpenOpts = {
  /** Used when the primary URL is missing or malformed (e.g. a retailer search). */
  fallbackUrl?: string;
  /** What the user was trying to open, for the message copy. */
  label?: string;
  /**
   * Counts the click for the stats page once the shop has opened
   * (`constants/analytics.ts`), and names the button in the link's
   * utm_campaign. Leave out for links that aren't to a shop.
   */
  track?: TrackDetails & { kind: 'buy' | 'cart' | 'shop_visit' };
};

/**
 * Open an external URL. Returns true if the handoff succeeded. Never throws —
 * tells the user (`constants/notice.ts`) and returns false on any problem, so callers stay simple and
 * the app keeps working offline / in demo mode.
 */
export async function openExternal(url: unknown, opts: OpenOpts = {}): Promise<boolean> {
  const plain = isValidHttpUrl(url) ? url : isValidHttpUrl(opts.fallbackUrl) ? opts.fallbackUrl : null;
  // Links to a listed shop go via the affiliate network when one is set up
  // (see `constants/affiliate.ts`), and only if the shopper has agreed to it
  // (`constants/consent.ts`). Otherwise straight to the shop.
  // Every link to a listed shop also carries utm_source=shroo, so the shop
  // sees Shroo visitors and sales in its own analytics.
  const tagged = plain ? withShrooTag(plain, opts.track?.kind) : null;
  const target = tagged ? (affiliateConsent() === 'yes' ? affiliateUrl(tagged) : tagged) : null;
  const what = opts.label ? `“${opts.label}”` : 'this item';

  if (!target) {
    tell('link unavailable', `we don’t have a working link to ${what} any more. try searching for it on the shop’s own site.`);
    return false;
  }

  try {
    const supported = await Linking.canOpenURL(target);
    if (!supported) {
      tell('can’t open this link', 'your device blocked it, or there’s no browser available to open it.');
      return false;
    }
    await Linking.openURL(target);
    if (opts.track) {
      const { kind, ...details } = opts.track;
      track(kind, details);
    }
    return true;
  } catch (e) {
    reportError(e, { scope: 'external-link' });
    tell('couldn’t open the shop', 'something went wrong opening the link. check your connection and try again.');
    return false;
  }
}
