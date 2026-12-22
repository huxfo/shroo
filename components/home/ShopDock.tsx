import { useCallback, useRef, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ArrowIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize } from '@/constants/theme';
import { usePageScroll } from '@/hooks/usePageScroll';

/** Past the two shop panels, the dock appears; near the closing doors it steps aside. */
const SHOW_AFTER = 560;
const HIDE_BEFORE_END = 900;

/**
 * The shop, always within reach. Once the women | men panels have scrolled
 * away, this red pill rises at the bottom of the home page with the same
 * three doors — women, men, everything — so however deep into the magazine
 * someone is, the way to the clothes is one obvious tap. It slips away again
 * at the end of the page, where the closing doors say the same thing.
 *
 * Website only: it's driven by the page's scroll, written straight onto the
 * DOM (`usePageScroll`). While hidden it's `inert`, so it can't be tabbed to.
 */
export function ShopDock({ scope, wide, onDepartment, onShop }: { scope: RefObject<View | null>; wide: boolean; onDepartment: (label: string) => void; onShop: () => void }) {
  const dock = useRef<View>(null);
  const apply = useCallback((top: number, room: number) => {
    const node = dock.current as unknown as HTMLElement | null;
    if (!node) return;
    const on = top > SHOW_AFTER && room > HIDE_BEFORE_END;
    node.style.transform = on ? 'translate3d(0, 0, 0)' : 'translate3d(0, 140%, 0)';
    node.style.opacity = on ? '1' : '0';
    node.inert = !on;
  }, []);
  usePageScroll(scope, apply);

  // Web only, and only on a wide screen: on a phone the women / men panels
  // and the header already lead to the shop, and a bar floating over the
  // page was one thing too many.
  if (Platform.OS !== 'web' || !wide) return null;
  const doors: { label: string; onPress: () => void }[] = [
    { label: 'women', onPress: () => onDepartment('women') },
    { label: 'men', onPress: () => onDepartment('men') },
    { label: 'everything', onPress: onShop },
  ];
  return (
    <View style={[s.wrap, wide ? s.wrapWide : s.wrapNarrow]} pointerEvents="box-none">
      <View ref={dock} style={[s.dock, !wide && s.dockNarrow]} role="navigation" accessibilityLabel="shop">
        {wide && (
          <Text style={s.lead} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            shop
          </Text>
        )}
        {doors.map((d) => (
          <Pressable
            key={d.label}
            onPress={d.onPress}
            accessibilityRole="link"
            accessibilityLabel={`shop ${d.label}`}
            style={({ hovered, pressed }) => [s.door, !wide && s.doorNarrow, transition('background-color, transform', Dur.base, Ease.out), hovered && s.doorHover, pressed && s.doorPressed]}>
            {({ hovered }) => (
              <>
                <Text style={[s.doorText, transition('color', Dur.base), hovered && s.doorTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  {d.label}
                </Text>
                {wide && (
                  <View style={[transition('transform', Dur.base, Ease.out), hovered && s.arrowGo]}>
                    <ArrowIcon size={15} color={hovered ? Brand.red : Brand.offWhite} weight={2.2} />
                  </View>
                )}
              </>
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 15 },
  wrapWide: { bottom: 26 },
  wrapNarrow: { bottom: 14, paddingHorizontal: 12 },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: 999,
    backgroundColor: Brand.red,
    boxShadow: '0 16px 40px rgba(120, 16, 20, 0.34)',
    opacity: 0,
    transform: [{ translateY: 90 }],
    ...transition('transform, opacity', Dur.slow, Ease.out),
    ...web({ willChange: 'transform, opacity' }),
  },
  dockNarrow: { alignSelf: 'stretch' },
  lead: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1, color: Brand.offWhiteDim, textTransform: 'uppercase', paddingLeft: 18, paddingRight: 8 },
  door: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, paddingHorizontal: 20, borderRadius: 999 },
  doorNarrow: { flex: 1, paddingHorizontal: 6 },
  doorHover: { backgroundColor: Brand.offWhite },
  doorPressed: { transform: [{ scale: 0.95 }] },
  doorText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, color: Brand.offWhite, textTransform: 'uppercase' },
  doorTextHover: { color: Brand.red },
  arrowGo: { transform: [{ translateX: 4 }] },
});
