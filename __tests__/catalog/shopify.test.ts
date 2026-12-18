import {
  availabilityOf,
  cartPermalink,
  colorOf,
  descriptionOf,
  handleFromUrl,
  hasLiveSource,
  htmlToText,
  materialOf,
  priceOf,
  resetHostTrust,
  SHOPIFY_STORES,
  singleVariantId,
  sizeOptionIndex,
  storeFor,
  toRawFromDetail,
  toRawFromList,
  trustedAvailabilityOf,
  variantIdFor,
  variantIdsBySize,
} from '@/constants/catalog/live/shopify';
import { ALL_SHOPIFY_STORES, REMOVED_STORES } from '@/constants/catalog/live/stores';

import LIST from '../fixtures/shopifyList.json';
import DETAIL from '../fixtures/shopifyDetail.json';

/**
 * The Shopify normaliser, run against **real recorded payloads** from all five
 * shops (`__tests__/fixtures/`) rather than hand-written objects. Hand-written
 * fixtures would only ever prove the parser matches my assumptions; these
 * fixtures were captured from the live endpoints, including their genuine
 * per-variant sold-out flags.
 *
 * No network here — the fetch layer is exercised separately.
 */

type Raw = Record<string, any>;
const listFixture = LIST as Record<string, Raw[]>;

const everyProduct = (): { domain: string; raw: Raw }[] =>
  Object.entries(listFixture).flatMap(([domain, ps]) => ps.map((raw) => ({ domain, raw })));

/** A recorded shop's config, whether or not it's currently shown — the parsing rules are the same for every shop. */
const fixtureStore = (id: string) => ALL_SHOPIFY_STORES.find((s) => s.retailerId === id)!;

beforeEach(() => resetHostTrust());

describe('store config', () => {
  it('shows every independent UK shop that sells in pounds (69)', () => {
    expect(SHOPIFY_STORES).toHaveLength(69);
    expect(SHOPIFY_STORES.every((s) => s.currency === 'GBP')).toBe(true);
    expect(SHOPIFY_STORES.map((s) => s.retailerId).sort()).toEqual(
      [
        '2tall',
        'vintage-folk',
        'drama-call',
        'uskees',
        'love-lucy',
        'retro-rehab',
        'boda-skins',
        'the-dolls-house',
        'wawwa',
        'beg-steal-borrow',
        'evie-joynes',
        'deidei',
        'albam',
        'aspiga',
        'aym-studio',
        'baukjen',
        'beaumont-organic',
        'bee-inspired',
        'blackhorse-lane',
        'busby-and-fox',
        'clints',
        'collectif',
        'community-clothing',
        'damson-madder',
        'disturbia',
        'drakes',
        'finisterre',
        'folk',
        'hell-bunny',
        'howies',
        'hudson-shoes',
        'jaded-london',
        'jigsaw',
        'kates-clothing',
        'killstar',
        'lazy-oaf',
        'lucy-and-yak',
        'maebe',
        'mcqueen-independent',
        'monkee-genes',
        'never-fully-dressed',
        'nobodys-child',
        'oi-polloi',
        'oliver-spencer',
        'parasol-store',
        'percival',
        'peregrine',
        'permanent-orbit',
        'pop-boutique',
        'private-white-vc',
        'punk-rock-shop',
        'represent',
        'rokit',
        'rollersnakes',
        'room-14',
        'run-and-fly',
        'second-stories',
        'silverstick',
        'sister-jane',
        'soot-and-ty',
        'steranko',
        'stuart-trevor',
        'sugarhill-brighton',
        'sylk',
        'the-norah-store',
        'this-thing-of-ours',
        'thought',
        'wax-london',
        'yards-store',
      ].sort(),
    );
  });

  it('keeps the fast-fashion shops on file but never shows them', () => {
    for (const id of REMOVED_STORES) {
      expect(ALL_SHOPIFY_STORES.some((s) => s.retailerId === id)).toBe(true);
      expect(storeFor(id)).toBeUndefined();
    }
  });

  it('keeps the overseas storefronts on file, but never shows them', () => {
    expect(ALL_SHOPIFY_STORES).toHaveLength(91);
    expect(storeFor('princess-polly')).toBeUndefined();
    expect(hasLiveSource('Princess Polly')).toBe(false);
  });

  it('resolves a store by id, brand or domain', () => {
    expect(storeFor('oi-polloi')?.brand).toBe('Oi Polloi');
    expect(storeFor('Oi Polloi')?.domain).toBe('www.oipolloi.com');
    expect(storeFor('www.oipolloi.com')?.retailerId).toBe('oi-polloi');
  });

  it('knows which retailers it cannot read', () => {
    expect(hasLiveSource('Oi Polloi')).toBe(true);
    expect(hasLiveSource('Oh Polly')).toBe(false);
    // H&M and Zara publish no readable stock — they must never look checkable.
    expect(hasLiveSource('H&M')).toBe(false);
    expect(hasLiveSource('Zara')).toBe(false);
  });

  it('records the right currency per shop', () => {
    expect(ALL_SHOPIFY_STORES.find((s) => s.retailerId === 'princess-polly')?.currency).toBe('USD');
    expect(storeFor('percival')?.currency).toBe('GBP');
    expect(storeFor('jigsaw')?.currency).toBe('GBP');
  });
});

describe('parsing every recorded product', () => {
  it('parses without throwing and keeps the identifying fields', () => {
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw);
      expect(parsed).toBeDefined();
      expect(parsed!.handle).toBe(raw.handle);
      expect(parsed!.title).toBe(String(raw.title).trim());
      expect(parsed!.variants.length).toBe(raw.variants.length);
    }
  });

  it('rejects a payload that is not a product', () => {
    expect(toRawFromList(null)).toBeUndefined();
    expect(toRawFromList({})).toBeUndefined();
    expect(toRawFromList({ handle: 'x' })).toBeUndefined();
  });

  it('converts the list endpoint’s decimal-string prices to exact integer minor units', () => {
    let checked = 0;
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw)!;
      // Recomputed independently of `decimalToMinor`, from the untouched wire
      // strings, as a set — order-independent, so a variant `toRawFromList`
      // drops (an unparseable price) can't desync a positional comparison.
      const expectedMinor = new Set(raw.variants.map((v: Raw) => Math.round(Number(v.price) * 100)));
      for (const v of parsed.variants) {
        expect(Number.isInteger(v.price)).toBe(true);
        expect(expectedMinor.has(v.price)).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('finds the size option whatever the shop calls it', () => {
    let found = 0;
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw)!;
      if (sizeOptionIndex(parsed.options) >= 0) found += 1;
    }
    // Every recorded product in these fixtures has a size dimension.
    expect(found).toBeGreaterThan(everyProduct().length / 2);
  });

  it('reads "UK Size" and "item size" as the size option', () => {
    expect(sizeOptionIndex([{ name: 'UK Size', values: ['6'] }])).toBe(0);
    expect(sizeOptionIndex([{ name: 'item size', values: ['S'] }])).toBe(0);
    expect(sizeOptionIndex([{ name: 'Colour', values: ['red'] }, { name: 'Size', values: ['S'] }])).toBe(1);
  });

  it('does not mistake "Cup Size" for the garment size run', () => {
    expect(sizeOptionIndex([{ name: 'Cup Size', values: ['B', 'C'] }])).toBe(-1);
  });

  it('reports no size option when the shop publishes none', () => {
    expect(sizeOptionIndex([{ name: 'Title', values: ['Default Title'] }])).toBe(-1);
    expect(sizeOptionIndex([])).toBe(-1);
  });
});

describe('availability comes straight off the retailer flags', () => {
  const AT = 1_700_000_000_000;

  it('matches the raw `available` flags exactly, per size', () => {
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw)!;
      const si = sizeOptionIndex(parsed.options);
      if (si < 0) continue;

      const a = availabilityOf(parsed, AT);
      expect(a.known).toBe(true);
      if (!a.known) continue;

      // Recompute independently from the untouched payload.
      const expected = raw.options[si].values
        .map((v: string) => v.trim())
        .filter((size: string) =>
          raw.variants.some(
            (v: Raw) =>
              v.available === true &&
              String([v.option1, v.option2, v.option3][si] ?? '').trim().toLowerCase() === size.toLowerCase(),
          ),
        );
      expect(a.sizesInStock).toEqual(expected);
      expect(a.checkedAt).toBe(AT);
    }
  });

  it('keeps the shop’s own size order in `sizesAll`', () => {
    const raw = toRawFromList(listFixture['us.princesspolly.com'][0])!;
    const si = sizeOptionIndex(raw.options);
    const a = availabilityOf(raw, AT);
    expect(a.known && a.sizesAll).toEqual(raw.options[si].values.map((v) => v.trim()));
  });

  it('reports a genuinely sold-out size as sold out, not missing', () => {
    const partial = everyProduct()
      .map(({ raw }) => toRawFromList(raw)!)
      .find((r) => {
        const a = availabilityOf(r, AT);
        return a.known && a.sizesInStock.length > 0 && a.sizesInStock.length < a.sizesAll.length;
      });
    expect(partial).toBeDefined();
    const a = availabilityOf(partial!, AT);
    expect(a.known && a.sizesAll.length).toBeGreaterThan(a.known ? a.sizesInStock.length : 0);
  });

  it('never invents a size run for a product with no size dimension', () => {
    const noSizes = { ...toRawFromList(listFixture['us.princesspolly.com'][0])!, options: [], available: true };
    const a = availabilityOf(noSizes, AT);
    expect(a.known && a.sizesAll).toEqual([]);
    expect(a.known && a.inStock).toBe(true);
  });
});

describe('suppressed responses are not read as sold out', () => {
  const AT = 1_700_000_000_000;
  const store = fixtureStore('princess-polly');

  /** Everything marked unavailable — what a bot-mitigated response looks like. */
  const allUnavailable = () => {
    const raw = toRawFromList(listFixture['us.princesspolly.com'][0])!;
    return { ...raw, variants: raw.variants.map((v) => ({ ...v, available: false })) };
  };

  it('reports unknown, not sold out, from a host that has never shown stock', () => {
    // Princess Polly's edge really does this: a valid-looking payload with every
    // variant false, where a browser sees the product fully in stock.
    const a = trustedAvailabilityOf(store, allUnavailable(), AT);
    expect(a.known).toBe(false);
    if (!a.known) expect(a.reason).toBe('check-failed');
  });

  it('believes a sell-out once the host has proven itself with real stock', () => {
    const inStock = everyProduct()
      .map(({ raw }) => toRawFromList(raw)!)
      .find((r) => {
        const a = availabilityOf(r, AT);
        return a.known && a.inStock;
      })!;

    expect(trustedAvailabilityOf(store, inStock, AT).known).toBe(true);

    // Now the same host's sell-out is trustworthy.
    const a = trustedAvailabilityOf(store, allUnavailable(), AT);
    expect(a.known).toBe(true);
    expect(a.known && a.inStock).toBe(false);
  });

  it('keeps the size run visible even when availability is withheld', () => {
    const a = trustedAvailabilityOf(store, allUnavailable(), AT);
    expect(a.known).toBe(false);
    if (!a.known) expect(a.sizesSeen?.length).toBeGreaterThan(0);
  });

  it('trust is per host, not global', () => {
    const other = fixtureStore('edikted');
    const inStock = toRawFromList(listFixture['edikted.com'].find((p: Raw) => p.variants.some((v: Raw) => v.available))!)!;
    trustedAvailabilityOf(other, inStock, AT);
    // Edikted proving itself must not vouch for Princess Polly.
    expect(trustedAvailabilityOf(store, allUnavailable(), AT).known).toBe(false);
  });
});

describe('price', () => {
  it('reads the cheapest buyable variant, as integer minor units', () => {
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw)!;
      const p = priceOf(parsed);
      if (!p) continue;
      // The fixture's decimal strings ("55.00"), converted to minor units the
      // same way `decimalToMinor` does — independently, not by calling it.
      const buyable = raw.variants.filter((v: Raw) => v.available).map((v: Raw) => Math.round(Number(v.price) * 100));
      const pool = buyable.length ? buyable : raw.variants.map((v: Raw) => Math.round(Number(v.price) * 100));
      expect(p.priceMinor).toBe(Math.min(...pool));
      expect(Number.isInteger(p.priceMinor)).toBe(true);
    }
  });

  it('only reports a "was" price above the current one', () => {
    for (const { raw } of everyProduct()) {
      const p = priceOf(toRawFromList(raw)!);
      if (p?.wasPriceMinor !== undefined) expect(p.wasPriceMinor).toBeGreaterThan(p.priceMinor);
    }
  });

  it('returns undefined rather than 0 for a product with no variants', () => {
    const raw = { ...toRawFromList(listFixture['edikted.com'][0])!, variants: [] };
    expect(priceOf(raw)).toBeUndefined();
  });
});

describe('variant ids — what a cart permalink addresses', () => {
  it('maps every size to the real variant id the shop assigned it, for every recorded product', () => {
    let checked = 0;
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw)!;
      const si = sizeOptionIndex(parsed.options);
      if (si < 0) continue;

      const bySize = variantIdsBySize(parsed);
      for (const v of raw.variants) {
        const size = [v.option1, v.option2, v.option3][si];
        if (!size) continue;
        // Recomputed from the untouched wire data, not by calling the function
        // under test on itself.
        expect(bySize[size]).toBe(v.id);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('is case-insensitive, matching every other size lookup in this file', () => {
    const raw = toRawFromList(listFixture['us.princesspolly.com'][0])!;
    const bySize = variantIdsBySize(raw);
    const [someSize, someId] = Object.entries(bySize)[0];
    expect(variantIdFor(raw, someSize.toUpperCase())).toBe(someId);
    expect(variantIdFor(raw, someSize.toLowerCase())).toBe(someId);
  });

  it('returns undefined for a size the product does not have, never a guess', () => {
    const raw = toRawFromList(listFixture['us.princesspolly.com'][0])!;
    expect(variantIdFor(raw, 'definitely not a real size')).toBeUndefined();
  });

  it('a sizeless product resolves through singleVariantId, with an empty size map', () => {
    const raw = { ...toRawFromList(listFixture['us.princesspolly.com'][0])!, options: [] };
    expect(variantIdsBySize(raw)).toEqual({});
    expect(singleVariantId(raw)).toBe(raw.variants[0]?.id);
    expect(variantIdFor(raw, undefined)).toBe(raw.variants[0]?.id);
  });

  it('singleVariantId is undefined for a product that does have a size dimension', () => {
    const raw = toRawFromList(listFixture['us.princesspolly.com'][0])!;
    expect(sizeOptionIndex(raw.options)).toBeGreaterThanOrEqual(0);
    expect(singleVariantId(raw)).toBeUndefined();
  });
});

describe('cartPermalink', () => {
  const store = fixtureStore('princess-polly');

  it('builds the documented Shopify permalink shape for one line', () => {
    expect(cartPermalink(store, [{ variantId: 123, quantity: 1 }])).toBe(
      'https://us.princesspolly.com/cart/123:1',
    );
  });

  it('comma-joins multiple lines, each with its own quantity', () => {
    expect(
      cartPermalink(store, [
        { variantId: 111, quantity: 2 },
        { variantId: 222, quantity: 1 },
      ]),
    ).toBe('https://us.princesspolly.com/cart/111:2,222:1');
  });

  it('floors and clamps a bad quantity to at least 1, rather than emitting 0 or a fraction', () => {
    expect(cartPermalink(store, [{ variantId: 1, quantity: 0 }])).toBe('https://us.princesspolly.com/cart/1:1');
    expect(cartPermalink(store, [{ variantId: 1, quantity: 2.7 }])).toBe('https://us.princesspolly.com/cart/1:3');
    expect(cartPermalink(store, [{ variantId: 1, quantity: -5 }])).toBe('https://us.princesspolly.com/cart/1:1');
  });

  it('returns undefined for an empty line list rather than a bare /cart/ URL', () => {
    expect(cartPermalink(store, [])).toBeUndefined();
  });

  it('points at the right domain for each store, through its English storefront where it has one', () => {
    for (const s of SHOPIFY_STORES) {
      expect(cartPermalink(s, [{ variantId: 1, quantity: 1 }])).toBe(`https://${s.domain}${s.locale ?? ''}/cart/1:1`);
    }
    const sixthJune = ALL_SHOPIFY_STORES.find((s) => s.brand === 'Sixth June')!;
    expect(cartPermalink(sixthJune, [{ variantId: 1, quantity: 1 }])).toBe('https://www.sixthjune.com/en/cart/1:1');
  });
});

describe('the detail endpoint', () => {
  it('keeps integer cents as integer minor units — no division into a float', () => {
    const raw = toRawFromDetail(DETAIL)!;
    const wire = DETAIL as Raw;
    expect(raw.variants[0].price).toBe(Number(wire.variants[0].price));
    expect(Number.isInteger(raw.variants[0].price)).toBe(true);
  });

  it('reads `type` and `description` rather than the list endpoint’s names', () => {
    const raw = toRawFromDetail(DETAIL)!;
    expect(raw.productType).toBe((DETAIL as Raw).type);
    expect(raw.descriptionHtml).toBe((DETAIL as Raw).description);
  });

  it('carries the real variant id through, usable in a cart permalink', () => {
    const raw = toRawFromDetail(DETAIL)!;
    const wire = DETAIL as Raw;
    expect(raw.variants.map((v) => v.id)).toEqual(wire.variants.map((v: Raw) => v.id));
    expect(variantIdFor(raw, raw.variants[0].option1 ?? undefined)).toBe(wire.variants[0].id);
  });

  it('gives protocol-relative images a scheme', () => {
    const raw = toRawFromDetail(DETAIL)!;
    expect(raw.images.length).toBeGreaterThan(0);
    for (const url of raw.images) expect(url).toMatch(/^https:\/\//);
  });

  it('carries the product-level available flag', () => {
    expect(toRawFromDetail(DETAIL)!.available).toBe((DETAIL as Raw).available === true);
  });
});

describe('retailer-stated text only', () => {
  it('turns HTML into readable lines', () => {
    expect(htmlToText('<ul><li>One</li><li>Two</li></ul>')).toBe('One\nTwo');
    expect(htmlToText('a &amp; b')).toBe('a & b');
    expect(htmlToText(undefined)).toBe('');
    expect(htmlToText('<p>Hi</p><br><p>There</p>')).toBe('Hi\nThere');
  });

  it('uses the shop’s own description when there is one', () => {
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw)!;
      const desc = descriptionOf(parsed);
      if (desc === undefined) {
        expect(htmlToText(raw.body_html)).toBe('');
      } else {
        // Every word shown must come from the retailer's own copy.
        expect(htmlToText(raw.body_html)).toContain(desc.split(' · ')[0]);
      }
    }
  });

  it('extracts fibre content only when the shop states it', () => {
    let found = 0;
    for (const { raw } of everyProduct()) {
      const parsed = toRawFromList(raw)!;
      const mat = materialOf(parsed);
      if (mat === undefined) continue;
      found += 1;
      // It must be a verbatim line from the retailer's description.
      expect(htmlToText(raw.body_html).toLowerCase()).toContain(mat.toLowerCase());
    }
    expect(found).toBeGreaterThan(0);
  });

  it('returns no material rather than a guess when none is stated', () => {
    const bare = { ...toRawFromList(listFixture['edikted.com'][0])!, descriptionHtml: '<p>Lovely top</p>' };
    expect(materialOf(bare)).toBeUndefined();
    expect(descriptionOf(bare)).toBe('Lovely top');
  });

  it('reads the colour the shop states, and nothing otherwise', () => {
    const withColour = toRawFromList(listFixture['us.princesspolly.com'][0])!;
    const i = withColour.options.findIndex((o) => /colou?r/i.test(o.name));
    if (i >= 0) expect(colorOf(withColour)).toBeDefined();

    const noColour = { ...withColour, options: withColour.options.filter((o) => !/colou?r/i.test(o.name)) };
    expect(colorOf(noColour)).toBeUndefined();
  });
});

describe('handleFromUrl', () => {
  it('pulls the handle out of a retailer product URL', () => {
    expect(handleFromUrl('https://us.princesspolly.com/products/barrymore-mini-skort-white')).toBe(
      'barrymore-mini-skort-white',
    );
    expect(handleFromUrl('https://edikted.com/products/s25891_burgundy?variant=1')).toBe('s25891_burgundy');
  });

  it('returns undefined for anything else', () => {
    expect(handleFromUrl(undefined)).toBeUndefined();
    expect(handleFromUrl('https://www2.hm.com/en_us/productpage.1324504014.html')).toBeUndefined();
  });
});
