/**
 * Editorial stories — the shops' own blog posts (lookbooks, campaigns,
 * features) and Manchester's culture press, gathered by
 * `npm run fetch:stories` into `stories.json`: headline, a short excerpt,
 * the cover image and a link to read the full piece where it was published.
 * Never the article itself.
 *
 * Each story has a page of its own on Shroo (`app/story/[id].tsx`): the
 * cover, headline and excerpt, credited, with a link out to the full piece,
 * then pieces to shop and more stories.
 */
import { OCCULT_RE } from '../catalog/categories';
import { SHOPIFY_STORES } from '../catalog/live/stores';

import data from './stories.json';

export type Story = {
  /** Stable, readable id for the story's Shroo page: headline slug + a hash of its link. */
  id: string;
  brand: string;
  title: string;
  excerpt: string;
  image: string;
  url: string;
  published?: string;
  /** From a Manchester label or Manchester's culture press. */
  manchester?: boolean;
};

/** A short, stable hash (FNV-1a, base 36) — keeps two same-titled stories apart. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36).slice(0, 5);
}

const slug = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');

// Same rule as the catalogue: no occult imagery (`constants/catalog/categories.ts`).
//
// Only stories from the shops Shroo lists, about their own products. Articles
// and photos from independent press and venues (Secret Manchester, I Love
// Manchester, Band on the Wall…) were republished without permission, so they
// are no longer shown — ask a publisher first, then add them back by name to
// `PERMITTED_PRESS` (with the image hosted by Shroo, or no image).
const PERMITTED_PRESS = new Set<string>([]);
const SHOP_BRANDS = new Set(SHOPIFY_STORES.map((st) => st.brand));
/** Stories about clothes only: no skate team news, hair dye or shop award schemes. */
const NOT_FASHION_RE = /\b(hair dye|hair colour|skate ?boards?|boards now|thrasher|baker part|welcomes|underdog awards?)\b/i;
const STORIES: Story[] = (data as { stories: Omit<Story, 'id'>[] }).stories
  .filter((st) => SHOP_BRANDS.has(st.brand) || PERMITTED_PRESS.has(st.brand))
  .filter((st) => !OCCULT_RE.test(`${st.title} ${st.excerpt}`))
  .filter((st) => !NOT_FASHION_RE.test(`${st.title} ${st.excerpt}`))
  // A blog index page whose "excerpt" is its own menu ("Jigsaw Stories Jigsaw Visits…") isn't a story.
  .filter((st) => !st.excerpt.toLowerCase().startsWith(st.title.toLowerCase()))
  .map((st) => ({
  ...st,
  // Scraped "More" / "Read more" link text left on the end of an excerpt.
  excerpt: st.excerpt.replace(/([.!?…])\s*(read )?more\s*$/i, '$1').trim(),
  id: `${slug(st.title) || 'story'}-${hash(st.url)}`,
}));
const BY_ID = new Map(STORIES.map((st) => [st.id, st]));

export function allStories(): Story[] {
  return STORIES;
}

export function storyById(id: string): Story | undefined {
  return BY_ID.get(id);
}

/** More to read after `story`: same side first (Manchester or not), never the same source twice in a row. */
export function moreStories(story: Story, n: number): Story[] {
  const others = STORIES.filter((st) => st.id !== story.id);
  const same = others.filter((st) => !!st.manchester === !!story.manchester && st.brand !== story.brand);
  const rest = others.filter((st) => !same.includes(st));
  return take([...same, ...rest], n, 1, new Set());
}

/** In file order (most front-page first): at most `perSource` from any one source, skipping `used`. */
function take(pool: Story[], n: number, perSource: number, used: Set<string>): Story[] {
  const count = new Map<string, number>();
  const out: Story[] = [];
  for (const st of pool) {
    if (used.has(st.id) || (count.get(st.brand) ?? 0) >= perSource) continue;
    count.set(st.brand, (count.get(st.brand) ?? 0) + 1);
    out.push(st);
    used.add(st.id);
    if (out.length >= n) break;
  }
  return out;
}

export type Magazine = { cover?: Story; features: Story[]; manchester: Story[]; journal: Story[] };

/**
 * Every story placed once, Manchester first: the cover is the top Manchester
 * story, three features follow (one per source), then the Manchester
 * section, then the journal with everything else worth showing.
 */
export function magazine(): Magazine {
  const used = new Set<string>();
  const mcr = STORIES.filter((s) => s.manchester);
  const [cover] = take(mcr.length ? mcr : STORIES, 1, 1, used);
  const features = take(STORIES, 3, 1, used);
  const manchester = take(mcr, 6, 2, used);
  const journal = take(STORIES, 9, 2, used);
  return { cover, features, manchester, journal };
}
