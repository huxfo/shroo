import fs from 'fs';
import path from 'path';

import { fitsLarge } from '@/components/ui/Display';
import { TextSize } from '@/constants/theme';

const ROOT = path.join(__dirname, '..', '..');
/** Drawn marks, not text to read: the wordmark and the initials in a shop's badge. */
const MARKS = ['components/ShrooLogo.tsx', 'components/BrandMark.tsx', 'components/icons/ShrooIcons.tsx'];

function sources(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const at = `${dir}/${e.name}`;
    return e.isDirectory() ? sources(at) : /\.tsx?$/.test(e.name) ? [at] : [];
  });
}

describe('text sizes', () => {
  it('has three, each double the one before', () => {
    expect(Object.values(TextSize)).toEqual([14, 28, 56]);
  });

  it('are the only ones used on the site', () => {
    const strays = ['app', 'components', 'constants']
      .flatMap(sources)
      .filter((f) => !MARKS.includes(f))
      .flatMap((f) =>
        [...fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/fontSize\b\s*[:=]\s*([^,;}\n]*(?:\}px`)?)/g)]
          .filter((m) => /\d/.test(m[1]) || !(m[1].includes('TextSize.') || (f === 'components/ui/Display.tsx' && m[1] === 'size')))
          .map((m) => `${f}: ${m[0]}`),
      );
    expect(strays).toEqual([]);
  });
});

describe('fitsLarge', () => {
  it('keeps short titles large on a phone and steps long words down', () => {
    expect(fitsLarge('wardrobe', 390)).toBe(true);
    expect(fitsLarge('how it works', 390)).toBe(true);
    expect(fitsLarge('now go\nshop independent.', 390)).toBe(false);
    expect(fitsLarge('now go\nshop independent.', 1440)).toBe(true);
  });

  it('counts the lines a clipped title needs', () => {
    expect(fitsLarge('going out tops', 390, 2)).toBe(true);
    expect(fitsLarge('everything for the winter trip', 390, 2)).toBe(false);
  });
});
