import { buyLinkFields, cartLinkFields, cleanBuyer, e164, EMPTY_BUYER } from '@/constants/buyerDetails';
import { shrooCheckoutUrl } from '@/constants/shopCheckoutShops';

const SAM = {
  ...EMPTY_BUYER,
  email: 'sam@example.com',
  firstName: 'Sam',
  lastName: 'Test',
  phone: '07700 900123',
  address1: '1 Test Street',
  city: 'Manchester',
  postcode: 'm4 7ep',
};

describe('delivery details typed on shroo', () => {
  it('fills in a buy link with Shopify’s field names', () => {
    const f = Object.fromEntries(buyLinkFields(SAM));
    expect(f['buyer/email']).toBe('sam@example.com');
    expect(f['buyer/phone_number']).toBe('+447700900123');
    expect(f['fulfillment/methods/0/type']).toBe('shipping');
    expect(f['fulfillment/methods/0/destinations/0/postal_code']).toBe('M4 7EP');
    expect(f['fulfillment/methods/0/destinations/0/address_country']).toBe('GB');
  });

  it('leaves a half-typed address out', () => {
    const f = Object.fromEntries(buyLinkFields({ ...SAM, postcode: 'M4' }));
    expect(f['fulfillment/methods/0/type']).toBeUndefined();
    expect(f['buyer/email']).toBe('sam@example.com');
  });

  it('fills in an older cart link with checkout[...] fields', () => {
    const f = Object.fromEntries(cartLinkFields(SAM));
    expect(f['checkout[shipping_address][zip]']).toBe('M4 7EP');
    expect(f['checkout[email]']).toBe('sam@example.com');
  });

  it('puts the details on the checkout link only as it opens', () => {
    const buy = new URL(shrooCheckoutUrl('https://shop.example/buy/123:1', { details: SAM }));
    expect(buy.searchParams.get('fulfillment/methods/0/destinations/0/street_address')).toBe('1 Test Street');
    const cart = new URL(shrooCheckoutUrl('https://shop.example/cart/123:1', { details: SAM }));
    expect(cart.searchParams.get('checkout[shipping_address][city]')).toBe('Manchester');
    expect(shrooCheckoutUrl('https://shop.example/buy/123:1')).not.toContain('fulfillment');
  });

  it('cleans what it reads back and only takes UK phone numbers', () => {
    expect(cleanBuyer({ email: '  a@b.co ', evil: 'x' })).toEqual({ ...EMPTY_BUYER, email: 'a@b.co' });
    expect(e164('+1 555 0100')).toBe('');
  });
});
