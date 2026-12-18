jest.mock('@/constants/catalog/live/buyEndpoints.json', () => ({
  'room14menswear.co.uk': 'https://room14menswear.co.uk/buy',
}));

import { affiliateUrl, withShrooTag } from '@/constants/affiliate';
import { shrooCheckoutUrl } from '@/constants/shopCheckoutShops';
import { linesFromCartLink } from '@/constants/universalCheckoutShared';

const BUY = 'https://room14menswear.co.uk/buy/123:1,456:2';

describe('Shopify buy links through Shroo', () => {
  it('opens the checkout with Shroo attribution, UK delivery and the shopper’s email', () => {
    const url = shrooCheckoutUrl(BUY, { email: 'sam@example.com' });
    expect(url.startsWith(`${BUY}?`)).toBe(true);
    expect(url).toContain('attribution/utm_source=shroo');
    expect(url).toContain('attribution/utm_campaign=checkout');
    expect(url).toContain('context/address_country=GB');
    expect(url).toContain('buyer/email=sam%40example.com');
    // Cart attributes and plain utm keys aren't read by buy links, so none are sent.
    expect(url).not.toContain('attributes');
    expect(url).not.toMatch(/[?&]utm_source=/);
  });

  it('leaves the email off for a guest', () => {
    expect(shrooCheckoutUrl(BUY)).not.toContain('buyer/email');
  });

  it('tags a buy link opened on the shop’s site with attribution, never an email', () => {
    const tagged = withShrooTag(BUY, 'cart');
    expect(tagged).toContain('attribution/utm_campaign=cart');
    expect(tagged).not.toContain('buyer/email');
    // and the affiliate wrapping still carries it intact
    const wrapped = affiliateUrl(tagged, { sovrnKey: 'k' });
    expect(decodeURIComponent(new URL(wrapped).searchParams.get('u') ?? '')).toBe(tagged);
  });

  it('reads buy links back into lines for the one-payment checkout', () => {
    expect(linesFromCartLink(`${BUY}?attribution/utm_source=shroo`)).toEqual({
      domain: 'room14menswear.co.uk',
      lines: [
        { variantId: 123, quantity: 1 },
        { variantId: 456, quantity: 2 },
      ],
    });
    // a buy link on a host Shroo doesn't know isn't read
    expect(linesFromCartLink('https://unknown.example/buy/1:1')).toBeUndefined();
  });
});
