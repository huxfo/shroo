/**
 * Collects recent editorial stories (lookbooks, campaigns, guides) from the
 * shops' own blogs and writes `constants/editorial/stories.json`, which the
 * magazine-style landing reads.
 *
 * Only what an aggregator should take: the headline, a short excerpt (the
 * post's own summary or first sentences, capped), the cover image and a link
 * back to the full post on the shop's site. Never the full article.
 *
 *   npm run fetch:stories
 *
 * Network only — reads public Shopify blog Atom feeds; writes one JSON file.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'constants/editorial/stories.json');
const BLOG_PATHS = ['blogs/news', 'blogs/journal', 'blogs/blog', 'blogs/edit', 'blogs/the-edit', 'blogs/editorial', 'blogs/stories'];
const PER_SHOP = 4;
const MAX_AGE_DAYS = 540;

/** Shop list straight from `shopify.ts`, so there's one source of truth. */
function stores() {
  // The list moved to stores.ts; only shops priced in pounds are shown (SHOPIFY_STORES).
  const src = readFileSync(join(ROOT, 'constants/catalog/live/stores.ts'), 'utf8');
  const rx = /\{\s*retailerId:\s*'[^']+',\s*brand:\s*(['"])(.+?)\1,\s*domain:\s*'([^']+)'[^}]*\}/g;
  return [...src.matchAll(rx)].filter((m) => /currency:\s*'GBP'/.test(m[0])).map((m) => ({
    brand: m[2],
    domain: m[3],
    locale: /locale:\s*'([^']+)'/.exec(m[0])?.[1] ?? '',
    manchester: /city:\s*'Manchester'/.test(m[0]),
  }));
}

const decode = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&#8217;/g, "'")
    .replace(/&amp;/g, '&');
const text = (html) =>
  decode(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Shroo is English throughout. Shops with an English storefront are read
 * through it (`locale` in `shopify.ts`); anything that still comes back in
 * another language is dropped rather than shown.
 */
const FOREIGN = /\b(pour|avec|découvrez|nouvelle|collection été|livraison|boutique officielle|und|für|mit|para|con|nuevo|nuova)\b/i;
const isEnglish = (s) => !FOREIGN.test(s);

/** Up to `max` characters, ending on a whole sentence where possible. */
function excerpt(s, max = 170) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sentence = cut.lastIndexOf('. ');
  return sentence > 60 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

/** Not stories: placeholders, store admin pages, policies. */
const JUNK = /\b(example blog post|eligible for return|returns?|refund|shipping|delivery|faq|terms|privacy|gift card|size guide|store locator|careers|we'?re hiring|competition terms|clearance|breasts?|strapless bra|bra fitting|apple pie|recipe)\b/i;

/**
 * How "front page" a story is: lookbooks, campaigns, collections, collabs and
 * features lead; how-to and care guides come last. Used to order the file, so
 * the landing takes its cover stories from the top.
 */
function editorialScore(title) {
  let score = 0;
  if (/\b(lookbook|campaign|collection|drop|gallery|edit|season|aw\d\d|ss\d\d|pop-?up|store|x |collab|welcomes|feature|premiere|stories|maison|soul|elevate|weekend|wear test)\b|\/|"/i.test(title)) score += 2;
  if (/\b(guide|how to|tips|care|what colours|should your|why )\b/i.test(title)) score -= 1;
  return score;
}

/**
 * A post's share preview — the `og:image` / `og:description` a shop publishes
 * for exactly this purpose (link previews). Used when the feed itself carries
 * no image or no summary (Percival's feed is titles and links only).
 */
async function preview(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Shroo stories)' }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return {};
    const html = (await res.text()).slice(0, 400_000);
    const meta = (prop) =>
      new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i').exec(html)?.[1] ??
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i').exec(html)?.[1];
    return { image: meta('og:image'), description: meta('og:description') ?? meta('description') };
  } catch {
    return {};
  }
}

function parseFeed(xml, brand, domain) {
  const out = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const title = text(/<title[^>]*>([\s\S]*?)<\/title>/.exec(e)?.[1] ?? '');
    const link = /<link[^>]*rel="alternate"[^>]*href="([^"]+)"/.exec(e)?.[1] ?? /<link[^>]*href="([^"]+)"/.exec(e)?.[1];
    const published = /<published>([^<]+)<\/published>/.exec(e)?.[1] ?? /<updated>([^<]+)<\/updated>/.exec(e)?.[1];
    const summary = /<summary[^>]*>([\s\S]*?)<\/summary>/.exec(e)?.[1];
    const content = /<content[^>]*>([\s\S]*?)<\/content>/.exec(e)?.[1] ?? '';
    const image = /<img[^>]+src="([^"]+)"/.exec(decode(content))?.[1] ?? /<media:thumbnail[^>]+url="([^"]+)"/.exec(e)?.[1];
    if (!title || !link || JUNK.test(title)) continue;
    const date = published ? new Date(published) : undefined;
    if (date && Date.now() - date.getTime() > MAX_AGE_DAYS * 86400e3) continue;
    out.push({ brand, title, body: text(summary || content), image, url: link, published: date?.toISOString(), domain });
  }
  return out;
}

async function fetchFeed(domain, locale) {
  for (const path of BLOG_PATHS) {
    try {
      const res = await fetch(`https://${domain}${locale}/${path}.atom`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Shroo stories)' },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const xml = await res.text();
      if (xml.includes('<entry>')) return xml;
    } catch {
      /* try the next path */
    }
  }
  return null;
}

const absolute = (img, domain) => (img?.startsWith('//') ? `https:${img}` : img?.startsWith('/') ? `https://${domain}${img}` : img);

/** Fill in a missing image or excerpt from the post's share preview; drop it if it still has no image. */
async function complete(entry) {
  let { image, body } = entry;
  if (!image || body.length < 40) {
    const p = await preview(entry.url);
    image ??= p.image;
    if (body.length < 40 && p.description) body = text(p.description);
  }
  image = absolute(image, entry.domain);
  if (!image) return null;
  if (!isEnglish(entry.title) || (body && !isEnglish(body))) return null;
  return { brand: entry.brand, title: entry.title, excerpt: body ? excerpt(body) : '', image, url: entry.url, published: entry.published };
}

/**
 * Manchester's own culture press and institutions — the arts, fashion and
 * design side only (food, drink and news are left to them). Each is read
 * from its public feed; same rules as the shops: headline, a short excerpt,
 * the cover image, a link to the full piece.
 */
// Switched off (Dec 2026): republishing these publishers' excerpts and photos
// needs their permission. Once a publisher agrees, move its line back into
// MANCHESTER_SOURCES and add its name to PERMITTED_PRESS in
// constants/editorial/stories.ts.
const MANCHESTER_SOURCES = [];
const MANCHESTER_SOURCES_NEEDING_PERMISSION = [
  { brand: 'Creative Tourist', feed: 'https://www.creativetourist.com/feed/', domain: 'www.creativetourist.com', filter: true },
  { brand: "Manchester's Finest", feed: 'https://www.manchestersfinest.com/feed/', domain: 'www.manchestersfinest.com', filter: true },
  { brand: 'Afflecks', feed: 'https://afflecks.com/blogs/news.atom', domain: 'afflecks.com', filter: false },
  { brand: 'I Love Manchester', feed: 'https://ilovemanchester.com/feed', domain: 'ilovemanchester.com', filter: true },
  { brand: 'Manchester Wire', feed: 'https://manchesterwire.co.uk/feed/', domain: 'manchesterwire.co.uk', filter: true },
  { brand: 'Secret Manchester', feed: 'https://secretmanchester.com/feed/', domain: 'secretmanchester.com', filter: true },
  { brand: 'The Meteor', feed: 'https://themeteor.org/feed/', domain: 'themeteor.org', filter: true },
  // A Manchester music venue — every post is the city's music scene, so no topic filter.
  { brand: 'Band on the Wall', feed: 'https://bandonthewall.org/feed/', domain: 'bandonthewall.org', filter: false },
];
const ARTSY = /\b(literature|books?|poetry|dance|performance|opera|architecture|talks?|lectures?|art|artist|exhibition|gallery|galleries|fashion|style|design|designer|vintage|market|makers?|craft|festival|music|gig|record|theatre|film|cinema|photograph\w*|museum|studio|print|zine|street|culture|creative|wear|clothing|boutique|independent|shops?|shopping|whitworth|home mcr|afflecks|northern quarter|ancoats)\b/i;
const NOT_ARTSY = /\b(restaurants?|food|foodie|drinks?|bars?|pubs?|brunch|dinner|recipes?|cocktails?|sangria|coffee|pizza|burgers?|deli|wine|beer|eat|eating|tapas|yoga|property|house prices|crime|police|supermarket|council|traffic|weather|football|premier league|day trip|weekend in|holidays?|escapes|jet2|flights?|travel)\b/i;
/** Culture-press stories must actually be about Manchester. */
const IN_MANCHESTER = /\b(manchester|mcr|salford|ancoats|northern quarter|stockport|chorlton|didsbury|mediacity|castlefield|spinningfields|aviva studios|factory international|whitworth|afflecks)\b/i;

/** RSS 2.0 items → the same rough shape `parseFeed` gives Atom entries. */
function parseRss(xml, brand, domain) {
  const out = [];
  for (const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const e = m[1];
    const title = text(/<title[^>]*>([\s\S]*?)<\/title>/.exec(e)?.[1] ?? '');
    const link = text(/<link>([\s\S]*?)<\/link>/.exec(e)?.[1] ?? '');
    const pub = /<pubDate>([^<]+)<\/pubDate>/.exec(e)?.[1];
    const content = /<content:encoded>([\s\S]*?)<\/content:encoded>/.exec(e)?.[1] ?? '';
    const description = /<description>([\s\S]*?)<\/description>/.exec(e)?.[1] ?? '';
    const image =
      /<media:content[^>]+url="([^"]+)"/.exec(e)?.[1] ??
      /<enclosure[^>]+url="([^"]+)"/.exec(e)?.[1] ??
      /<img[^>]+src="([^"]+)"/.exec(decode(content || description))?.[1];
    if (!title || !link) continue;
    const date = pub ? new Date(pub) : undefined;
    if (date && Date.now() - date.getTime() > MAX_AGE_DAYS * 86400e3) continue;
    out.push({ brand, title, body: text(description || content), image, url: link, published: date?.toISOString(), domain });
  }
  return out;
}

const stories = [];
// Last run's stories, kept for any source that can't be reached this time
// (a feed that's down or slow) — so a blip never empties a section or
// changes the cover. Still subject to MAX_AGE_DAYS.
let previous = [];
try {
  previous = JSON.parse(readFileSync(OUT, 'utf8')).stories ?? [];
} catch {
  /* first run */
}
const unreachable = new Set();
const recent = (st) => !st.published || Date.now() - new Date(st.published).getTime() <= MAX_AGE_DAYS * 86400e3;
for (const { brand, domain, locale, manchester } of stores()) {
  const xml = await fetchFeed(domain, locale);
  // No feed at all from a shop that had stories last time: treat it as down.
  if (!xml && previous.some((st) => st.brand === brand)) unreachable.add(brand);
  const got = [];
  for (const entry of xml ? parseFeed(xml, brand, domain) : []) {
    if (got.length >= PER_SHOP) break;
    const story = await complete(entry);
    if (story) got.push(story);
  }
  // A shop-wide blurb used as every post's description ("Discover the latest…
  // International shipping.") isn't an excerpt of the story — drop it.
  const seen = got.map((g) => g.excerpt).filter((e, i, all) => e && all.indexOf(e) !== i);
  for (const g of got) if (seen.includes(g.excerpt)) g.excerpt = '';
  for (const g of got) if (manchester) g.manchester = true;
  stories.push(...got);
  console.log(`${brand.padEnd(20)} ${got.length} stories${got[0] ? `  — "${got[0].title}"` : ''}`);
}

for (const src of MANCHESTER_SOURCES) {
  let xml = null;
  try {
    const res = await fetch(src.feed, { headers: { 'User-Agent': 'Mozilla/5.0 (Shroo stories)' }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) xml = await res.text();
  } catch {
    /* unreachable — handled below */
  }
  if (!xml) unreachable.add(src.brand);
  const entries = !xml ? [] : xml.includes('<entry>') ? parseFeed(xml, src.brand, src.domain) : parseRss(xml, src.brand, src.domain);
  const got = [];
  for (const entry of entries) {
    if (got.length >= 6) break;
    const about = `${entry.title} ${entry.body}`;
    if (src.filter && (!ARTSY.test(about) || NOT_ARTSY.test(entry.title) || !IN_MANCHESTER.test(about))) continue;
    const story = await complete(entry);
    if (story) got.push({ ...story, manchester: true });
  }
  stories.push(...got);
  console.log(`${src.brand.padEnd(20)} ${got.length} Manchester stories${got[0] ? `  — "${got[0].title}"` : ''}`);
}
for (const brand of unreachable) {
  const kept = previous.filter((st) => st.brand === brand && recent(st));
  stories.push(...kept);
  console.log(`${brand.padEnd(20)} unreachable — kept ${kept.length} stories from the last run`);
}
// One copy of each story — shops sometimes post the same thing twice (with a typo).
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
const seenTitles = new Set();
for (let i = stories.length - 1; i >= 0; i--) {
  const k = norm(stories[i].title);
  if (seenTitles.has(k)) stories.splice(i, 1);
  else seenTitles.add(k);
}
stories.sort((a, b) => editorialScore(b.title) - editorialScore(a.title) || (b.published ?? '').localeCompare(a.published ?? ''));
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify({ fetchedAt: new Date().toISOString(), stories }, null, 2)}\n`);
console.log(`\n${stories.length} stories → ${OUT.replace(ROOT + '/', '')}`);
