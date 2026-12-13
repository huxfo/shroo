/**
 * What the sign-up forms collect, and the checks the server applies. Pure
 * TypeScript with no runtime dependencies, so the website's forms
 * (`components/web/ShopApplyPage.tsx`, `components/web/EmailSignupCard.tsx`)
 * import the same option lists and consent wording the server stores — the
 * words a person agreed to are the words saved next to their answer.
 *
 * Fields were chosen by Sam on 5 Dec 2026: shoppers give an email plus an
 * optional first name and city; shops give the essentials plus a little
 * detail (Instagram, Shopify, price range, sizes, physical shop).
 */

/** Bump when the consent wording below changes, so each record says which version was agreed. */
export const CONSENT_VERSION = '2026-12-09';

export const SUBSCRIBER_CONSENT =
  'yes, email me about new shops on shroo. I can stop any time by replying “stop”.';

export const SHOP_LISTING_CONSENT =
  'I run this shop or am allowed to speak for it, and I give shroo permission to show our products, photos and prices and link to our site, if shroo accepts this application. We can ask to be removed at any time.';

export const SHOP_CONTACT_CONSENT = 'shroo can email me about this application and about our listing.';

export const PRICE_RANGES = ['under £30', '£30–£75', '£75–£150', '£150+', 'a mix'] as const;
export const SIZE_OPTIONS = ['standard sizes', 'tall', 'petite', 'plus size', 'big & tall', 'unisex / one size'] as const;
export const YES_NO_UNSURE = ['yes', 'no', 'not sure'] as const;
export const YES_NO = ['yes', 'no'] as const;

export type FieldErrors = { ok: false; error: string; field: string };
type Ok<T> = { ok: true; value: T };

export const isValidEmail = (raw: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim()) && raw.trim().length <= 254;

/** A trimmed string of at most `max` characters, or '' for anything that isn't a string. */
function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
}

function oneOf<T extends readonly string[]>(v: unknown, options: T): T[number] | '' {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T[number]) : '';
}

/** Accepts "shop.co.uk", "www.shop.co.uk" or a full URL; returns a normalised https URL or ''. */
export function normaliseWebsite(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return '';
    return `https://${url.hostname.toLowerCase()}${url.pathname === '/' ? '' : url.pathname}`;
  } catch {
    return '';
  }
}

/** "@shopname", "shopname" or an instagram.com link → "@shopname", or ''. */
export function normaliseInstagram(raw: string): string {
  const s = raw.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? `@${s}` : '';
}

export interface Subscriber {
  email: string;
  firstName: string;
  city: string;
}

export function parseSubscriber(body: Record<string, unknown>): Ok<Subscriber> | FieldErrors {
  const email = text(body.email, 254).toLowerCase();
  if (!isValidEmail(email)) return { ok: false, error: 'that doesn’t look like a valid email, check it and try again.', field: 'email' };
  if (body.consent !== true) return { ok: false, error: 'tick the box to say you’re happy for us to email you.', field: 'consent' };
  return { ok: true, value: { email, firstName: text(body.firstName, 60), city: text(body.city, 60) } };
}

export interface ShopApplication {
  shopName: string;
  website: string;
  contactName: string;
  email: string;
  city: string;
  sells: string;
  instagram: string;
  onShopify: (typeof YES_NO_UNSURE)[number];
  priceRange: (typeof PRICE_RANGES)[number] | '';
  sizes: string[];
  physicalShop: (typeof YES_NO)[number] | '';
  notes: string;
}

export function parseShopApplication(body: Record<string, unknown>): Ok<ShopApplication> | FieldErrors {
  const shopName = text(body.shopName, 100);
  if (!shopName) return { ok: false, error: 'add your shop’s name.', field: 'shopName' };
  const website = normaliseWebsite(text(body.website, 200));
  if (!website) return { ok: false, error: 'add your shop’s website, like yourshop.co.uk.', field: 'website' };
  const contactName = text(body.contactName, 80);
  if (!contactName) return { ok: false, error: 'add your name, so we know who we’re talking to.', field: 'contactName' };
  const email = text(body.email, 254).toLowerCase();
  if (!isValidEmail(email)) return { ok: false, error: 'that doesn’t look like a valid email, check it and try again.', field: 'email' };
  const city = text(body.city, 60);
  if (!city) return { ok: false, error: 'add the town or city you’re based in.', field: 'city' };
  const sells = text(body.sells, 300);
  if (!sells) return { ok: false, error: 'tell us in a sentence what you sell.', field: 'sells' };
  const rawInstagram = text(body.instagram, 100);
  const instagram = rawInstagram ? normaliseInstagram(rawInstagram) : '';
  if (rawInstagram && !instagram) return { ok: false, error: 'that Instagram handle doesn’t look right, try @yourshop.', field: 'instagram' };
  const sizes = Array.isArray(body.sizes) ? body.sizes.filter((v): v is string => typeof v === 'string' && (SIZE_OPTIONS as readonly string[]).includes(v)) : [];
  if (body.listingConsent !== true) return { ok: false, error: 'tick the box to give us permission to list your shop.', field: 'listingConsent' };
  return {
    ok: true,
    value: {
      shopName,
      website,
      contactName,
      email,
      city,
      sells,
      instagram,
      onShopify: oneOf(body.onShopify, YES_NO_UNSURE) || 'not sure',
      priceRange: oneOf(body.priceRange, PRICE_RANGES),
      sizes: [...new Set(sizes)],
      physicalShop: oneOf(body.physicalShop, YES_NO),
      notes: text(body.notes, 1000),
    },
  };
}

// ---------------------------------------------------------------------------
//  Models for shroo's adverts (/models). Fields chosen by Sam on 13 Dec 2026:
//  "simple, no photos". Their Instagram shows their style, so no pictures of
//  people are ever uploaded or stored here.
// ---------------------------------------------------------------------------

export const MODEL_AGE_CONFIRM = 'I’m 18 or over.';

export const MODEL_CONSENT =
  'shroo can keep these details and contact me about being in shroo adverts. signing up doesn’t commit me to anything, and I can ask for my details to be deleted at any time.';

export interface ModelSignup {
  firstName: string;
  email: string;
  instagram: string;
  city: string;
}

export function parseModelSignup(body: Record<string, unknown>): Ok<ModelSignup> | FieldErrors {
  const firstName = text(body.firstName, 60);
  if (!firstName) return { ok: false, error: 'add your first name.', field: 'firstName' };
  const email = text(body.email, 254).toLowerCase();
  if (!isValidEmail(email)) return { ok: false, error: 'that doesn’t look like a valid email, check it and try again.', field: 'email' };
  const instagram = normaliseInstagram(text(body.instagram, 100));
  if (!instagram) return { ok: false, error: 'add your Instagram, like @yourname, so we can see your style.', field: 'instagram' };
  if (body.over18 !== true) return { ok: false, error: 'you need to be 18 or over to sign up.', field: 'over18' };
  if (body.consent !== true) return { ok: false, error: 'tick the box so we can keep your details and get in touch.', field: 'consent' };
  return { ok: true, value: { firstName, email, instagram, city: text(body.city, 60) } };
}

/** Bots fill every field they see, including this one, which people never see. */
export const HONEYPOT_FIELD = 'leave_this_empty';
export const isBot = (body: Record<string, unknown>): boolean => typeof body[HONEYPOT_FIELD] === 'string' && (body[HONEYPOT_FIELD] as string).length > 0;
