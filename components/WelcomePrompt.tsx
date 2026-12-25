import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { WordLink } from '@/components/grid/Grid';
import { ShrooLogo } from '@/components/ShrooLogo';
import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { Dur, enter, web } from '@/constants/motion';
import { isValidEmail, submitSignup } from '@/constants/signup';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { lookedRound, markWelcomeSeen, setPendingSignIn, setWelcomeOpen, shouldShowWelcome, WELCOME_AFTER_MS, welcomeSeen } from '@/constants/welcomePrompt';
import { useAccount } from '@/contexts/AuthContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { SUBSCRIBER_CONSENT } from '@/functions/_lib/forms';


/**
 * The sign-in card in the middle of the screen, shown once when someone first
 * arrives, once they've had a look round (rules in `constants/welcomePrompt.ts`). Typing a new email
 * here signs them in on the spot; an email that already has a profile goes to
 * the sign-in page with its code on the way; "view as guest"
 * closes it for good. Website only; mounted once in the root layout.
 */
export function WelcomePrompt() {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const pathname = usePathname();
  const account = useAccount();
  const { configured, status } = account;
  const [busy, setBusy] = useState(false);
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

  // A new email is signed in right here, no inbox trip. An email that already
  // has a profile goes to the sign-in page, where its code is entered.
  const signIn = async () => {
    if (busy) return;
    const address = email.trim();
    if (!isValidEmail(address)) return setError('enter your email address.');
    setBusy(true);
    const r = await account.start(address);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    markWelcomeSeen('sign-in');
    setClosed(true);
    if (r.signedIn) {
      if (joinEmails) void submitSignup({ email: address, consent: true, source: 'sign-in' });
      return;
    }
    setPendingSignIn({ email: address, joinEmails, codeSent: true });
    router.push('/sign-in');
  };

  return (
    <View style={s.wrap} role="dialog" aria-modal aria-label="sign in">
      <Pressable style={[s.backdrop, enter({ opacity: 0 }, Dur.base)]} onPress={guest} accessibilityLabel="view as guest" tabIndex={-1} />
      <View style={[s.card, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.slow)]}>
        <View style={s.logo}>
          <ShrooLogo height={30} color={Brand.red} />
        </View>
        <Text style={s.line} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          sign in to keep your wardrobes.{'\n'}just your email, no password.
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
        <Button label={busy ? 'one moment…' : 'sign in'} onPress={signIn} full disabled={busy} accessibilityLabel="sign in" />
        <WordLink role="button" bold onPress={guest} style={s.guest}>
          view as guest
        </WordLink>
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    // Above the cookie banner (50) and the question card (40), which both wait while this is up.
    wrap: { position: 'fixed' as 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 60, alignItems: 'center', justifyContent: 'center', padding: 18 },
    backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(30,27,24,0.45)', ...web({ cursor: 'default' }) },
    card: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: c.bg,
      paddingTop: 20,
      paddingBottom: 10,
      paddingHorizontal: 20,
      gap: 20,
    },
    logo: { alignItems: 'flex-start' },
    line: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    guest: { minHeight: 44, justifyContent: 'center' },
  });
