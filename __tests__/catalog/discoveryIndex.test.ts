import { indexEntries, indexEntry } from '@/constants/catalog/live/index';
import RAW from '@/public/curated-products.json';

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
    const missing = (RAW as { id?: string; createdAt?: string }[]).filter((r) => !r.createdAt && r.id);
    expect(missing.length).toBeGreaterThan(0);
    const matched = missing.map((r) => indexEntry(`cur:${r.id}`)).filter((e) => e !== undefined);
    expect(matched.length).toBeGreaterThan(0);
    for (const e of matched) expect(e!.createdAt).toBeUndefined();
  });
});
