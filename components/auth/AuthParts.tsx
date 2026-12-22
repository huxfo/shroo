import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type TextInputProps } from 'react-native';

import { AlertIcon, BackIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { Button } from '@/components/ui/Button';
import { SheetPage } from '@/components/ui/SheetPage';
import { TextField } from '@/components/ui/TextField';
import { Dur, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The frame the three account pages share — sign in, create account, reset
 * password: the page title, a line saying plainly what an account does and
 * doesn't do, and one white card holding the form.
 */
export function AuthPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  return (
    <SheetPage kicker="your account" title={title} intro={intro} width={640}>
      <Reveal style={s.card}>{children}</Reveal>
    </SheetPage>
  );
}

/**
 * Shown in place of any account page when accounts can't work here — the
 * website (pre-launch, see `isSignInDisabled`) or a build with no sign-in
 * service set up. Says so plainly and offers the one way on.
 */
export function AuthUnavailable() {
  const router = useRouter();
  return (
    <AuthPage title="no account needed" intro="your wardrobes and sizes are saved in this browser.">
      <Button label="back to shroo" onPress={() => router.replace('/')} size="lg" full arrow accessibilityLabel="back to shroo" />
    </AuthPage>
  );
}

/** What went wrong, in the words the sign-in service wrote for people, read out as soon as it appears. */
export function ErrorNote({ text }: { text: string | null }) {
  const s = useThemedStyles(makeStyles);
  if (!text) return null;
  return (
    <View style={s.error} accessible accessibilityRole="alert">
      <AlertIcon size={18} color={Brand.red} />
      <Text style={s.errorText}>{text}</Text>
    </View>
  );
}

/** A password box with a show / hide switch inside it, so a typo is something you can see. */
export function PasswordField(props: Omit<TextInputProps, 'style' | 'secureTextEntry'> & { label: string; labelId: string; hint?: string }) {
  const s = useThemedStyles(makeStyles);
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      trail={
        <Pressable onPress={() => setShown((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={shown ? 'hide password' : 'show password'} style={web({ cursor: 'pointer' })}>
          {({ hovered }) => (
            <Text style={[s.show, transition('color', Dur.fast), hovered && s.showHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {shown ? 'hide' : 'show'}
            </Text>
          )}
        </Pressable>
      }
    />
  );
}

/** A line of words that's a way out to somewhere else: "new here? create an account", "back". */
export function TextLink({ lead, label, onPress, accessibilityLabel, back = false }: { lead?: string; label: string; onPress: () => void; accessibilityLabel: string; back?: boolean }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={[s.link, web({ cursor: 'pointer' })]}>
      {({ hovered }) => (
        <>
          {back && <BackIcon size={16} color={Brand.red} weight={2.2} />}
          <Text style={s.linkLead}>
            {lead ? `${lead} ` : ''}
            <Text style={[s.linkStrong, hovered && s.linkHover]}>{label}</Text>
          </Text>
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { gap: 22, marginTop: 32, backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    error: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 16, padding: 14, backgroundColor: c.accentSoft },
    errorText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    show: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: c.textDim },
    showHover: { color: Brand.red },
    link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6, alignSelf: 'center' },
    linkLead: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    linkStrong: { fontFamily: Fonts.sansBold, color: Brand.red },
    linkHover: { textDecorationLine: 'underline' },
  });
