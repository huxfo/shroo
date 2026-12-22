import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { CheckIcon, CopyIcon, MailIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { Button } from '@/components/ui/Button';
import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

/**
 * One way to reach us, made as easy as it can be: the address in big type,
 * a button that opens your email app with it filled in, and — on the website,
 * for anyone whose browser has no email app set up — one that copies it.
 */
export function ContactPage() {
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const [copied, setCopied] = useState(false);

  // "copied" stays up long enough to read, then goes back to "copy the address".
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2600);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = () =>
    navigator.clipboard?.writeText(CONTACT_EMAIL).then(
      () => setCopied(true),
      () => {},
    );

  return (
    <InfoShell title="contact" intro="questions, bugs, a shop you’d like added: email me.">
      <Reveal style={[s.card, wide && s.cardWide]}>
        <View style={s.disc}>
          <MailIcon size={26} color={Brand.offWhite} />
        </View>
        <Text style={s.label}>email us at</Text>
        <Text style={[s.address, wide && s.addressWide]} selectable accessibilityRole="text">
          {CONTACT_EMAIL}
        </Text>
        <View style={s.buttons}>
          <Button label="write an email" onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} size="lg" icon={(color) => <MailIcon size={18} color={color} />} role="link" accessibilityHint="opens your email app" />
          {Platform.OS === 'web' && (
            <Button
              label={copied ? 'copied' : 'copy the address'}
              onPress={copy}
              size="lg"
              variant="outline"
              icon={(color) => (copied ? <CheckIcon size={18} color={color} weight={2.4} /> : <CopyIcon size={18} color={color} />)}
              accessibilityLabel={copied ? 'address copied' : 'copy the email address'}
            />
          )}
        </View>
      </Reveal>

      <InfoSection title="what to expect">
        <P>I’ll reply within a couple of days.</P>
      </InfoSection>

      <InfoSection title="about an order">
        <P>
          if it’s about something you bought, ask the shop. orders never pass through shroo. <InfoLink href="/faq">the questions page</InfoLink> has more.
        </P>
      </InfoSection>
    </InfoShell>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { backgroundColor: c.card, borderRadius: 22, padding: 24, alignItems: 'flex-start', boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    cardWide: { padding: 36 },
    disc: { width: 56, height: 56, borderRadius: 28, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
    label: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: c.textFaint },
    address: { fontFamily: Fonts.display, fontSize: TextSize.medium, lineHeight: 33, color: c.text, marginTop: 6 },
    addressWide: { fontSize: TextSize.medium, lineHeight: 33 },
    buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 24 },
  });
