import { checksOutInShroo, IN_SHROO_CHECKOUT_SHOPS, shrooCheckoutUrl } from '@/constants/shopCheckoutShops';

describe('buying through shroo', () => {
  it('only opens checkout over shroo on the website, for listed shops', () => {
    const shop = IN_SHROO_CHECKOUT_SHOPS[0];
    expect(checksOutInShroo(shop, 'web')).toBe(true);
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
