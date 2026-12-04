import { describeProduct, descriptionLines, shortSize, sortSizes } from '@/constants/productDetails';

// Real shapes of shop copy, as `descriptionOf` delivers it (lines joined with " · ").
const BOUTIQUE =
  'Navy Off-Shoulder Satin Mini Dress · How to style: · Elevate your wardrobe with our effortlessly stunning Zoella Navy Off The Shoulder Mini Dress. Pair this elegant piece with chunky gold bangles. · Features: · Mini length · Off the shoulder style · Invisible side zip · Fully lined · Perfect for date nights, parties, and · homecoming!';
const HEELS =
  'Step into style with our Maryse Gold Mirror Pu Barely There Mid Block Heels! Boasting a sleek gold mirror finish. · HEEL HEIGHT: 3 inch " APPROX · Fabric Composition: Synthetic. Manmade PU.';
const MOTEL = 'Silver disc sequin fabric · Fitted silhouette · Mini length · Model wears size extra small and is 5\'7 · Machine wash at 30 · Free UK delivery over £50';

describe('descriptionLines', () => {
  it('joins a sentence broken across lines', () => {
    expect(descriptionLines(BOUTIQUE)).toContain('Perfect for date nights, parties, and homecoming!');
  });
});

describe('describeProduct', () => {
  it('turns feature lines into highlights and drops section headings', () => {
    const d = describeProduct(BOUTIQUE);
    expect(d.highlights).toEqual(['Navy Off-Shoulder Satin Mini Dress', 'Mini length', 'Off the shoulder style', 'Invisible side zip']);
    expect(d.features).not.toContain('How to style:');
    expect(d.features).not.toContain('Features:');
    expect(d.paragraphs[0]).toMatch(/^Elevate your wardrobe/);
  });

  it('reads shouty "label: value" spec lines as tidy facts, and finds the fabric', () => {
    const d = describeProduct(HEELS);
    expect(d.facts).toContainEqual({ label: 'Heel height', value: '3 inch approx' });
    expect(d.material).toBe('Synthetic. Manmade PU');
  });

  it('leads with a whole first sentence when there are no short points — never a cut-off one', () => {
    const d = describeProduct(HEELS);
    expect(d.highlights[0]).toBe('Step into style with our Maryse Gold Mirror Pu Barely There Mid Block Heels!');
    expect(d.highlights.some((h) => h.endsWith('…'))).toBe(false);
  });

  it('files model and care notes as facts and drops delivery boilerplate', () => {
    const d = describeProduct(MOTEL);
    expect(d.highlights).toEqual(['Silver disc sequin fabric', 'Fitted silhouette', 'Mini length']);
    expect(d.facts.map((f) => f.label)).toEqual(['Model', 'Care']);
    expect(JSON.stringify(d)).not.toMatch(/delivery/i);
  });

  it('is empty when there is no description', () => {
    expect(describeProduct(undefined)).toEqual({ highlights: [], features: [], facts: [], paragraphs: [], material: undefined });
  });
});

describe('sizes', () => {
  it('sorts numbers by value and letters by size', () => {
    expect(sortSizes(['10', '12', '14', '4', '6', '8'], (x) => x)).toEqual(['4', '6', '8', '10', '12', '14']);
    expect(sortSizes(['M', 'XS', 'XL', 'S', 'L', 'XXS'], (x) => x)).toEqual(['XXS', 'XS', 'S', 'M', 'L', 'XL']);
  });

  it('leaves a run it cannot read in the shop’s order', () => {
    expect(sortSizes(['One Size', 'Petite'], (x) => x)).toEqual(['One Size', 'Petite']);
  });

  it('shows multi-system shoe sizes by their first system only', () => {
    expect(shortSize('UK 3 / EU 36 / US 5')).toBe('UK 3');
    expect(shortSize('S/M')).toBe('S/M');
  });
});
