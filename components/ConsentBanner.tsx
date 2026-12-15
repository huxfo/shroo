import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InfoLink } from '@/components/web/InfoShell';
import { affiliateLinksEnabled } from '@/constants/affiliate';
import { bannerAsks, setAffiliateConsent, setCountConsent, useAffiliateConsent, useCountConsent } from '@/constants/consent';
import { useWelcomeOpen } from '@/constants/welcomePrompt';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

const COPY = {
  both: 'ok to use a cookie to count return visits (just a random number), and affiliate links when you go to a shop? we earn a little, you pay the same.',
  count: 'ok to use a cookie to count return visits? it’s just a random number, nothing about you.',
  affiliate: 'we don’t track you for ads. just let us know if you’re ok with affiliate links when you go to a shop: we earn a little, you pay the same.',
};

/**
 * Asks once about what's still unanswered: the counting cookie, and (when a
 * network is switched on) affiliate links. Both answers are one tap and
 * equally easy; the cookies page lets each be changed on its own. Website only.
 */
export function ConsentBanner() {
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const asks = bannerAsks(affiliateLinksEnabled(), useAffiliateConsent(), useCountConsent());
  // Waits while the sign-in prompt is up, so only one thing asks at a time.
  const welcomeOpen = useWelcomeOpen();
  if (Platform.OS !== 'web' || (!asks.affiliate && !asks.count) || welcomeOpen) return null;
  const answer = (v: 'yes' | 'no') => {
    if (asks.affiliate) setAffiliateConsent(v);
    if (asks.count) setCountConsent(v);
  };

  return (
    <View style={[s.wrap, { paddingBottom: 12 + insets.bottom }]} role="dialog" aria-label="cookies">
      <View style={s.card}>
        <Text style={s.text} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {asks.affiliate && asks.count ? COPY.both : asks.count ? COPY.count : COPY.affiliate} <InfoLink href="/cookies">more</InfoLink>
        </Text>
        <View style={s.buttons}>
          <Pressable onPress={() => answer('no')} accessibilityRole="button" style={[s.btn, s.btnQuiet]}>
            <Text style={[s.btnText, s.btnTextQuiet]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              no thanks
            </Text>
          </Pressable>
          <Pressable onPress={() => answer('yes')} accessibilityRole="button" style={s.btn}>
            <Text style={s.btnText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              that’s fine
            </Text>
          </Pressable>
        </View>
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
    text: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, color: c.text },
    buttons: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' },
    btn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    btnQuiet: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: Brand.red },
    btnText: { fontFamily: Fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
    btnTextQuiet: { color: Brand.red },
  });
