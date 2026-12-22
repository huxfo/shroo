import { StyleSheet, View } from 'react-native';

import { Marquee } from '@/components/motion/Marquee';
import { Reveal } from '@/components/motion/Reveal';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { EmailSignupCard } from '@/components/web/EmailSignupCard';
import { Brand, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The end of the home page: after the stories, back to the shop. One line
 * and three ways in — women, men, everything — on off-white under a slow
 * band of the words sliding by, so it reads as a full stop before the red
 * footer. Then the email sign-up, for anyone who wants to hear when new
 * shops join.
 */
export function ClosingBand({ wide, pad, onDepartment, onShop }: { wide: boolean; pad: number; onDepartment: (label: string) => void; onShop: () => void }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.band}>
      {wide && (
      <View style={s.tape} importantForAccessibility="no-hide-descendants" aria-hidden>
        <Marquee speed={wide ? 52 : 38} reverse>
          <Display size={TextSize.medium} color={Brand.red} header={false} style={s.tapeText}>
            shop independent
          </Display>
          <View style={s.tapeDot} />
          <Display size={TextSize.medium} color={Brand.red} header={false} style={s.tapeText}>
            buy direct
          </Display>
          <View style={s.tapeDot} />
        </Marquee>
      </View>
      )}
      <Reveal style={[s.inner, { paddingHorizontal: pad, paddingVertical: wide ? 88 : 52 }]}>
        <Kicker>that’s the magazine</Kicker>
        <Display size={TextSize.large} color={Brand.red} align="center" style={s.title}>
          {'now go\nshop independent.'}
        </Display>
        <View style={[s.doors, { flexDirection: wide ? 'row' : 'column', alignSelf: wide ? 'center' : 'stretch' }]}>
          <Button label="shop women" onPress={() => onDepartment('women')} variant="outline" size="lg" arrow role="link" full={!wide} />
          <Button label="shop men" onPress={() => onDepartment('men')} variant="outline" size="lg" arrow role="link" full={!wide} />
          <Button label="shop everything" onPress={onShop} size="lg" arrow role="link" full={!wide} />
        </View>
        <View style={s.signup}>
          <EmailSignupCard source="home page" intro="new independent shops as they join shroo, Manchester first. no spam." />
        </View>
      </Reveal>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    band: { backgroundColor: c.bg, marginTop: 72 },
    tape: { borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: Brand.red, paddingVertical: 10, overflow: 'hidden' },
    tapeText: { paddingHorizontal: 4 },
    tapeDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Brand.red, marginHorizontal: 26, alignSelf: 'center' },
    inner: { width: '100%', maxWidth: 1100, alignSelf: 'center', alignItems: 'center' },
    title: { marginTop: 14 },
    doors: { gap: 12, marginTop: 36 },
    signup: { width: '100%', marginTop: 56, alignItems: 'center' },
  });
