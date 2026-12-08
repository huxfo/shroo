import { useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ArrowIcon, ChevronIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { ShrooLogo } from '@/components/ShrooLogo';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE } from '@/constants/theme';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { headingLevel } from '@/constants/a11y';
import { TAGLINE } from '@/constants/positioning';

/**
 * The site footer — about, contact, privacy and the other housekeeping pages,
 * at the bottom of the main feed (after "view more") and of every info page.
 * The pages themselves share one frame (`components/web/InfoShell.tsx`);
 * the footer is here so they have a home.
 *
 * It's also the site's sign-off, so it's the one solid red block on every
 * page: what Shroo is in a line and a way back into the shop, the links, and
 * the logo as wide as the page — live letters that lean towards the pointer
 * (`ShrooLogo`), and take you home. On the website a button at the very end
 * runs the page back up to the top.
 */
export const SITE_SECTIONS: { title: string; links: { label: string; href: Href }[] }[] = [
  {
    title: 'shroo',
    links: [
      { label: 'the shops', href: '/shops' },
      { label: 'about', href: '/about' },
      { label: 'how it works', href: '/how-it-works' },
      { label: 'contact', href: '/contact' },
      { label: 'get the emails', href: '/join' },
      { label: 'list your shop', href: '/list-your-shop' },
    ],
  },
  {
    title: 'help',
    links: [
      { label: 'faqs', href: '/faq' },
      { label: 'sizing help', href: '/style' },
    ],
  },
  {
    title: 'legal',
    links: [
      { label: 'privacy & confidentiality', href: '/privacy' },
      { label: 'terms of use', href: '/terms' },
      { label: 'cookies', href: '/cookies' },
    ],
  },
];

const PAGE_MAX = 1240;
/** The wordmark artwork's width over its height (see `ShrooLogo`). */
const LOGO_ASPECT = 1165 / 321;

export function SiteFooter() {
  const router = useRouter();
  const wide = useIsWideWeb();
  const pad = wide ? 48 : 20;
  const foot = useRef<View>(null);
  // Measured, not read off the window: the footer also sits inside narrower
  // pages, and the pre-rendered HTML has no window at all.
  const [room, setRoom] = useState(0);
  const logoH = Math.round(Math.min(wide ? 300 : 120, room / LOGO_ASPECT));

  // The site scrolls inside each screen, not the window — so find the
  // scroller this footer is at the bottom of, and send that to the top.
  const toTop = () => {
    let el = (foot.current as unknown as HTMLElement | null)?.parentElement ?? null;
    while (el && !(el.scrollHeight - el.clientHeight > 80 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el?.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  };

  return (
    <View ref={foot} style={s.footer}>
      <View style={[s.inner, { paddingHorizontal: pad, paddingTop: wide ? 72 : 44 }]}>
        <View style={[s.top, wide && s.topWide]}>
          <Reveal style={[s.pitch, wide && s.pitchWide]}>
            <Display size={wide ? 58 : 36} color={Brand.offWhite} header={false}>
              {'independent shops.\none place.'}
            </Display>
            <Text style={s.pitchText}>independent UK shops, Manchester first, searched in one go. find it here, then buy it from the shop itself.</Text>
            <Button label="shop everything" onPress={() => router.push('/shop/all')} variant="onRed" arrow role="link" style={s.pitchButton} />
          </Reveal>

          <View style={[s.columns, wide && s.columnsWide]}>
            {SITE_SECTIONS.map((sec) => (
              <View key={sec.title} style={s.column}>
                <Text style={s.heading} accessibilityRole="header" {...headingLevel(2)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  {sec.title}
                </Text>
                {sec.links.map((l) => (
                  <Pressable key={l.label} onPress={() => router.push(l.href)} accessibilityRole="link" hitSlop={6} style={s.linkRow}>
                    {({ hovered }) => (
                      <>
                        {/* The arrow is always there, so nothing shifts — it just slides into view. */}
                        <View style={[s.linkArrow, transition('opacity, transform', Dur.base, Ease.out), hovered && s.linkArrowOn]}>
                          <ArrowIcon size={14} color={Brand.offWhite} weight={2.2} />
                        </View>
                        <Text style={[s.link, transition('transform', Dur.base, Ease.out), hovered && s.linkOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          {l.label}
                        </Text>
                      </>
                    )}
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        </View>

        {/* The logo, as wide as the page. */}
        <View style={[s.markRow, { marginTop: wide ? 72 : 44 }]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
          {logoH > 0 && (
            <Pressable onPress={() => router.push('/')} accessibilityRole="link" accessibilityLabel="shroo — back to the home page" style={s.mark}>
              <ShrooLogo height={logoH} color={Brand.offWhite} interactive />
            </Pressable>
          )}
        </View>

        <View style={[s.bottom, wide && s.bottomWide]}>
          <Text style={s.copy} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            © {new Date().getFullYear()} Shroo · {TAGLINE}
          </Text>
          {Platform.OS === 'web' && (
            <Pressable onPress={toTop} accessibilityRole="button" accessibilityLabel="back to the top of the page" style={s.topLink}>
              {({ hovered, pressed }) => (
                <>
                  <Text style={s.topText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    back to top
                  </Text>
                  <View style={[s.topDisc, transition('transform, background-color', Dur.base, Ease.spring), hovered && s.topDiscHover, pressed && s.topDiscPressed]}>
                    <ChevronIcon direction="up" size={18} color={hovered ? Brand.red : Brand.offWhite} weight={2.2} />
                  </View>
                </>
              )}
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  footer: { marginTop: 32, backgroundColor: Brand.red, overflow: 'hidden' },
  inner: { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', paddingBottom: 28 },

  top: { gap: 40 },
  topWide: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 64 },
  pitch: { alignItems: 'flex-start' },
  pitchWide: { maxWidth: 460 },
  pitchText: { fontFamily: Fonts.sansMedium, fontSize: 15, lineHeight: 22, color: Brand.offWhite, opacity: 0.92, marginTop: 14, maxWidth: 380 },
  pitchButton: { marginTop: 22 },

  columns: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 30 },
  columnsWide: { columnGap: 72, flexWrap: 'nowrap' },
  column: { minWidth: 130, gap: 12 },
  heading: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: Brand.offWhite, opacity: 0.75, letterSpacing: 2.4, textTransform: 'uppercase', marginBottom: 4 },
  linkRow: { flexDirection: 'row', alignItems: 'center' },
  linkArrow: { position: 'absolute', left: 0, opacity: 0, transform: [{ translateX: -8 }] },
  linkArrowOn: { opacity: 1, transform: [{ translateX: 0 }] },
  link: { fontFamily: Fonts.sansSemi, fontSize: 15, color: Brand.offWhite },
  linkOn: { transform: [{ translateX: 20 }] },

  // Room above for the letters to rise into as the pointer runs along them.
  markRow: { alignItems: 'center', paddingTop: 24 },
  mark: { ...web({ cursor: 'pointer' }) },

  bottom: { marginTop: 28, paddingTop: 18, borderTopWidth: 1, borderColor: 'rgba(247,243,236,0.35)', gap: 14 },
  bottomWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  copy: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: Brand.offWhite, opacity: 0.85 },
  topLink: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', ...web({ cursor: 'pointer' }) },
  topText: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2, color: Brand.offWhite, textTransform: 'uppercase' },
  topDisc: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: Brand.offWhite, alignItems: 'center', justifyContent: 'center' },
  topDiscHover: { backgroundColor: Brand.offWhite, transform: [{ translateY: -3 }] },
  topDiscPressed: { transform: [{ scale: 0.92 }] },
});
