import { isBot, normaliseInstagram, normaliseWebsite, parseModelSignup, parseShopApplication, parseSubscriber } from '@/functions/_lib/forms';

/** The server's checks on both sign-up forms (`functions/_lib/forms.ts`). */

describe('parseSubscriber', () => {
  it('accepts an email with consent, lower-casing it and trimming name and city', () => {
    expect(parseSubscriber({ email: ' Sam@Example.COM ', firstName: ' Sam ', city: 'Manchester ', consent: true })).toEqual({
      ok: true,
      value: { email: 'sam@example.com', firstName: 'Sam', city: 'Manchester' },
    });
  });

  it('needs consent to be exactly true — not "true", not 1, not missing', () => {
    for (const consent of [undefined, 'true', 1, false]) expect(parseSubscriber({ email: 'a@b.com', consent })).toMatchObject({ ok: false, field: 'consent' });
  });

  it('rejects a bad email', () => {
    expect(parseSubscriber({ email: 'nope', consent: true })).toMatchObject({ ok: false, field: 'email' });
  });

  it('caps long fields and ignores non-strings', () => {
    const r = parseSubscriber({ email: 'a@b.com', firstName: 'x'.repeat(500), city: { evil: true }, consent: true });
    expect(r.ok && r.value.firstName.length).toBe(60);
    expect(r.ok && r.value.city).toBe('');
  });
});

const goodShop = {
  shopName: 'Yards Store',
  website: 'YardsStore.com/',
  contactName: 'Alex',
  email: 'alex@yardsstore.com',
  city: 'Manchester',
  sells: 'Menswear and our own label',
  instagram: 'https://instagram.com/yardsstore/',
  onShopify: 'yes',
  priceRange: '£75–£150',
  sizes: ['tall', 'standard sizes', 'tall', 'made up'],
  physicalShop: 'yes',
  listingConsent: true,
};

describe('parseShopApplication', () => {
  it('accepts a full application and tidies it', () => {
    const r = parseShopApplication(goodShop);
    expect(r).toEqual({
      ok: true,
      value: expect.objectContaining({ website: 'https://yardsstore.com', instagram: '@yardsstore', sizes: ['tall', 'standard sizes'], onShopify: 'yes', physicalShop: 'yes' }),
    });
  });

  it('requires permission to list', () => {
    expect(parseShopApplication({ ...goodShop, listingConsent: false })).toMatchObject({ ok: false, field: 'listingConsent' });
  });

  it.each(['shopName', 'website', 'contactName', 'email', 'city', 'sells'])('requires %s', (field) => {
    expect(parseShopApplication({ ...goodShop, [field]: '' })).toMatchObject({ ok: false, field });
  });

  it('drops unknown choices rather than storing them', () => {
    const r = parseShopApplication({ ...goodShop, onShopify: 'maybe', priceRange: 'free', physicalShop: 'kind of' });
    expect(r.ok && [r.value.onShopify, r.value.priceRange, r.value.physicalShop]).toEqual(['not sure', '', '']);
  });

  it('refuses an Instagram handle that can’t be one', () => {
    expect(parseShopApplication({ ...goodShop, instagram: 'not a handle!!' })).toMatchObject({ ok: false, field: 'instagram' });
  });
});

describe('normalisers', () => {
  it('normaliseWebsite', () => {
    expect(normaliseWebsite('shop.co.uk')).toBe('https://shop.co.uk');
    expect(normaliseWebsite('http://WWW.Shop.co.uk/women')).toBe('https://www.shop.co.uk/women');
    expect(normaliseWebsite('javascript:alert(1)')).toBe('');
    expect(normaliseWebsite('localhost')).toBe('');
  });
  it('normaliseInstagram', () => {
    expect(normaliseInstagram('@shop.name')).toBe('@shop.name');
    expect(normaliseInstagram('www.instagram.com/shop_name')).toBe('@shop_name');
    expect(normaliseInstagram('https://www.instagram.com/shop_name?hl=en')).toBe('@shop_name');
    expect(normaliseInstagram('shop name')).toBe('');
  });
  it('isBot', () => {
    expect(isBot({ leave_this_empty: 'x' })).toBe(true);
    expect(isBot({ leave_this_empty: '' })).toBe(false);
    expect(isBot({})).toBe(false);
  });
});

describe('parseModelSignup', () => {
  const ok = { firstName: ' Jo ', email: 'JO@uni.ac.uk', instagram: '@jo', over18: true, consent: true };
  it('keeps first name, email, Instagram and an optional town, and nothing else', () => {
    expect(parseModelSignup({ ...ok, photo: 'data:image/png;base64,xx' })).toEqual({ ok: true, value: { firstName: 'Jo', email: 'jo@uni.ac.uk', instagram: '@jo', city: '' } });
  });
  it('needs both ticks to be a real yes', () => {
    expect(parseModelSignup({ ...ok, over18: 'true' })).toMatchObject({ ok: false, field: 'over18' });
    expect(parseModelSignup({ ...ok, consent: undefined })).toMatchObject({ ok: false, field: 'consent' });
  });
});
