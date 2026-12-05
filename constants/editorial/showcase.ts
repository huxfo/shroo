/**
 * The pieces on display on the home page — hand-picked for photos shot
 * somewhere with character (a street, a balcony, a tiled kitchen), not a
 * studio backdrop. Chosen from a background-texture score over every shop's
 * lifestyle photos, then by eye; the order is where each sits on the page
 * (see `Showcase` in `components/editorial/EditorialHeader.tsx`).
 *
 * Each names the photo to show; name, shop and price always come live from
 * the catalogue, so a piece that's gone from its shop simply drops out.
 */
import { SHOPIFY_STORES } from '@/constants/catalog/live/stores';

import data from './showcase.json';

export type ShowcaseEntry = { id: string; brand: string; name: string; image: string; url: string };

// Only pieces from shops currently on Shroo (a shop taken off leaves the showcase too).
const SHOWN_BRANDS = new Set(SHOPIFY_STORES.map((st) => st.brand));
export const SHOWCASE: ShowcaseEntry[] = (data as { pieces: ShowcaseEntry[] }).pieces.filter((p) => SHOWN_BRANDS.has(p.brand));
