import type { UniversalOptions } from '@/constants/universalCheckoutShared';

export { linesFromCartLink, prepareUniversalCheckout } from '@/constants/universalCheckoutShared';

/** The phone app has no one-window checkout yet: the wardrobe uses its per-shop flow. */
export function openUniversalCheckout(_continueUrl: string, opts: UniversalOptions): void {
  opts.onUnavailable?.();
}
