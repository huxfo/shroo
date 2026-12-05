import { indexEntries, toEntry } from '@/constants/catalog/live/index';

/**
 * `createdAt` comes straight off the shop's own `created_at` on the raw
 * capture — parsed once here, not fabricated. No network: this is the
 * bundled capture, same as every other discovery-index test.
 */
describe('discovery index — createdAt', () => {
  it('parses a real created_at into a finite, positive epoch ms when the capture has one', () => {
    const withDates = indexEntries().filter((e) => e.createdAt !== undefined);
    expect(withDates.length).toBeGreaterThan(0);
    for (const e of withDates) {
      expect(Number.isFinite(e.createdAt)).toBe(true);
      expect(e.createdAt).toBeGreaterThan(0);
    }
  });

  it('leaves createdAt absent, never defaulted, for a raw entry with none', () => {
    // A synthetic entry: the nightly refresh gives every real product a date,
    // so the capture can't be relied on to contain one without.
    const raw = {
      id: 'www.oipolloi.com:123456789',
      brand: 'Oi Polloi',
      name: 'Heavyweight Crew Neck T-Shirt',
      url: 'https://www.oipolloi.com/products/heavyweight-crew-neck-t-shirt',
      image: 'https://cdn.shopify.com/s/files/1/0000/0000/files/tee.jpg',
      type: 'T-Shirt',
    };
    const entry = toEntry(raw);
    expect(entry).toBeDefined();
    expect(entry!.createdAt).toBeUndefined();
  });
});
