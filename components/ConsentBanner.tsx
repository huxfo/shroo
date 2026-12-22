import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConsentBox } from '@/components/ui/ConsentBox';
import { InfoLink } from '@/components/web/InfoShell';
import { affiliateLinksEnabled } from '@/constants/affiliate';
import { bannerAsks, setAffiliateConsent, setCountConsent, useAffiliateConsent, useCountConsent } from '@/constants/consent';
import { useWelcomeOpen } from '@/constants/welcomePrompt';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

const COPY = {
  both: 'mind if we use cookies? one counts return visits (just a random number), and one tells shops we sent you, so we earn a little when you buy. you pay the same.',
  count: 'mind if we use a cookie to count return visits? it’s just a random number, nothing about you.',
  affiliate: 'mind if shops know we sent you? we earn a little when you buy, and you pay the same.',
};

/** Each option in the "choose" menu starts off: a box ticked for you isn't a yes under UK rules. */
const OPTIONS = {
  count: { title: 'counting return visits', text: 'a cookie with a random number, so we can see how many people come back. nothing about you.' },
  affiliate: { title: 'affiliate links', text: 'when you go to a shop, an affiliate network notes that shroo sent you, so we earn a little if you buy. you pay the same.' },
};

/**
 * Asks once about what's still unanswered: the counting cookie, and (when a
 * network is switched on) affiliate links. "that's fine" says yes to all of
 * it; "choose" opens a menu with each option on its own, all unticked, and a
 * save button. The cookies page lets each be changed later. Website only.
 */
export function ConsentBanner() {
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  // On a phone it's a slim strip along the bottom, so the page still shows above it.
  const slim = useWindowDimensions().width < 600;
  const affiliateOn = affiliateLinksEnabled();
  const asks = bannerAsks(affiliateOn, useAffiliateConsent(), useCountConsent());
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState({ count: false, affiliate: false });
  // Waits while the sign-in prompt is up, so only one thing asks at a time.
  const welcomeOpen = useWelcomeOpen();
  if (Platform.OS !== 'web' || (!asks.affiliate && !asks.count) || welcomeOpen) return null;

  const acceptAll = () => {
    if (asks.affiliate) setAffiliateConsent('yes');
    if (asks.count) setCountConsent('yes');
  };
  const save = () => {
    // Everything listed in the menu gets an answer, so the banner doesn't come back.
    if (affiliateOn) setAffiliateConsent(picked.affiliate ? 'yes' : 'no');
    setCountConsent(picked.count ? 'yes' : 'no');
  };
  const listed = (['count', 'affiliate'] as const).filter((k) => k === 'count' || affiliateOn);

  return (
    <View style={[s.wrap, slim && s.wrapSlim, { paddingBottom: (slim ? 0 : 12) + insets.bottom }]} role="dialog" aria-label="cookies">
      <View style={[s.card, slim && s.cardSlim]}>
        {choosing ? (
          <>
            <Text style={s.title} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              your cookie choices
            </Text>
            <ScrollView style={s.menu} contentContainerStyle={s.menuInner}>
              <View style={s.option}>
                <Text style={s.optionTitle} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  needed to sign in (always on)
                </Text>
                <Text style={s.optionText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  only set if you sign in, to keep you signed in.
                </Text>
              </View>
              {listed.map((k) => (
                <View key={k} style={s.option}>
                  <ConsentBox label={OPTIONS[k].title} checked={picked[k]} onChange={(v) => setPicked((p) => ({ ...p, [k]: v }))} />
                  <Text style={[s.optionText, s.optionIndent]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {OPTIONS[k].text}
                  </Text>
                </View>
              ))}
              <Text style={s.optionText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                change these any time on the <InfoLink href="/cookies">cookies page</InfoLink>.
              </Text>
            </ScrollView>
            <View style={s.buttons}>
              <Pressable onPress={() => setChoosing(false)} accessibilityRole="button" style={[s.btn, s.btnQuiet]}>
                <Text style={[s.btnText, s.btnTextQuiet]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  back
                </Text>
              </Pressable>
              <Pressable onPress={save} accessibilityRole="button" style={s.btn}>
                <Text style={s.btnText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  save
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={[s.text, slim && s.textSlim]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {asks.affiliate && asks.count ? COPY.both : asks.count ? COPY.count : COPY.affiliate} <InfoLink href="/cookies">more</InfoLink>
            </Text>
            <View style={s.buttons}>
              <Pressable onPress={() => setChoosing(true)} accessibilityRole="button" style={[s.btn, s.btnQuiet]}>
                <Text style={[s.btnText, s.btnTextQuiet]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  choose
                </Text>
              </Pressable>
              <Pressable onPress={acceptAll} accessibilityRole="button" style={s.btn}>
                <Text style={s.btnText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  that’s fine
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    wrap: { position: 'fixed' as 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, alignItems: 'center', zIndex: 50 },
    card: {
      width: '100%',
      maxWidth: 760,
      backgroundColor: c.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: c.line,
      padding: 16,
      gap: 12,
      boxShadow: '0 8px 30px rgba(30,27,24,0.18)',
    },
    wrapSlim: { paddingHorizontal: 0 },
    cardSlim: { borderRadius: 0, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0, paddingHorizontal: 14, paddingVertical: 10, gap: 8, boxShadow: '0 -4px 18px rgba(30,27,24,0.12)' },
    text: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    textSlim: { fontSize: TextSize.small, lineHeight: 19 },
    title: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },
    menu: { maxHeight: '55vh' as unknown as number },
    menuInner: { gap: 16, paddingVertical: 4 },
    option: { gap: 4 },
    optionTitle: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 21, color: c.text },
    optionText: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.textDim },
    optionIndent: { marginLeft: 34 },
    buttons: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' },
    btn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    btnQuiet: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: Brand.red },
    btnText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: '#FFFFFF' },
    btnTextQuiet: { color: Brand.red },
  });
