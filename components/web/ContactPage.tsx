import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { WordLink } from '@/components/grid/Grid';
import { Button } from '@/components/ui/Button';
import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';
import { Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * One way to reach us, made as easy as it can be: the address, a button that
 * opens your email app with it filled in, and — on the website, for anyone
 * whose browser has no email app set up — a word that copies it.
 */
export function ContactPage() {
  const s = useThemedStyles(makeStyles);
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
      <InfoSection title="email">
        <View>
          <Text style={s.address} selectable>
            {CONTACT_EMAIL}
          </Text>
          {Platform.OS === 'web' && (
            <WordLink role="button" onPress={copy} label={copied ? 'address copied' : 'copy the email address'}>
              {copied ? 'copied' : 'copy the address'}
            </WordLink>
          )}
        </View>
        <Button label="write an email" onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} size="lg" full role="link" accessibilityHint="opens your email app" />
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
    address: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
  });
