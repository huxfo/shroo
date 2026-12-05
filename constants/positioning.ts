/**
 * What Shroo is, in the words the site uses everywhere: header strip, footer,
 * page titles, search-engine descriptions. Change it here, not in each screen.
 *
 * Positioning (Dec 2026, Sam's call): independent UK clothing shops, Manchester
 * first, all in one place. You buy direct from each shop. Fit and sizing help
 * is a feature, not the headline.
 */
export const TAGLINE = 'every retailer, all in one place';

/** The one plain sentence a first-time visitor needs. */
export const PITCH = 'independent UK clothing shops, Manchester first, in one place. you buy direct from each shop.';

/** For search engines and link previews (sentence case). */
export function siteDescription(shopCount: number): string {
  return `Shop ${shopCount} independent UK clothing shops in one place, Manchester first. Prices and stock are checked live with each shop, and you buy direct on the shop's own site.`;
}
