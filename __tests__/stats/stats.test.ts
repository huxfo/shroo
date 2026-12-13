/**
 * Anonymous stats: what the site may send, what the server keeps, and the
 * utm_source=shroo tag on links to shops.
 */
import { cleanTerm, isRobot, parseEvents, recordEvents } from '../../functions/_lib/stats';
import { renderShopPage, renderStatsPage, sinceDay } from '../../functions/_lib/statsPage';
import { affiliateUrl, withShrooTag } from '@/constants/affiliate';

describe('parseEvents', () => {
  it('keeps known kinds and listed shops, drops everything else', () => {
    const out = parseEvents({
      events: [
        { kind: 'buy', shop: 'jigsaw', valueMinor: 5500 },
        { kind: 'hack', shop: 'Jigsaw' },
        { kind: 'view', shop: 'Not A Real Shop' },
        { kind: 'cart', shop: 'Jigsaw', valueMinor: 99_999_999, items: 3 },
        'nonsense',
      ],
    });
    expect(out).toEqual([
      { kind: 'buy', shop: 'Jigsaw', valueMinor: 5500, items: 1, term: '' },
      { kind: 'view', shop: '', valueMinor: 0, items: 1, term: '' },
      { kind: 'cart', shop: 'Jigsaw', valueMinor: 0, items: 3, term: '' },
    ]);
  });

  it('takes at most 20 events a request', () => {
    expect(parseEvents({ events: Array.from({ length: 50 }, () => ({ kind: 'visit' })) })).toHaveLength(20);
  });

  it('keeps search words only for searches', () => {
    expect(parseEvents({ events: [{ kind: 'view', term: 'secret' }] })[0].term).toBe('');
    // A tagged arrival keeps its tag in the shop column, and only a clean one.
    expect(parseEvents({ events: [{ kind: 'arrival', from: 'sticker/models' }] })[0].shop).toBe('sticker/models');
    expect(parseEvents({ events: [{ kind: 'arrival', from: 'Jigsaw' }, { kind: 'arrival', from: '<x>' }] })).toEqual([]);
    expect(parseEvents({ events: [{ kind: 'search', term: '  Tall   JEANS!! ' }] })[0].term).toBe('tall jeans');
  });
});

describe('cleanTerm', () => {
  it('never keeps an email address or a long number', () => {
    expect(cleanTerm('me@example.com')).toBe('');
    expect(cleanTerm('call 07700 900123')).toBe('');
    expect(cleanTerm('size 12 dress')).toBe('size 12 dress');
    expect(cleanTerm('07700900123')).toBe('');
  });
});

describe('isRobot', () => {
  it('ignores crawlers and headless browsers', () => {
    expect(isRobot('Googlebot/2.1')).toBe(true);
    expect(isRobot('HeadlessChrome/120')).toBe(true);
    expect(isRobot(null)).toBe(true);
    expect(isRobot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1')).toBe(false);
  });
});

describe('recordEvents', () => {
  it('adds to daily totals in one batch, plus the search words', async () => {
    const binds: unknown[][] = [];
    const db = {
      prepare: (sql: string) => ({ bind: (...v: unknown[]) => (binds.push([sql.includes('stats_searches') ? 'search' : 'daily', ...v]), {}) }),
      batch: jest.fn(async () => []),
    };
    await recordEvents(db as never, parseEvents({ events: [{ kind: 'search', term: 'linen shirt' }, { kind: 'buy', shop: 'Jigsaw', valueMinor: 4000 }] }), new Date('2026-12-09T10:00:00Z'));
    expect(db.batch).toHaveBeenCalledTimes(1);
    expect(binds).toEqual([
      ['daily', '2026-12-09', 'search', '', 1, 0],
      ['daily', '2026-12-09', 'buy', 'Jigsaw', 1, 4000],
      ['search', '2026-12-09', 'linen shirt'],
    ]);
  });
});

describe('stats page', () => {
  it('shows the funnel as a share of visits and escapes what it prints', () => {
    const html = renderStatsPage({
      days: 30,
      by: 'day',
      totals: [
        { kind: 'visit', n: 200, items: 200, value_minor: 0 },
        { kind: 'reach_buy', n: 10, items: 10, value_minor: 0 },
        { kind: 'buy', n: 12, items: 12, value_minor: 60000 },
      ],
      periods: [{ period: '2026-12-09', kind: 'visit', n: 200 }],
      shops: [{ shop: 'Jigsaw', kind: 'buy', n: 12, value_minor: 60000 }],
      searches: [{ term: '<script>', n: 3 }],
      arrivals: [{ source: 'sticker/laptop', n: 20 }],
    });
    expect(html).toContain('sticker/laptop');
    expect(html).toContain('10.0%');
    expect(html).toContain('5.0%');
    // Shroo only sees the click, so £ is the price of what was clicked, never a checkout or sale.
    expect(html).toContain('£600.00');
    expect(html).toContain('£ of pieces clicked');
    expect(html).not.toMatch(/checkout|bought|worth/i);
    expect(html).toContain('shop=Jigsaw');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('shows one shop by day, with the price of what was clicked', () => {
    const html = renderShopPage('A&B', 7, 'day', [
      { period: '2026-12-12', kind: 'buy', n: 2, items: 2, value_minor: 18700 },
      { period: '2026-12-12', kind: 'view', n: 5, items: 5, value_minor: 0 },
    ]);
    expect(html).toContain('A&amp;B');
    expect(html).toContain('£187.00');
    expect(html).toContain('shop=A%26B');
    expect(html).not.toMatch(/checkout|bought|worth/i);
  });

  it('counts back whole days', () => {
    expect(sinceDay(7, new Date('2026-12-09T12:00:00Z'))).toBe('2026-12-03');
    expect(sinceDay(null)).toBe('0000-00-00');
  });
});

describe('withShrooTag', () => {
  it('tags links to listed shops, keeping their own query', () => {
    expect(withShrooTag('https://www.jigsaw-online.com/products/coat?variant=1', 'buy')).toBe(
      'https://www.jigsaw-online.com/products/coat?variant=1&utm_source=shroo&utm_medium=referral&utm_campaign=buy',
    );
  });

  it('leaves other links alone', () => {
    expect(withShrooTag('https://www.theguardian.com/story', 'buy')).toBe('https://www.theguardian.com/story');
  });

  it('survives the affiliate wrapping intact', () => {
    const tagged = withShrooTag('https://www.jigsaw-online.com/cart/123:1', 'cart');
    const wrapped = affiliateUrl(tagged, { sovrnKey: 'k' });
    expect(decodeURIComponent(new URL(wrapped).searchParams.get('u') ?? '')).toBe(tagged);
  });
});
