import { readFileSync } from 'fs';
import { join } from 'path';
import { pieceFromCatalog, SITE_HEADERS, withPreview } from '../../functions/_lib/preview';

const SHELL = `<html><head><title>listing · shroo</title>
<meta name="description" content="A product on Shroo."/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="shroo"/>
<meta property="og:description" content="A product on Shroo."/>
<meta property="og:image" content="https://shroo.uk/og-image.png"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:title" content="shroo"/>
<meta name="twitter:description" content="A product on Shroo."/>
<meta name="twitter:image" content="https://shroo.uk/og-image.png"/>
</head><body></body></html>`;

const FILE = JSON.stringify([
  { id: 'www.aspiga.com:1', brand: 'Aspiga', name: 'First', images: ['https://cdn.shopify.com/a.jpg'], price: 10 },
  { id: 'www.aspiga.com:2', brand: 'Aspiga', name: '<b>DREAM</b> Corduroy "Wrap" Skirt', images: ['https://www.aspiga.com/cdn/shop/files/b.jpg?v=1'], price: 140 },
]);

describe('product link previews', () => {
  it('finds one piece in a shop file, first or last', () => {
    expect(pieceFromCatalog(FILE, 'www.aspiga.com:1')?.name).toBe('First');
    expect(pieceFromCatalog(FILE, 'www.aspiga.com:2')).toEqual({
      name: 'DREAM Corduroy "Wrap" Skirt',
      brand: 'Aspiga',
      image: 'https://www.aspiga.com/cdn/shop/files/b.jpg?v=1',
      price: 140,
    });
    expect(pieceFromCatalog(FILE, 'www.aspiga.com:3')).toBeUndefined();
  });

  it('puts the piece in the title and preview tags, escaped', () => {
    const piece = pieceFromCatalog(FILE, 'www.aspiga.com:2')!;
    const out = withPreview(SHELL, piece, 'https://shroo.uk/listing/cur:www.aspiga.com:2');
    expect(out).toContain('<meta property="og:title" content="DREAM Corduroy &quot;Wrap&quot; Skirt · Aspiga"/>');
    expect(out).toContain('<meta property="og:description" content="£140.00 at Aspiga"/>');
    expect(out).toContain('<meta property="og:image" content="https://www.aspiga.com/cdn/shop/files/b.jpg?v=1&amp;width=1200"/>');
    expect(out).toContain('<meta property="og:type" content="product"/>');
    expect(out).toContain('<meta property="og:url" content="https://shroo.uk/listing/cur:www.aspiga.com:2"/>');
    expect(out).toContain('<title>dream corduroy &quot;wrap&quot; skirt · aspiga · shroo</title>');
    expect(out).not.toContain('og:image:width');
    expect(out).not.toContain('og-image.png');
  });

  it('keeps the same security headers as every other page', () => {
    const text = readFileSync(join(__dirname, '..', '..', 'public/_headers'), 'utf8');
    const block = text.split(/\n(?=\S)/).find((b) => b.startsWith('/*\n'))!;
    const fromFile = Object.fromEntries(
      block.split('\n').slice(1).map((l) => l.trim()).filter(Boolean).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]),
    );
    expect(SITE_HEADERS).toEqual(fromFile);
  });
});
