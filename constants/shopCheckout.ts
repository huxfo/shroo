import { openExternal } from '@/constants/links';
import type { ShopCheckoutOptions } from '@/constants/shopCheckoutShops';

/**
 * The phone app has no checkout over Shroo yet: it opens the shop's own site,
 * as before. The website version is `shopCheckout.web.ts`.
 */
export function openShopCheckout(_cartUrl: string, opts: ShopCheckoutOptions): void {
  void openExternal(opts.fallbackUrl, {
    label: opts.brand,
    track: { kind: opts.kind, shop: opts.brand, items: opts.items, valueMinor: opts.valueMinor },
  });
}
