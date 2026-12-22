import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { ArrowIcon, LockIcon, ProfileIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useAccount } from '@/contexts/AuthContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The one entry point into `/account` — a card on the profile: who's signed
 * in (or that nobody needs to be), and that this is where exporting and
 * erasing your data live.
 */
export function AccountLink({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const account = useAccount();
  const signedIn = account.status === 'authenticated';

  const label = signedIn ? (account.email ?? 'account') : account.configured ? 'sign in' : 'account & data';

  return (
    <Pressable
      style={({ hovered, pressed }) => [s.card, transition('transform, box-shadow', Dur.base, Ease.out), hovered && s.hover, pressed && s.pressed, style]}
      onPress={() => router.push('/account')}
      accessibilityRole="button"
      accessibilityLabel={`${label}. opens account settings`}>
      {({ hovered }) => (
        <>
          <View style={s.labelRow}>
            <ProfileIcon size={17} color={Brand.red} weight={2} />
            <Text style={s.label} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {signedIn ? 'signed in' : 'account'}
            </Text>
            <View style={[transition('transform', Dur.base, Ease.out), hovered && s.arrowGo]}>
              <ArrowIcon size={16} color={Brand.red} weight={2.2} />
            </View>
          </View>
          <Text style={s.title} numberOfLines={1}>
            {label}
          </Text>
          <Text style={s.sub}>{signedIn ? 'your wardrobes are saved to your profile, on any device.' : account.configured ? 'keep your wardrobes on any device. we email you a code, no password.' : 'export a copy of everything you’ve saved, or erase it from this device.'}</Text>
          <View style={s.private}>
            <LockIcon size={14} color={c.textDim} weight={2} />
            <Text style={s.privateText}>{signedIn ? 'only you can see it' : 'kept on this device'}</Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { padding: 24, borderRadius: 22, backgroundColor: c.card, boxShadow: '0 1px 2px rgba(30,27,24,0.05)', ...web({ cursor: 'pointer' }) },
    hover: { transform: [{ translateY: -3 }], boxShadow: '0 18px 40px rgba(30,27,24,0.10)' },
    pressed: { transform: [{ scale: 0.99 }] },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 1, color: Brand.red, textTransform: 'uppercase' },
    arrowGo: { transform: [{ translateX: 4 }] },
    title: { fontFamily: Fonts.display, fontSize: TextSize.medium, color: c.text, marginTop: 14 },
    sub: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.textDim, marginTop: 6 },
    private: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 'auto', paddingTop: 16 },
    privateText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
  });
