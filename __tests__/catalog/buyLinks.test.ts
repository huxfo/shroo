import {
  buyEndpointFromProfile,
  buyHosts,
  buyPermalink,
  isBuyLink,
  storeDomainForBuyHost,
  withBuyDetails,
} from '@/constants/catalog/live/buyLinks';

const ENDPOINTS = { 'room14menswear.co.uk': 'https://room14menswear.co.uk/buy', 'shop.example.com': 'https://checkout.example.com/buy' };

describe('buyEndpointFromProfile', () => {
  it('reads the permalink capability from a UCP profile', () => {
    const profile = {
      ucp: {
        version: '2026-04-08',
        capabilities: {
          'dev.ucp.shopping.cart': [{ version: '2026-04-08' }],
          'dev.ucp.shopping.permalink': [{ version: '2026-04-08', config: { endpoint: 'https://room14menswear.co.uk/buy/' } }],
        },
      },
    };
    expect(buyEndpointFromProfile(profile)).toBe('https://room14menswear.co.uk/buy');
  });

  it('reads the list-of-capabilities shape too', () => {
    const profile = { ucp: { capabilities: [{ name: 'dev.ucp.shopping.permalink', config: { endpoint: 'https://a.example/buy' } }] } };
    expect(buyEndpointFromProfile(profile)).toBe('https://a.example/buy');
  });

  it('refuses a profile with no buy links, or an endpoint that is not plain https', () => {
    expect(buyEndpointFromProfile({ ucp: { capabilities: {} } })).toBeUndefined();
    expect(buyEndpointFromProfile(null)).toBeUndefined();
    for (const endpoint of ['http://a.example/buy', 'https://a.example/buy?x=1', 'javascript:alert(1)', 42]) {
      expect(buyEndpointFromProfile({ ucp: { capabilities: { 'dev.ucp.shopping.permalink': [{ config: { endpoint } }] } } })).toBeUndefined();
    }
  });
});

describe('buyPermalink', () => {
  it('builds {endpoint}/{variant}:{qty},… for a shop with an endpoint', () => {
    expect(buyPermalink('room14menswear.co.uk', [{ variantId: 111, quantity: 2 }, { variantId: 222, quantity: 0 }], ENDPOINTS)).toBe(
      'https://room14menswear.co.uk/buy/111:2,222:1',
    );
  });

  it('is undefined with no endpoint (the /cart link is used) or no lines', () => {
    expect(buyPermalink('other.example', [{ variantId: 1, quantity: 1 }], ENDPOINTS)).toBeUndefined();
    expect(buyPermalink('room14menswear.co.uk', [], ENDPOINTS)).toBeUndefined();
  });
});

describe('isBuyLink', () => {
  it('tells buy links from cart links', () => {
    expect(isBuyLink('https://room14menswear.co.uk/buy/1:1,2:3')).toBe(true);
    expect(isBuyLink('https://room14menswear.co.uk/buy/1:1?buyer/email=a%40b.co')).toBe(true);
    expect(isBuyLink('https://room14menswear.co.uk/cart/1:1')).toBe(false);
    expect(isBuyLink('https://room14menswear.co.uk/products/buy')).toBe(false);
    expect(isBuyLink('not a url')).toBe(false);
  });
});

describe('withBuyDetails', () => {
  const link = 'https://room14menswear.co.uk/buy/111:1';
  const query = (url: string) => url.split('?')[1].split('&');

  it('adds Shroo attribution and UK delivery, keys with literal slashes', () => {
    expect(query(withBuyDetails(link, { campaign: 'checkout' }))).toEqual([
      'attribution/utm_source=shroo',
      'attribution/utm_medium=referral',
      'attribution/utm_campaign=checkout',
      'attribution/referring_domain=shroo.uk',
      'context/address_country=GB',
    ]);
  });

  it('fills in a valid email, percent-encoded', () => {
    expect(withBuyDetails(link, { campaign: 'checkout', email: ' sam+x@example.com ' })).toContain('buyer/email=sam%2Bx%40example.com');
    expect(withBuyDetails(link, { campaign: 'checkout', email: 'not-an-email' })).not.toContain('buyer/email');
    expect(withBuyDetails(link, { campaign: 'checkout', email: null })).not.toContain('buyer/email');
  });

  it('never repeats a key (Shopify would drop every detail), even when run twice', () => {
    const once = withBuyDetails(link, { campaign: 'cart' });
    const twice = withBuyDetails(once, { campaign: 'checkout', email: 'a@b.co' });
    const keys = query(twice).map((p) => p.split('=')[0]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(twice).toContain('attribution/utm_campaign=checkout');
  });

  it('leaves a non-buy link alone', () => {
    expect(withBuyDetails('https://room14menswear.co.uk/cart/1:1', { campaign: 'x', email: 'a@b.co' })).toBe('https://room14menswear.co.uk/cart/1:1');
  });

  it('drops the email rather than go over Shopify’s 2,048-byte limit', () => {
    const long = `https://room14menswear.co.uk/buy/${Array.from({ length: 141 }, (_, i) => `${1000000000 + i}:1`).join(',')}`;
    const out = withBuyDetails(long, { campaign: 'checkout', email: 'someone@example.com' });
    expect(out.length).toBeLessThanOrEqual(2048);
    expect(out).not.toContain('buyer/email');
    expect(out).toContain('attribution/utm_source=shroo');
  });
});

describe('buy hosts', () => {
  it('maps an endpoint host back to its shop', () => {
    expect(storeDomainForBuyHost('room14menswear.co.uk', ENDPOINTS)).toBe('room14menswear.co.uk');
    expect(storeDomainForBuyHost('checkout.example.com', ENDPOINTS)).toBe('shop.example.com');
    expect(storeDomainForBuyHost('nope.example', ENDPOINTS)).toBeUndefined();
    expect(buyHosts(ENDPOINTS)).toEqual(['room14menswear.co.uk', 'checkout.example.com']);
  });
});
