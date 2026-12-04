import { checkMeasurement, sizeGuidance } from '@/constants/sizing';

/** Size recommendations. Deterministic — pure functions over rough charts. */

describe('checkMeasurement', () => {
  it('flags an empty field', () => {
    expect(checkMeasurement('chestCm', '')).toEqual({ ok: false, kind: 'empty' });
    expect(checkMeasurement('chestCm', '   ')).toEqual({ ok: false, kind: 'empty' });
  });

  it('rejects non-numbers', () => {
    const r = checkMeasurement('chestCm', 'wide');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe('not-a-number');
  });

  it('accepts a plausible cm value', () => {
    expect(checkMeasurement('chestCm', '96')).toEqual({ ok: true, cm: 96 });
    expect(checkMeasurement('waistCm', '78.5')).toEqual({ ok: true, cm: 78.5 });
  });

  it('accepts a comma decimal separator', () => {
    expect(checkMeasurement('waistCm', '78,5')).toEqual({ ok: true, cm: 78.5 });
  });

  it('spots a value that looks like inches', () => {
    const r = checkMeasurement('chestCm', '38'); // 38 in ≈ 96 cm
    expect(r.ok).toBe(false);
    if (!r.ok && r.kind === 'unit') {
      expect(r.cm).toBeGreaterThan(90);
      expect(r.message).toMatch(/inch/i);
    } else {
      throw new Error(`expected a unit hint, got ${JSON.stringify(r)}`);
    }
  });

  it('rejects an out-of-range value', () => {
    const r = checkMeasurement('footCm', '200');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe('range');
  });
});

describe('sizeGuidance', () => {
  const stockLetters = ['XS', 'S', 'M', 'L', 'XL'];

  it('returns null for bags / accessories', () => {
    expect(
      sizeGuidance({ title: 'slouchy tote bag', sizeRun: [] }, { measurements: { chestCm: 96 } }),
    ).toBeNull();
  });

  it('returns null when nothing is in stock', () => {
    expect(
      sizeGuidance({ title: 'ribbed tank', sizeRun: [] }, { measurements: { chestCm: 96 } }),
    ).toBeNull();
  });

  it('returns null with no usable input', () => {
    expect(sizeGuidance({ title: 'ribbed tank', sizeRun: stockLetters }, {})).toBeNull();
  });

  it('places a chest measurement on the letter chart for a top', () => {
    const g = sizeGuidance(
      { title: 'ribbed tank top', sizeRun: stockLetters },
      { measurements: { chestCm: 98 } },
    );
    expect(g).not.toBeNull();
    expect(g!.basis).toBe('measurements');
    expect(g!.size).toBe('M');
    expect(g!.confidence).not.toBe('high'); // there is no such value — never certain
    expect(g!.caveats.length).toBeGreaterThan(0);
  });

  it('drops confidence and explains when the measurement is between sizes', () => {
    const g = sizeGuidance(
      { title: 'ribbed tank top', sizeRun: stockLetters },
      { measurements: { chestCm: 200 } }, // way off the chart → nearest, "between"
    );
    expect(g).not.toBeNull();
    expect(g!.confidence).toBe('low');
  });

  it('snaps to a stocked size and says so when the ideal is sold out', () => {
    const g = sizeGuidance(
      { title: 'ribbed tank top', sizeRun: ['L', 'XL'] }, // XS/S/M gone
      { measurements: { chestCm: 80 } }, // ideal ~XS
    );
    expect(g).not.toBeNull();
    expect(['L', 'XL']).toContain(g!.size);
    expect(g!.confidence).toBe('low');
    expect(g!.caveats.join(' ')).toMatch(/isn.t in stock|nearest/i);
  });

  it('uses the usual size when there are no measurements, at low confidence', () => {
    const g = sizeGuidance(
      { title: 'ribbed tank top', sizeRun: stockLetters },
      { usualTop: 'M' },
    );
    expect(g).not.toBeNull();
    expect(g!.basis).toBe('usual-size');
    expect(g!.size).toBe('M');
    expect(g!.confidence).toBe('low');
    expect(g!.caveats.join(' ')).toMatch(/not checked against/i);
  });

  it('folds a brand fit tendency in as a caveat, not a certainty', () => {
    const g = sizeGuidance(
      { title: 'bodycon mini dress', sizeRun: stockLetters },
      { usualTop: 'M' },
      { brand: 'Motel Rocks' },
    );
    expect(g).not.toBeNull();
    expect(g!.caveats.join(' ')).toMatch(/Motel Rocks/);
    expect(g!.runs).toBe('small');
  });

  it('handles a numeric-waist bottom against the numeric chart', () => {
    const g = sizeGuidance(
      { title: 'barrel leg jeans', sizeRun: ['26', '27', '28', '29', '30'] },
      { measurements: { waistCm: 74 } },
    );
    expect(g).not.toBeNull();
    expect(g!.size).toMatch(/^\d{2}$/);
  });

  it('handles shoes via foot length', () => {
    const g = sizeGuidance(
      { title: 'ballet flats', isShoe: true, sizeRun: ['37', '38', '39', '40'] },
      { measurements: { footCm: 24.6 } },
    );
    expect(g).not.toBeNull();
    expect(['38', '39', '40']).toContain(g!.size);
  });

  it('is deterministic', () => {
    const args = [
      { title: 'ribbed tank top', sizeRun: stockLetters },
      { measurements: { chestCm: 98 } },
    ] as const;
    expect(sizeGuidance(...args)).toEqual(sizeGuidance(...args));
  });
});
