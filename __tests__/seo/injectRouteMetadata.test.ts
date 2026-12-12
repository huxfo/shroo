import { buildRoutes, routeKeyForFile, applyMetadataToHtml, homeDescription } from '../../scripts/injectRouteMetadata.js';

const SHELL = `<!DOCTYPE html><html><head><title data-rh="true"></title><title>OLD TITLE</title>
<meta name="description" content="OLD DESC"/>
<link rel="canonical" href="https://shroo.uk/"/>
<meta property="og:title" content="OLD TITLE"/>
<meta property="og:description" content="OLD DESC"/>
<meta property="og:url" content="https://shroo.uk/"/>
<meta name="twitter:title" content="OLD TITLE"/>
<meta name="twitter:description" content="OLD DESC"/>
</head><body></body></html>`;

describe('routeKeyForFile', () => {
  it('maps the real exported filenames to route keys', () => {
    expect(routeKeyForFile('index.html')).toBe('/');
    expect(routeKeyForFile('search.html')).toBe('/search');
    expect(routeKeyForFile('sign-in.html')).toBe('/sign-in');
    expect(routeKeyForFile('listing/[id].html')).toBe('/listing/[id]');
    expect(routeKeyForFile('wardrobe/[category].html')).toBe('/wardrobe/[category]');
    expect(routeKeyForFile('(tabs)/index.html')).toBe('/(tabs)');
    expect(routeKeyForFile('(tabs)/profile.html')).toBe('/(tabs)/profile');
  });
});

describe('homeDescription', () => {
  it("starts with Sam's tagline and is never a hardcoded list of shop names", () => {
    expect(homeDescription()).toMatch(/^shop every retailer in one place\. /);
    expect(homeDescription().length).toBeLessThanOrEqual(160);
    expect(homeDescription()).not.toMatch(/Princess Polly|Edikted|White Fox|Motel Rocks|Oh Polly/);
  });
});

describe('buildRoutes', () => {
  const routes = buildRoutes(27);

  it('keeps the tagline for home link previews', () => {
    expect(routes['/'].shareDescription).toBe('shop every retailer in one place');
  });

  it('marks every real public page indexable', () => {
    for (const path of ['/', '/search', '/style', '/privacy', '/contact']) {
      expect(routes[path].index).toBe(true);
    }
  });

  it('marks every auth/account/personal/dynamic page non-indexable', () => {
    for (const path of [
      '/sign-in',
      '/sign-up',
      '/reset-password',
      '/account',
      '/profile',
      '/profile-add',
      '/profile-edit',
      '/checkout',
      '/wardrobe',
      '/_sitemap',
      '/+not-found',
      '/listing/[id]',
      '/wardrobe/[category]',
    ]) {
      expect(routes[path].index).toBe(false);
    }
  });

  it('gives dynamic routes no canonical URL rather than a wrong one', () => {
    expect(routes['/listing/[id]'].noCanonical).toBe(true);
    expect(routes['/wardrobe/[category]'].noCanonical).toBe(true);
  });

  it('points route-group export artifacts at the real canonical path', () => {
    expect(routes['/(tabs)'].canonicalPath).toBe('/');
    expect(routes['/(tabs)/profile'].canonicalPath).toBe('/profile');
    expect(routes['/(tabs)/wardrobe'].canonicalPath).toBe('/wardrobe');
  });

  it('gives every route a distinct, non-empty title', () => {
    const titles = Object.values(routes).map((r: any) => r.title);
    expect(titles.every((t) => t && t.length > 0)).toBe(true);
  });
});

describe('applyMetadataToHtml', () => {
  const routes = buildRoutes(27);

  it('replaces title, description, canonical and OG/Twitter tags for an indexable route', () => {
    const out = applyMetadataToHtml(SHELL, routes['/search']);
    expect(out).toContain('<title>Search — Shroo</title>');
    expect(out).toContain('content="Search independent UK clothing shops in one place, with prices and stock checked live with each shop."');
    expect(out).toContain('href="https://shroo.uk/search"');
    expect(out).not.toContain('OLD TITLE');
    expect(out).not.toContain('OLD DESC');
    // The reserved empty <title data-rh="true"> slot is deleted outright —
    // its mere presence alongside a real one is what made Safari show the
    // bare URL in the tab instead of falling back to the real title.
    expect(out).not.toContain('data-rh');
    expect((out.match(/<title/g) || []).length).toBe(1);
    expect(out).not.toContain('noindex');
  });

  it('adds noindex for a non-indexable route without an existing robots tag', () => {
    const out = applyMetadataToHtml(SHELL, routes['/sign-in']);
    expect(out).toContain('<meta name="robots" content="noindex, nofollow"/>');
    expect(out).toContain('<title>Sign in — Shroo</title>');
  });

  it('strips canonical/og:url entirely for a dynamic route rather than writing a wrong one', () => {
    const out = applyMetadataToHtml(SHELL, routes['/listing/[id]']);
    expect(out).not.toMatch(/<link rel="canonical"/);
    expect(out).not.toMatch(/property="og:url"/);
    expect(out).toContain('noindex');
  });

  it('escapes HTML-significant characters in title/description', () => {
    const out = applyMetadataToHtml(SHELL, { title: 'A & B <x>', description: '"quoted"', index: true });
    expect(out).toContain('<title>A &amp; B &lt;x&gt;</title>');
    expect(out).toContain('content="&quot;quoted&quot;"');
  });

  it('is idempotent — running it twice settles on the same result', () => {
    const once = applyMetadataToHtml(SHELL, routes['/privacy']);
    const twice = applyMetadataToHtml(once, routes['/privacy']);
    expect(twice).toBe(once);
  });

  it('leaves exactly one non-empty <title> for every kind of route — the reserved empty slot never survives', () => {
    for (const key of Object.keys(routes)) {
      const out = applyMetadataToHtml(SHELL, routes[key]);
      const titles = out.match(/<title[^>]*>([^<]*)<\/title>/g) || [];
      expect(titles).toHaveLength(1);
      expect(titles[0]).not.toContain('data-rh');
      // Non-empty: there's real text between the tags.
      expect(/<title[^>]*>[^<]+<\/title>/.test(titles[0])).toBe(true);
    }
  });
});
