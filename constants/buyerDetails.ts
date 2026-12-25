import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The shopper's delivery details, typed once on Shroo's checkout page and
 * filled in on every shop's own checkout, so paying is the only step left
 * in the shop's window.
 *
 * They never reach Shroo's server: they stay in this browser and go straight
 * to each shop inside its checkout link (Shopify's documented buy-link and
 * cart-link fields). Kept on this device only when the shopper ticks
 * "remember on this device"; otherwise forgotten when the page closes.
 */
export type BuyerDetails = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  postcode: string;
};

export const EMPTY_BUYER: BuyerDetails = {
  email: '',
  firstName: '',
  lastName: '',
  phone: '',
  address1: '',
  address2: '',
  city: '',
  postcode: '',
};

const KEY = 'shroo.delivery.v1';
const FIELDS = Object.keys(EMPTY_BUYER) as (keyof BuyerDetails)[];
const MAX = 120;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// UK postcodes, loosely: the shop's checkout checks it properly.
const POSTCODE_RE = /^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$/i;

function clean(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, MAX) : '';
}

export function cleanBuyer(raw: unknown): BuyerDetails {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...EMPTY_BUYER };
  for (const f of FIELDS) out[f] = clean(r[f]);
  return out;
}

export function validEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function validPostcode(postcode: string): boolean {
  return POSTCODE_RE.test(postcode.trim());
}

/** UK numbers as Shopify wants them (E.164), or '' when it doesn't look like one. */
export function e164(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (/^\+44\d{9,10}$/.test(digits)) return digits;
  if (/^0\d{9,10}$/.test(digits)) return `+44${digits.slice(1)}`;
  return '';
}

/** Enough to fill in a delivery address (email and phone are extra). */
export function hasAddress(b: BuyerDetails): boolean {
  return !!(b.firstName && b.lastName && b.address1 && b.city && validPostcode(b.postcode));
}

export function isEmptyBuyer(b: BuyerDetails): boolean {
  return FIELDS.every((f) => !b[f]);
}

/**
 * The buy-link fields for these details, in Shopify's names
 * (https://shopify.dev/docs/agents/carts-and-checkout/permalinks). The
 * address goes in only when it's complete, so a half-typed one never lands
 * in the shop's checkout.
 */
export function buyLinkFields(b: BuyerDetails): [string, string][] {
  const out: [string, string][] = [];
  if (validEmail(b.email)) out.push(['buyer/email', b.email.trim()]);
  const phone = e164(b.phone);
  if (phone) out.push(['buyer/phone_number', phone]);
  if (hasAddress(b)) {
    const d = 'fulfillment/methods/0/destinations/0';
    out.push(['fulfillment/methods/0/type', 'shipping']);
    out.push([`${d}/first_name`, b.firstName]);
    out.push([`${d}/last_name`, b.lastName]);
    out.push([`${d}/street_address`, b.address1]);
    if (b.address2) out.push([`${d}/extended_address`, b.address2]);
    out.push([`${d}/address_locality`, b.city]);
    out.push([`${d}/postal_code`, b.postcode.toUpperCase()]);
    out.push([`${d}/address_country`, 'GB']);
    if (phone) out.push([`${d}/phone_number`, phone]);
  }
  return out;
}

/** The same details as an older `/cart/...` link's `checkout[...]` fields. */
export function cartLinkFields(b: BuyerDetails): [string, string][] {
  const out: [string, string][] = [];
  if (validEmail(b.email)) out.push(['checkout[email]', b.email.trim()]);
  if (hasAddress(b)) {
    const a = 'checkout[shipping_address]';
    out.push([`${a}[first_name]`, b.firstName]);
    out.push([`${a}[last_name]`, b.lastName]);
    out.push([`${a}[address1]`, b.address1]);
    if (b.address2) out.push([`${a}[address2]`, b.address2]);
    out.push([`${a}[city]`, b.city]);
    out.push([`${a}[zip]`, b.postcode.toUpperCase()]);
    out.push([`${a}[country]`, 'GB']);
    const phone = e164(b.phone);
    if (phone) out.push([`${a}[phone]`, phone]);
  }
  return out;
}

export async function loadBuyer(): Promise<BuyerDetails | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? cleanBuyer(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export async function saveBuyer(b: BuyerDetails | null): Promise<void> {
  try {
    if (!b || isEmptyBuyer(b)) await AsyncStorage.removeItem(KEY);
    else await AsyncStorage.setItem(KEY, JSON.stringify(cleanBuyer(b)));
  } catch {
    // Remembering is a nicety; checkout still works without it.
  }
}
