import { usePathname, useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ArrowIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { SITE_SECTIONS, SiteFooter } from '@/components/SiteFooter';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { Dur, Ease, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { headingLevel } from '@/constants/a11y';

export const CONTACT_EMAIL = 'contact@shroo.uk';

/**
 * The frame the housekeeping pages share — about, how it works, the
 * questions, contact, privacy, terms, cookies. Same shape as every other
 * page (small red line, big title in the logo's face, the site's footer),
 * plus the one thing these pages need of their own: the list of all of them,
 * with the one you're on marked, so reading one never strands you from the
 * rest. On a wide screen the list rides down the left as you read; on a
 * phone it's a row of pills under the title.
 *
 * The site's header (menu, search, wardrobe) comes from the root layout, as
 * on a product or shop page.
 */
export function InfoShell({ title, intro, note, children }: { title: string; intro?: string; /** A small line under the intro — "last updated…". */ note?: string; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const pathname = usePathname();
  const router = useRouter();
  const kicker = SITE_SECTIONS.find((sec) => sec.links.some((l) => l.href === pathname))?.title ?? 'shroo';
  // From one housekeeping page to the next swaps the page rather than
  // stacking it, so "back" still means "back to where I was shopping".
  const go = (href: Href) => (href === '/style' ? router.push(href) : router.replace(href));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={[s.page, { paddingHorizontal: wide ? 48 : 20, paddingTop: wide ? 56 : 28 }]}>
        <View style={enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)}>
          <Kicker>{kicker}</Kicker>
          <Display size={TextSize.large} color={Brand.red} style={s.title}>
            {title}
          </Display>
          {!!intro && <Text style={[s.intro, wide && s.introWide]}>{intro}</Text>}
          {!!note && <Text style={s.note}>{note}</Text>}
        </View>

        {!wide && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.pills} contentContainerStyle={s.pillsRow} role="navigation" aria-label="more about shroo">
            {SITE_SECTIONS.flatMap((sec) => sec.links).map((l) => {
              const here = l.href === pathname;
              return (
                <Pressable key={l.label} onPress={() => go(l.href)} accessibilityRole="link" accessibilityState={{ selected: here }} style={[s.pill, here && s.pillOn]}>
                  <Text style={[s.pillText, here && s.pillTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {l.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={[s.columns, wide && s.columnsWide]}>
          {wide && (
            <View style={[s.aside, web({ position: 'sticky', top: 32 })]} role="navigation" aria-label="more about shroo">
              {SITE_SECTIONS.map((sec) => (
                <View key={sec.title} style={s.group}>
                  <Text style={s.groupTitle} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {sec.title}
                  </Text>
                  {sec.links.map((l) => {
                    const here = l.href === pathname;
                    return (
                      <Pressable key={l.label} onPress={() => go(l.href)} accessibilityRole="link" accessibilityState={{ selected: here }} style={s.navRow}>
                        {({ hovered }) => (
                          <>
                            <View style={[s.navMark, transition('transform, opacity', Dur.base, Ease.out), (here || hovered) && s.navMarkOn]} />
                            <Text style={[s.navText, transition('color, transform', Dur.base, Ease.out), (here || hovered) && s.navTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                              {l.label}
                            </Text>
                          </>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
          <View style={s.main}>{children}</View>
        </View>
      </View>
      <SiteFooter />
    </ScrollView>
  );
}

/** A titled stretch of a housekeeping page: small red name, then the words. */
export function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Reveal style={s.section}>
      <Text style={s.h2} accessibilityRole="header" {...headingLevel(2)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
        {title}
      </Text>
      {children}
    </Reveal>
  );
}

/** A paragraph of a housekeeping page. */
export function P({ children }: { children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  return <Text style={s.p}>{children}</Text>;
}

/** A link inside a paragraph — to another page of the site, or (given an email address) to write to it. */
export function InfoLink({ children, href, email }: { children: string; href?: Href; email?: string }) {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  return (
    <Text style={s.link} accessibilityRole="link" onPress={() => (email ? Linking.openURL(`mailto:${email}`) : href && router.push(href))}>
      {children}
    </Text>
  );
}

/** A white card on a housekeeping page; `onPress` makes the whole card a link with an arrow that slides. */
export function InfoCard({ children, onPress, accessibilityLabel }: { children: ReactNode; onPress?: () => void; accessibilityLabel?: string }) {
  const s = useThemedStyles(makeStyles);
  if (!onPress) return <View style={s.card}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={accessibilityLabel} style={({ hovered, pressed }) => [s.card, s.cardLink, transition('border-color, box-shadow, transform', Dur.base, Ease.out), hovered && s.cardHover, pressed && s.cardPressed]}>
      {({ hovered }) => (
        <>
          <View style={s.cardBody}>{children}</View>
          <View style={[s.cardArrow, transition('transform, background-color', Dur.base, Ease.out), hovered && s.cardArrowOn]}>
            <ArrowIcon size={18} color={hovered ? Brand.offWhite : Brand.red} weight={2.2} />
          </View>
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 1240, alignSelf: 'center', paddingBottom: 88 },
    title: { marginTop: 10 },
    intro: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, marginTop: 14 },
    introWide: { fontSize: TextSize.small, lineHeight: 21, maxWidth: 760, marginTop: 18 },
    note: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint, marginTop: 10 },

    pills: { marginTop: 22, marginHorizontal: -20, flexGrow: 0 },
    pillsRow: { gap: 8, paddingHorizontal: 20 },
    pill: { height: 38, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' },
    pillOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    pillText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    pillTextOn: { fontFamily: Fonts.sansBold, color: Brand.offWhite },

    columns: { marginTop: 28 },
    columnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 72, marginTop: 56 },
    aside: { width: 232, gap: 30 },
    group: { gap: 2 },
    groupTitle: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: c.textFaint, marginBottom: 8 },
    navRow: { flexDirection: 'row', alignItems: 'center', minHeight: 36, ...web({ cursor: 'pointer' }) },
    // A short red bar that grows in beside the page you're on (or pointing at).
    navMark: { position: 'absolute', left: 0, width: 18, height: 2.5, borderRadius: 2, backgroundColor: Brand.red, opacity: 0, transform: [{ scaleX: 0 }], ...web({ transformOrigin: 'left center' }) },
    navMarkOn: { opacity: 1, transform: [{ scaleX: 1 }] },
    navText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    navTextOn: { fontFamily: Fonts.sansBold, color: Brand.red, transform: [{ translateX: 28 }] },
    main: { flex: 1, minWidth: 0, maxWidth: 760, gap: 40 },

    section: { gap: 12 },
    h2: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: Brand.red, marginBottom: 2 },
    p: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.text },
    link: { fontFamily: Fonts.sansBold, color: Brand.red, textDecorationLine: 'underline', ...web({ cursor: 'pointer' }) },

    card: { backgroundColor: c.card, borderRadius: 22, padding: 24, gap: 10, borderWidth: 1.5, borderColor: 'transparent', boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    cardLink: { flexDirection: 'row', alignItems: 'center', gap: 18, ...web({ cursor: 'pointer' }) },
    cardHover: { borderColor: Brand.red, boxShadow: '0 14px 34px rgba(187,38,43,0.14)', transform: [{ translateY: -2 }] },
    cardPressed: { transform: [{ scale: 0.99 }] },
    cardBody: { flex: 1, minWidth: 0, gap: 6 },
    cardArrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
    cardArrowOn: { backgroundColor: Brand.red, transform: [{ translateX: 4 }] },
  });
