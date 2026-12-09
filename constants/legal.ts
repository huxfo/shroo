/**
 * Who runs Shroo, as shown on the terms and privacy pages. UK law (the
 * E-Commerce Regulations 2002) expects a website to name who runs it, a
 * postal address and an email. Fill these in once you've decided how Shroo
 * trades (sole trader, or a limited company with its number), then redeploy.
 * Until they're filled in, the pages say only what's true without them.
 */
export const OPERATOR: {
  /** e.g. "Sam Huxford, trading as Shroo" or "Shroo Ltd". */
  name?: string;
  /** e.g. "Company number 12345678, registered in England and Wales". */
  registration?: string;
  /** A postal address for legal notices (a virtual office address is fine). */
  address?: string;
  /** ICO registration number, once registered (ico.org.uk/fee). */
  icoNumber?: string;
} = {
  name: 'Sam Huxford, trading as Shroo',
  address: 'Apartment 98, 1 Advent House, 2 Isaac Way, Manchester M4 7EP',
  icoNumber: 'C2109931',
};

/** The date the current terms took effect. Change it whenever the terms change. */
export const TERMS_EFFECTIVE = '4 December 2026';
