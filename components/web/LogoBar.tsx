import { usePathname } from 'expo-router';
import { useCallback, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackIcon } from '@/components/icons/ShrooIcons';
import { ShrooLogo } from '@/components/ShrooLogo';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useScrollChrome } from '@/hooks/useScrollChrome';

/** The logo's height in the bar; the bar is LOGO_H + 2 × PAD_V tall (below the safe-area inset). */
export const LOGO_H = 44;
const PAD_V = 15;
export const LOGO_BAR_H = LOGO_H + PAD_V * 2;

/**
 * The top bar of every screen — the website at any width and the app alike:
 * the Shroo logo in the middle (clicking it always goes home; the caller
 * decides what "home" involves), with controls either side on the same line.
 *
 *   - the site header (`SiteHeader`) puts the menu and shops on the left and
 *     search, wardrobe and profile on the right;
 *   - pages you've opened (a product, a shop page, an info page) pass
 *     `onBack` for a back arrow at the far left, ahead of anything in `left`.
 *
 * The bar is alive on the website: the logo's letters drop in on load and
 * lean towards the pointer (`ShrooLogo`); as the page scrolls beneath it the
 * logo tucks in, the bar lifts onto a shadow, and a red line along its bottom
 * edge grows to show how far down the page you are (`useScrollChrome`).
 *
 * `hideLogo` gives the left side the whole bar. In the app the bar sits under
 * the status bar / notch, padded by the safe-area inset (always 0 on the web).
 */
export function LogoBar({
  onPress,
  onBack,
  left,
  right,
  hideLogo = false,
}: {
  onPress: () => void;
  onBack?: () => void;
  left?: ReactNode;
  right?: ReactNode;
  hideLogo?: boolean;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const bar = useRef<View>(null);
  const logo = useRef<View>(null);
  const line = useRef<View>(null);
  const applyScroll = useCallback((progress: number, scrolled: boolean) => {
    const el = (r: typeof bar) => r.current as unknown as HTMLElement | null;
    const lineEl = el(line);
    if (lineEl) lineEl.style.transform = `scaleX(${progress.toFixed(4)})`;
    const logoEl = el(logo);
    if (logoEl) logoEl.style.transform = scrolled ? 'scale(0.84)' : '';
    const barEl = el(bar);
    if (barEl) barEl.style.boxShadow = scrolled ? '0 10px 30px rgba(30, 27, 24, 0.10)' : '';
  }, []);
  useScrollChrome(bar, applyScroll, pathname);

  return (
    <View ref={bar} style={[s.bar, { paddingTop: insets.top + PAD_V }]}>
      <View style={s.side}>
        {!!onBack && (
          <Pressable
            style={({ hovered, pressed }) => [s.back, hovered && s.backHover, pressed && s.backPressed]}
            onPress={onBack}
            hitSlop={left ? 0 : 10}
            accessibilityRole="button"
            accessibilityLabel="back">
            {({ hovered }) => (
              <View style={[s.backArrow, hovered && s.backArrowHover]}>
                <BackIcon size={24} color={hovered ? Brand.red : c.text} />
              </View>
            )}
          </Pressable>
        )}
        {left}
      </View>
      {!hideLogo && (
        <View ref={logo} style={s.logoScale}>
          <Pressable
            style={({ pressed }) => [s.logo, pressed && s.logoPressed]}
            onPress={onPress}
            accessibilityRole="link"
            accessibilityLabel="Shroo, home"
            accessibilityHint="returns to the main feed">
            <ShrooLogo height={LOGO_H} color={c.primary} interactive animateIn />
          </Pressable>
        </View>
      )}
      {!hideLogo && <View style={[s.side, s.sideRight]}>{right}</View>}
      {/* How far down the page you are: a hairline the full width, and the red that grows along it. */}
      <View style={s.track} pointerEvents="none">
        <View ref={line} style={s.line} />
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingBottom: PAD_V,
      backgroundColor: c.bg,
      zIndex: 20,
      ...transition('box-shadow', Dur.slow),
    },
    // Equal sides keep the logo dead centre whatever sits either side of it.
    side: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: LOGO_H },
    sideRight: { justifyContent: 'flex-end' },
    back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...transition('background-color, transform', Dur.base, Ease.out) },
    backHover: { backgroundColor: c.accentSoft },
    backPressed: { transform: [{ scale: 0.9 }] },
    // The arrow leans the way it'll take you.
    backArrow: { ...transition('transform', Dur.base, Ease.spring) },
    backArrowHover: { transform: [{ translateX: -3 }] },
    logoScale: { ...transition('transform', Dur.slow, Ease.out) },
    logo: { paddingHorizontal: 6, ...transition('transform', Dur.base, Ease.spring) },
    logoPressed: { transform: [{ scale: 0.93 }] },
    track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: c.line },
    line: { flex: 1, backgroundColor: Brand.red, transform: [{ scaleX: 0 }], ...web({ transformOrigin: 'left center', willChange: 'transform' }) },
  });
