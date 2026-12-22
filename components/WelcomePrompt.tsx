import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ShrooLogo } from '@/components/ShrooLogo';
import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { Dur, Ease, enter, web } from '@/constants/motion';
import { isValidEmail } from '@/constants/signup';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { lookedRound, markWelcomeSeen, setPendingSignIn, setWelcomeOpen, shouldShowWelcome, WELCOME_AFTER_MS, welcomeSeen } from '@/constants/welcomePrompt';
import { useAccount } from '@/contexts/AuthContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { SUBSCRIBER_CONSENT } from '@/functions/_lib/forms';


/**
 * The sign-in card in the middle of the screen, shown once when someone first
 * arrives, once they've had a look round (rules in `constants/welcomePrompt.ts`). Typing an email here goes
 * to the sign-in page with the code already on its way; "view as guest"
 * closes it for good. Website only; mounted once in the root layout.
 */
export function WelcomePrompt() {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const pathname = usePathname();
  const { configured, status } = useAccount();
  // Ready once they've been here a while or clicked around; closed once they choose.
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(false);
  const [email, setEmail] = useState('');
  const [joinEmails, setJoinEmails] = useState(false);
  const [error, setError] = useState<string | undefined>();

  // Waits on quiet pages (forms, legal) and goes if they sign in some other way.
  const shown = ready && !closed && shouldShowWelcome({ platform: Platform.OS, configured, status, pathname, seen: welcomeSeen() });

  useEffect(() => {
    if (Platform.OS !== 'web' || welcomeSeen()) return;
    const started = Date.now();
    let clicks = 0;
    const check = () => {
      if (!lookedRound({ msOnSite: Date.now() - started, clicks })) return;
      setReady(true);
      stop();
    };
    const onClick = () => {
      clicks += 1;
      check();
    };
    const timer = setTimeout(check, WELCOME_AFTER_MS);
    window.addEventListener('click', onClick, true);
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener('click', onClick, true);
    };
    return stop;
  }, []);

  useEffect(() => {
    setWelcomeOpen(shown);
    return () => setWelcomeOpen(false);
  }, [shown]);

  const guest = () => {
    markWelcomeSeen('guest');
    setClosed(true);
  };

  // Escape is "view as guest", as on any dialog.
  useEffect(() => {
    if (!shown || Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') guest();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown]);

  if (!shown) return null;

  const signIn = () => {
    const address = email.trim();
    if (!isValidEmail(address)) return setError('enter your email address.');
    setPendingSignIn({ email: address, joinEmails });
    markWelcomeSeen('sign-in');
    setClosed(true);
    router.push('/sign-in');
  };

  return (
    <View style={s.wrap} role="dialog" aria-modal aria-label="sign in">
      <Pressable style={[s.backdrop, enter({ opacity: 0 }, Dur.base)]} onPress={guest} accessibilityLabel="view as guest" tabIndex={-1} />
      <View style={[s.card, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0) scale(0.98)' }, Dur.slow, 0, Ease.spring)]}>
        <View style={s.logo}>
          <ShrooLogo height={30} color={Brand.red} />
        </View>
        <Text style={s.line} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          sign in to keep your wardrobes.{'\n'}no password, just a code by email.
        </Text>
        <TextField
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            if (error) setError(undefined);
          }}
          placeholder="your email"
          error={error}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="go"
          onSubmitEditing={signIn}
          accessibilityLabel="email"
        />
        <ConsentBox label={SUBSCRIBER_CONSENT} checked={joinEmails} onChange={setJoinEmails} />
        <Button label="sign in" onPress={signIn} full arrow accessibilityLabel="sign in" />
        <Pressable onPress={guest} style={s.guest} accessibilityRole="button" hitSlop={8}>
          <Text style={s.guestText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            view as guest
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    // Above the cookie banner (50) and the question card (40), which both wait while this is up.
    wrap: { position: 'fixed' as 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 60, alignItems: 'center', justifyContent: 'center', padding: 18 },
    backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(30,27,24,0.45)', ...web({ cursor: 'default', backdropFilter: 'blur(2px)' }) },
    card: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: c.card,
      borderRadius: 22,
      paddingTop: 28,
      paddingBottom: 14,
      paddingHorizontal: 22,
      gap: 14,
      boxShadow: '0 18px 60px rgba(30,27,24,0.28)',
    },
    logo: { alignItems: 'center', marginBottom: 2 },
    line: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.text, textAlign: 'center' },
    guest: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12, ...web({ cursor: 'pointer' }) },
    guestText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, textDecorationLine: 'underline' },
  });
