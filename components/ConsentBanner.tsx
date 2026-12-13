import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InfoLink } from '@/components/web/InfoShell';
import { affiliateLinksEnabled } from '@/constants/affiliate';
import { setAffiliateConsent, useAffiliateConsent } from '@/constants/consent';
import { useWelcomeOpen } from '@/constants/welcomePrompt';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * Asks once whether links to shops may go through an affiliate network (which
 * sets a cookie on its own site). Both answers are one tap and equally easy.
 * Shown only on the website, and only when a network is actually switched on.
 */
export function ConsentBanner() {
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const consent = useAffiliateConsent();
  // Waits while the sign-in prompt is up, so only one thing asks at a time.
  const welcomeOpen = useWelcomeOpen();
  if (Platform.OS !== 'web' || consent !== undefined || !affiliateLinksEnabled() || welcomeOpen) return null;

  return (
    <View style={[s.wrap, { paddingBottom: 12 + insets.bottom }]} role="dialog" aria-label="cookies">
      <View style={s.card}>
        <Text style={s.text} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          we don’t track you for ads. just let us know if you’re ok with affiliate links when you go to a shop: we earn a little, you pay the same. <InfoLink href="/cookies">more</InfoLink>
        </Text>
        <View style={s.buttons}>
          <Pressable onPress={() => setAffiliateConsent('no')} accessibilityRole="button" style={[s.btn, s.btnQuiet]}>
            <Text style={[s.btnText, s.btnTextQuiet]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              no thanks
            </Text>
          </Pressable>
          <Pressable onPress={() => setAffiliateConsent('yes')} accessibilityRole="button" style={s.btn}>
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
