import { checksOutInShroo, shrooCheckoutUrl } from '@/constants/shopCheckoutShops';

describe('buying through shroo', () => {
  it('opens checkout over shroo on the website, for every listed shop', () => {
    expect(checksOutInShroo('room-14', 'web')).toBe(true);
    expect(checksOutInShroo('steranko', 'web')).toBe(true);
    const shop = 'room-14';
    expect(checksOutInShroo(shop, 'ios')).toBe(false);
    expect(checksOutInShroo('not-a-listed-shop', 'web')).toBe(false);
    expect(checksOutInShroo(undefined, 'web')).toBe(false);
  });

  it('tags the cart so the order shows as coming from shroo', () => {
    const u = new URL(shrooCheckoutUrl('https://room14menswear.co.uk/cart/123:1'));
    expect(u.pathname).toBe('/cart/123:1');
    expect(u.searchParams.get('attributes[source]')).toBe('shroo');
    expect(u.searchParams.get('utm_source')).toBe('shroo');
    expect(u.searchParams.get('utm_campaign')).toBe('checkout');
  });
});
