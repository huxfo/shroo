import { useSyncExternalStore } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/**
 * The layout widening this file exists for is strictly a wide-web addition —
 * native and a narrow/mobile browser keep exactly the layout they already
 * had. `WIDE_WEB_BREAKPOINT` is the viewport width, web only, above which
 * that wider layout (a top nav instead of the bottom tab bar, more grid
 * columns) kicks in.
 */
export const WIDE_WEB_BREAKPOINT = 860;

/** Every extra column-step of width past the breakpoint before another grid column fits. */
const COLUMN_STEP = 260;

/** Pure form of `useIsWideWeb`, for testing without rendering anything. */
export function isWideWeb(platformOS: string, width: number): boolean {
  return platformOS === 'web' && width >= WIDE_WEB_BREAKPOINT;
}

/**
 * How many grid columns fit a window this wide, capped at `max`. Below the
 * breakpoint (or off web entirely) this is always `base` — the column count
 * the screen already used — so nothing changes there.
 */
export function gridColumns(platformOS: string, width: number, base: number, max: number): number {
  if (!isWideWeb(platformOS, width)) return base;
  const extra = Math.floor((width - WIDE_WEB_BREAKPOINT) / COLUMN_STEP);
  return Math.min(max, base + extra);
}

const noopSubscribe = () => () => {};

/**
 * False while React is hydrating the website's pre-rendered HTML, true from
 * the very next render on. The static export is rendered with no window (so
 * at width 0 — the narrow layout); if a desktop browser's first render picked
 * the wide layout straight away, it wouldn't match that HTML and React would
 * throw a hydration error (#418) and re-render everything from scratch.
 * Reading the width only once hydrated keeps the first render identical to
 * the HTML, then switches to the real layout immediately. Always true on
 * native, where there's no pre-rendered HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => Platform.OS !== 'web',
  );
}

/** The window width, reported as 0 until hydrated (see `useHydrated`). */
export function useLayoutWidth(): number {
  const { width } = useWindowDimensions();
  return useHydrated() ? width : 0;
}

/** True only on a web build at a desktop-ish viewport width. */
export function useIsWideWeb(): boolean {
  return isWideWeb(Platform.OS, useLayoutWidth());
}

/** `gridColumns`, read live off the window width. */
export function useGridColumns(base: number, max: number): number {
  return gridColumns(Platform.OS, useLayoutWidth(), base, max);
}
