import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ReactNode } from 'react';

import { StylePreferencesProvider, useStylePreferences } from '@/contexts/StylePreferencesContext';
import { captureConsole, readParsed, resetStorage, seedEnvelope } from '../helpers/storage';

/**
 * The fit-profile store rejects fields it doesn't trust on load: unknown style
 * tags, unknown height/build, and measurements outside a plausible cm range
 * (including old keys like hipsCm that were dropped). Verified through the
 * provider so the real `validate` runs.
 */

const KEY = 'shroo.fitProfile';
const wrapper = ({ children }: { children: ReactNode }) => (
  <StylePreferencesProvider>{children}</StylePreferencesProvider>
);

async function mount() {
  const view = renderHook(() => useStylePreferences(), { wrapper });
  await waitFor(() => expect(view.result.current.loaded).toBe(true));
  return view;
}

let con: ReturnType<typeof captureConsole>;
beforeEach(async () => {
  await resetStorage();
  con = captureConsole();
});
afterEach(() => con.restore());

it('keeps known style tags and drops unknown ones', async () => {
  await seedEnvelope(KEY, 1, { selected: ['Minimalist', 'NotARealStyle', 'Y2K'], likedCreators: [] });
  const { result } = await mount();
  expect(result.current.selected).toEqual(['Minimalist', 'Y2K']);
});

it('drops an unknown height / build', async () => {
  await seedEnvelope(KEY, 1, { selected: [], likedCreators: [], height: 'giant', build: 'athletic' });
  const { result } = await mount();
  expect(result.current.height).toBeUndefined();
  expect(result.current.build).toBe('athletic');
});

it('keeps in-range measurements, drops out-of-range and retired keys', async () => {
  await seedEnvelope(KEY, 1, {
    selected: [],
    likedCreators: [],
    measurements: { chestCm: 96, waistCm: 5, footCm: 25, hipsCm: 100, inseamCm: 78 },
  });
  const { result } = await mount();
  expect(result.current.measurements).toEqual({ chestCm: 96, footCm: 25 });
  // waistCm 5 is out of range, hipsCm / inseamCm are no longer collected
  expect(result.current.hasMeasurements).toBe(true);
});

it('nulls measurements entirely when none survive', async () => {
  await seedEnvelope(KEY, 1, {
    selected: [],
    likedCreators: [],
    measurements: { chestCm: 5, waistCm: 500 },
  });
  const { result } = await mount();
  expect(result.current.measurements).toBeUndefined();
  expect(result.current.hasMeasurements).toBe(false);
});

it('rejects a non-object blob and falls back to defaults', async () => {
  await seedEnvelope(KEY, 1, 'not an object');
  const { result } = await mount();
  expect(result.current.selected).toEqual([]);
  expect(result.current.hasFit).toBe(false);
});

it('derives hasFit / hasUsualSize from what was restored', async () => {
  await seedEnvelope(KEY, 1, { selected: [], likedCreators: [], sizeTop: 'M' });
  const { result } = await mount();
  expect(result.current.hasUsualSize).toBe(true);
  expect(result.current.hasFit).toBe(true);
});

it('persists a change back as an envelope', async () => {
  const { result } = await mount();
  await act(async () => result.current.update({ height: 'tall' }));
  await waitFor(async () => {
    const stored = (await readParsed(KEY)) as { v: number; data: { height?: string } };
    expect(stored.v).toBe(1);
    expect(stored.data.height).toBe('tall');
  });
});

describe('applyRemoteMerge (first-login merge / account sync)', () => {
  it('a null remote is a no-op', async () => {
    const { result } = await mount();
    await act(async () => result.current.update({ height: 'tall' }));
    const before = result.current;
    await act(async () => result.current.applyRemoteMerge(null));
    expect(result.current.height).toBe(before.height);
  });

  it('the whole blob takes the newer side (no field-by-field mixing)', async () => {
    const { result } = await mount();
    await act(async () => result.current.update({ height: 'tall', build: 'athletic' }));
    const local = result.current;

    // an older remote edit loses even on fields the local side never touched
    await act(async () =>
      result.current.applyRemoteMerge({
        selected: [],
        height: 'petite',
        sizeTop: 'S',
        rev: 0,
        updatedAt: local.updatedAt - 10_000,
        deviceId: 'other',
      }),
    );
    expect(result.current.height).toBe('tall');
    expect(result.current.sizeTop).toBeUndefined();

    // a newer remote edit wins in full
    await act(async () =>
      result.current.applyRemoteMerge({
        selected: [],
        height: 'petite',
        sizeTop: 'S',
        rev: 0,
        updatedAt: result.current.updatedAt + 10_000,
        deviceId: 'other',
      }),
    );
    expect(result.current.height).toBe('petite');
    expect(result.current.sizeTop).toBe('S');
  });

  it('selected style tags always union, regardless of which side wins', async () => {
    const { result } = await mount();
    await act(async () => result.current.toggle('Minimalist'));

    // a much older remote — loses the LWW blob, but its tags still merge in
    await act(async () =>
      result.current.applyRemoteMerge({
        selected: ['Y2K'],
        rev: 0,
        updatedAt: 1,
        deviceId: 'other',
      }),
    );

    expect(result.current.selected.sort()).toEqual(['Minimalist', 'Y2K'].sort());
  });
});
