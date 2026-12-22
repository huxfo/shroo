/**
 * How a shop's own words are set on Shroo's pages. For display only: the
 * catalogue, search and the shops' links keep what the shop wrote.
 */

/** "£60.00" is "£60"; pence stay when there are any. */
export const tidyPrice = (price: string) => price.replace(/\.00\b/g, '');

/** A name shouted in capitals, "TOMB SHADE CLOAK", is set like the others: "Tomb Shade Cloak". */
export function tidyName(name: string): string {
  if (name !== name.toUpperCase() || !/[A-Z]{4}/.test(name)) return name;
  return name.toLowerCase().replace(/(^|[\s\-/("“&])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
}
