import { affiliateUrl } from '@/constants/affiliate';
import { usableApiUrl } from '@/constants/catalog/live/catalogApi';
import { isPlaceholderListing } from '@/constants/catalog/live/index';
import { shopifySized } from '@/constants/imageProxy';

describe('catalogue server address', () => {
  it('ignores a localhost or plain-http address outside development', () => {
    expect(usableApiUrl('http://localhost:8787', false)).toBeUndefined();
    expect(usableApiUrl('https://localhost:8787', false)).toBeUndefined();
    expect(usableApiUrl('http://api.shroo.uk', false)).toBeUndefined();
    expect(usableApiUrl('https://api.shroo.uk', false)).toBe('https://api.shroo.uk');
  });
  it('allows localhost while developing', () => {
    expect(usableApiUrl('http://localhost:8787', true)).toBe('http://localhost:8787');
  });
});

describe('placeholder listings', () => {
  it('drops shops’ own sample and test entries', () => {
    expect(isPlaceholderListing('SAMPLE-Blanca Dress')).toBe(true);
    expect(isPlaceholderListing('Sample - Tia Top')).toBe(true);
    expect(isPlaceholderListing('Test Product')).toBe(true);
  });
  it('keeps real names that merely contain the word', () => {
    expect(isPlaceholderListing('Test Drive Boxy Zip Front Hoodie')).toBe(false);
    expect(isPlaceholderListing('Sample Sale Satin Top')).toBe(false);
  });
});

describe('affiliate links', () => {
  const shop = 'https://www.ohpolly.com/products/some-dress';
  it('leaves links alone when no network is set up', () => {
    expect(affiliateUrl(shop, {})).toBe(shop);
  });
  it('wraps a shop link with Skimlinks', () => {
    expect(affiliateUrl(shop, { skimlinksId: '123X456' })).toBe(
      `https://go.skimresources.com/?id=123X456&xs=1&url=${encodeURIComponent(shop)}`,
    );
  });
  it('prefers a Rakuten deep link for an approved shop', () => {
    expect(affiliateUrl(shop, { rakutenId: 'abc', skimlinksId: '1', rakutenMids: { 'www.ohpolly.com': '999' } })).toBe(
      `https://click.linksynergy.com/deeplink?id=abc&mid=999&murl=${encodeURIComponent(shop)}`,
    );
  });
  it('prefers an Awin deep link for a shop that approved Shroo on Awin', () => {
    const pd = 'https://www.publicdesire.com/products/boots';
    expect(affiliateUrl(pd, { awinId: '42', awinMids: { 'www.publicdesire.com': '6343' }, skimlinksId: '1' })).toBe(
      `https://www.awin1.com/cread.php?awinmid=6343&awinaffid=42&ued=${encodeURIComponent(pd)}`,
    );
  });
  it('never wraps a link that isn’t to a listed shop', () => {
    expect(affiliateUrl('https://secretmanchester.com/story', { skimlinksId: '1' })).toBe('https://secretmanchester.com/story');
  });
});

describe('smaller product photos', () => {
  it('asks Shopify for a resized copy', () => {
    expect(shopifySized('https://cdn.shopify.com/s/files/1/a.jpg?v=1', 640)).toBe('https://cdn.shopify.com/s/files/1/a.jpg?v=1&width=640');
    expect(shopifySized('https://www.ohpolly.com/cdn/shop/files/a.jpg?width=2048', 640)).toBe('https://www.ohpolly.com/cdn/shop/files/a.jpg?width=640');
  });
  it('leaves other hosts and already-small photos alone', () => {
    expect(shopifySized('https://example.com/a.jpg', 640)).toBe('https://example.com/a.jpg');
    expect(shopifySized('https://cdn.shopify.com/a.jpg?width=300', 640)).toBe('https://cdn.shopify.com/a.jpg?width=300');
  });
});

describe('deploy limits', () => {
  it('keeps every file in public/ under Cloudflare Pages’ 25 MiB per-file limit', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
    const tooBig = walk(path.join(__dirname, '../../public')).filter((f) => fs.statSync(f).size > 25 * 1024 * 1024);
    expect(tooBig).toEqual([]);
  });
});
