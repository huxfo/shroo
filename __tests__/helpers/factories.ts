import { knownAvailability, unknownAvailability } from '@/constants/catalog';
import type { Availability, Product } from '@/constants/catalog';
import type { WardrobeItem } from '@/contexts/WardrobeContext';

/**
 * Deterministic builders for test data. No randomness, no network, no live
 * retailer URLs — every default is a fixed, obviously-fake value.
 */

let n = 0;
/** A stable, unique-ish id for a test product. */
export const testId = (prefix = 'test') => `${prefix}:${(n += 1)}`;

/** The default test availability: confirmed, with one size genuinely sold out. */
export const TEST_CHECKED_AT = 1_700_000_000_000;

export function makeAvailability(overrides: Partial<Extract<Availability, { known: true }>> = {}): Availability {
  return knownAvailability(
    overrides.sizesAll ?? ['XS', 'S', 'M', 'L'],
    overrides.sizesInStock ?? ['XS', 'S', 'M'],
    overrides.checkedAt ?? TEST_CHECKED_AT,
  );
}

/** A product nothing has been confirmed about — the state a feed tile starts in. */
export function makeUnchecked(overrides: Partial<Product> = {}): Product {
  const base = makeProduct(overrides);
  return {
    ...base,
    price: undefined,
    priceMinor: undefined,
    currency: undefined,
    wasPrice: undefined,
    wasPriceMinor: undefined,
    verifiedAt: undefined,
    availability: unknownAvailability('not-checked'),
    ...overrides,
  };
}

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    kind: 'product',
    id: overrides.id ?? testId('cur'),
    storeId: 'princess-polly',
    title: 'ribbed tank top',
    brand: 'Princess Polly',
    price: '$30.00',
    priceMinor: 3000,
    currency: 'USD',
    color: 'black',
    size: 'M',
    availability: makeAvailability(),
    verifiedAt: TEST_CHECKED_AT,
    material: 'cotton rib',
    description: 'a tank top for tests',
    image: 'file:///test/image.jpg',
    tileColor: '#25403a',
    icon: 'shirt-outline',
    productUrl: 'https://example.test/product',
    ...overrides,
  };
}

export function makeWardrobeItem(overrides: Partial<WardrobeItem> = {}): WardrobeItem {
  return {
    ...makeProduct(overrides),
    category: overrides.category ?? 'Unsorted',
    savedAt: overrides.savedAt ?? 1_700_000_000_000,
    rev: overrides.rev ?? 0,
    updatedAt: overrides.updatedAt ?? overrides.savedAt ?? 1_700_000_000_000,
    deviceId: overrides.deviceId ?? 'test-device',
  };
}

/** A wardrobe `State`-shaped object for seeding persisted storage. */
export function makeWardrobeState(items: Partial<WardrobeItem>[] = [], userCategories: string[] = []) {
  return {
    items: items.map((it, i) =>
      makeWardrobeItem({ id: `cur:seed-${i}`, savedAt: 1_700_000_000_000 + i, ...it }),
    ),
    userCategories,
  };
}
