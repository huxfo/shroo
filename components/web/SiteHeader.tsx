import { usePathname, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Col, GUTTER, Row, WordLink, Words } from '@/components/grid/Grid';
import { heroHeight } from '@/components/home/RedHome';
import { SearchBody } from '@/components/search/SearchBody';
import { ShrooLogo } from '@/components/ShrooLogo';
import { Dur, transition } from '@/constants/motion';
import { TAGLINE } from '@/constants/positioning';
import { Brand, type Palette } from '@/constants/theme';
import { useSearch } from '@/contexts/SearchContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { useScrollChrome } from '@/hooks/useScrollChrome';

export type MainTab = 'index' | 'wardrobe' | 'profile';

/**
 * The one header of the whole site, and it's four words: women, men, search,
 * wardrobe, each in its own column of the grid, hanging from a rule. The one
 * you're in is red. The logo stands in the first column and always goes home.
 *
 * The home page opens on a red field with the logo as wide as the page
 * (`RedHome`), so there the header is part of the field: white on red, the
 * tagline where the logo would be. Once the field has scrolled away the
 * header turns white and picks the logo up.
 *
 * **Search** opens a sheet from the top (`SearchBody`), from the word or by
 * pressing "/". Results always show on the home screen, wherever the search
 * started. Everything else (the shops, your profile, the housekeeping pages)
 * is in the footer.
 */
export function SiteHeader({
  active,
  onHome,
  onBack,
  onWardrobe,
}: {
  /** Which main screen is showing, if one is. */
  active?: MainTab;
  /** Go to the home feed. The search is left as it is (the logo clears it first). */
  onHome: () => void;
  onBack?: () => void;
  onWardrobe: () => void;
}) {
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const wide = useIsWideWeb();
  const { width: windowW, height: windowH } = useWindowDimensions();
  const { query, submitted, clear } = useSearch();
  const { items } = useWardrobe();
  const saved = items.length;
  const [searchOpen, setSearchOpen] = useState(false);

  // On the home page's red field until it has scrolled away.
  const home = active === 'index' && !submitted;
  const [past, setPast] = useState(false);
  // A search swaps the page underneath for a fresh one, which starts at its top.
  const [wasHome, setWasHome] = useState(home);
  if (wasHome !== home) {
    setWasHome(home);
    if (home) setPast(false);
  }
  const red = home && !past;
  const bar = useRef<View>(null);
  const edge = heroHeight(windowW, wide);
  const onScroll = useCallback(
    (_progress: number, _scrolled: boolean, top?: number) => {
      if (home && top !== undefined) setPast(top > edge);
    },
    [home, edge],
  );
  useScrollChrome(bar, onScroll, pathname);

  // "/" opens search from anywhere on the website, the way it does on most
  // sites people search a lot, unless you're already typing somewhere.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const goHome = () => {
    clear();
    onHome();
  };
  const closeSearch = () => setSearchOpen(false);
  const shop = (href: Href) => () => router.push(href);
  const words = [
    { word: 'women', label: 'shop women', on: pathname === '/shop/women', onPress: shop('/shop/women') },
    { word: 'men', label: 'shop men', on: pathname === '/shop/men', onPress: shop('/shop/men') },
    { word: 'search', label: submitted ? `search, showing ${query}` : 'search', on: active === 'index' && submitted, onPress: () => setSearchOpen(true), button: true },
    { word: wide && saved > 0 ? `wardrobe ${saved}` : 'wardrobe', label: saved > 0 ? `wardrobe, ${saved} saved` : 'wardrobe', on: active === 'wardrobe' || pathname.startsWith('/wardrobe'), onPress: onWardrobe },
  ];
  const nav = words.map((w) => (
    <Col key={w.label.split(',')[0]} rule on={w.on} style={s.word}>
      <WordLink bold on={w.on} role={w.button ? 'button' : 'link'} label={w.label} onPress={w.onPress} style={s.hit}>
        {w.word}
      </WordLink>
    </Col>
  ));
  const logo = (
    <Pressable onPress={goHome} accessibilityRole="link" accessibilityLabel="Shroo, home">
      <ShrooLogo fill color={Brand.red} />
    </Pressable>
  );
  // The app has no browser button to go back with.
  const back = Platform.OS !== 'web' && !!onBack && (
    <WordLink role="button" onPress={onBack}>
      back
    </WordLink>
  );

  return (
    <>
      <View ref={bar} style={[s.bar, { paddingTop: insets.top + GUTTER }, red && s.barRed]}>
        {wide ? (
          <Row ink={red ? Brand.offWhite : undefined}>
            {home ? (
              <Col span={2} rule={red}>
                {red ? <Words bold>{TAGLINE}</Words> : <View style={s.smallLogo}>{logo}</View>}
              </Col>
            ) : (
              <>
                <Col style={s.logo}>{logo}</Col>
                <Col>{back}</Col>
              </>
            )}
            {nav}
          </Row>
        ) : (
          <>
            {!home && (
              <View style={s.phoneTop}>
                <View style={s.phoneLogo}>{logo}</View>
                {back}
              </View>
            )}
            <Row ink={red ? Brand.offWhite : undefined} style={s.phoneNav}>
              {nav}
            </Row>
          </>
        )}
      </View>

      {/* Search: a sheet from the top, the whole screen on a phone. */}
      <Modal visible={searchOpen} transparent animationType="fade" onRequestClose={closeSearch}>
        <Pressable style={[StyleSheet.absoluteFill, s.scrim]} onPress={closeSearch} accessibilityRole="button" accessibilityLabel="close search" />
        <View style={[s.sheet, wide ? { height: Math.min(windowH - 48, 660) } : s.sheetPhone, { paddingTop: insets.top, paddingBottom: wide ? 0 : insets.bottom }]}>
          <SearchBody
            wide={wide}
            onClose={closeSearch}
            onRan={() => {
              setSearchOpen(false);
              onHome();
            }}
          />
        </View>
      </Modal>
    </>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    bar: { backgroundColor: c.bg, zIndex: 20, ...transition('background-color', Dur.base) },
    barRed: { backgroundColor: Brand.red },
    // The words reach down to a finger's height without pushing the page down.
    word: { paddingTop: 0 },
    hit: { alignSelf: 'stretch', paddingTop: 10, minHeight: 44 },
    logo: { paddingBottom: GUTTER },
    smallLogo: { width: 110 },
    phoneTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: GUTTER, paddingBottom: 14 },
    phoneLogo: { width: 110 },
    phoneNav: { gap: 10 },

    scrim: { backgroundColor: c.scrim },
    sheet: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: c.bg, paddingHorizontal: GUTTER },
    sheetPhone: { bottom: 0 },
  });
