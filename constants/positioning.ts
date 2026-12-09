/**
 * What Shroo is, in the words the site uses everywhere: header strip, footer,
 * page titles, search-engine descriptions. Change it here, not in each screen.
 *
 * Positioning (Dec 2026, Sam's call): independent UK clothing shops, Manchester
 * first, all in one place. You buy direct from each shop. Fit and sizing help
 * is a feature, not the headline.
 */
export const TAGLINE = 'every retailer, all in one place';

/** For search engines and link previews (sentence case). */
export function siteDescription(shopCount: number): string {
  return `Shop ${shopCount} independent UK clothing shops in one place, Manchester first. Prices and stock are checked live with each shop, and you buy direct on the shop's own site.`;
}

/**
 * The red strip at the top of the home page slides through these, right to
 * left, for ever. Short, lower case, one idea each. Add, cut or reword here.
 * `valuesTicker` slots in "<shop> new releases!" for the shops that added
 * pieces most recently (from the nightly catalogue refresh).
 */
export const VALUES_TICKER = [
  'all indie shops in one place',
  'based in Manchester',
  'create your own wardrobe',
  'live prices from each shop',
  'no fast fashion',
];

export function valuesTicker(newFrom: string[] = []): string[] {
  const news = newFrom.map((shop) => `${shop} new releases!`);
  // One shop's news after every other value, so they're spread through the strip.
  const out: string[] = [];
  VALUES_TICKER.forEach((m, i) => {
    out.push(m);
    if (i % 2 === 1 && news.length) out.push(news.shift()!);
  });
  return [...out, ...news];
}
