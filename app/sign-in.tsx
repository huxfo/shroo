import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AuthPage, AuthUnavailable, ErrorNote, TextLink } from '@/components/auth/AuthParts';
import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { submitSignup } from '@/constants/signup';
import { Fonts, TextSize, type Palette } from '@/constants/theme';
import { isSignInDisabled } from '@/constants/webGate';
import { peekPendingSignIn, takePendingSignIn } from '@/constants/welcomePrompt';
import { useAccount } from '@/contexts/AuthContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { SUBSCRIBER_CONSENT } from '@/functions/_lib/forms';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * One page for signing in and making a profile: type your email. A new email
 * is signed straight in (`functions/api/auth/start.ts`); one that already has
 * a profile gets a 6-digit code to type in, sent by Shroo in its own design. See
 * `constants/sync/README.md` for what a profile keeps.
 */
export default function SignInScreen() {
  const { configured } = useAccount();
  if (isSignInDisabled() || !configured) return <AuthUnavailable />;
  return <EmailCodeSignIn />;
}

function EmailCodeSignIn() {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const account = useAccount();

  // Arrived from the sign-in prompt (`components/WelcomePrompt.tsx`) with an
  // email that already has a profile: the code is on its way, so open at that step.
  const [arrived] = useState(peekPendingSignIn);
  const [step, setStep] = useState<'email' | 'code'>(arrived?.codeSent ? 'code' : 'email');
  const [email, setEmail] = useState(arrived?.email ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The unticked "email me" box. Signing in alone never adds anyone to the
  // email list: only this, once they're signed in.
  const [joinEmails, setJoinEmails] = useState(arrived?.joinEmails ?? false);
  const verifiedHere = useRef(false);

  // Already signed in (or just finished): off to the wardrobes. Someone who
  // ticked the box joins the list now.
  useEffect(() => {
    if (account.status !== 'authenticated') return;
    if (verifiedHere.current && joinEmails) void submitSignup({ email: email.trim(), consent: true, source: 'sign-in' });
    router.replace('/wardrobe');
  }, [account.status, router]); // eslint-disable-line react-hooks/exhaustive-deps

  // Step one: a new email is signed straight in; one with a profile gets a code.
  const begin = async () => {
    if (busy) return;
    const emailAddress = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(emailAddress)) {
      setError('enter your email address.');
      return;
    }
    setBusy(true);
    setError(null);
    verifiedHere.current = true;
    const r = await account.start(emailAddress);
    setBusy(false);
    if (!r.ok) {
      verifiedHere.current = false;
      setError(r.error);
    } else if (!r.signedIn) {
      verifiedHere.current = false;
      setStep('code');
    }
  };

  const sendCode = async (typed: string = email) => {
    if (busy) return;
    const emailAddress = typed.trim();
    if (!/^\S+@\S+\.\S+$/.test(emailAddress)) {
      setError('enter your email address.');
      return;
    }
    setBusy(true);
    setError(null);
    const r = await account.sendCode(emailAddress);
    setBusy(false);
    if (r.ok) setStep('code');
    else setError(r.error);
  };

  useEffect(() => {
    takePendingSignIn(); // used once: a later visit starts fresh
  }, []);

  const verify = async () => {
    if (busy) return;
    const entered = code.replace(/\s/g, '');
    if (!entered) {
      setError('enter the code we emailed you.');
      return;
    }
    setBusy(true);
    setError(null);
    verifiedHere.current = true;
    const r = await account.verifyCode(email.trim(), entered);
    if (!r.ok) {
      verifiedHere.current = false;
      setError(r.error);
    }
    setBusy(false);
  };

  if (step === 'email') {
    return (
      <AuthPage title="sign in" intro="keep your wardrobes on any device. just your email, no password.">
        <TextField
          label="email"
          labelId="lbl-email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="go"
          onSubmitEditing={begin}
          accessibilityLabel="email"
        />
        <ConsentBox label={SUBSCRIBER_CONSENT} checked={joinEmails} onChange={setJoinEmails} />
        <ErrorNote text={error} />
        <Button label={busy ? 'one moment…' : 'continue'} onPress={begin} size="lg" full disabled={busy} accessibilityLabel="continue" />
        <Text style={s.small}>
          by carrying on you agree to the{' '}
          <Text style={s.smallLink} onPress={() => router.push('/terms')} accessibilityRole="link">
            terms
          </Text>{' '}
          and{' '}
          <Text style={s.smallLink} onPress={() => router.push('/privacy')} accessibilityRole="link">
            privacy notice
          </Text>
          .
        </Text>
      </AuthPage>
    );
  }

  return (
    <AuthPage title="check your email" intro={`${email.trim()} already has a profile, so we sent it a 6-digit code to check it’s you. it can take a minute, and might be in spam.`}>
      <TextField
        label="code"
        labelId="lbl-code"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus
        returnKeyType="go"
        onSubmitEditing={verify}
        accessibilityLabel="6-digit code"
      />
      <ErrorNote text={error} />
      <Button label={busy ? 'one moment…' : 'sign in'} onPress={verify} size="lg" full disabled={busy} />
      <TextLink
        label="send a new code"
        onPress={() => {
          setCode('');
          void sendCode();
        }}
        accessibilityLabel="send a new code"
      />
      <TextLink
        label="use a different email"
        onPress={() => {
          setStep('email');
          setCode('');
          setError(null);
        }}
        accessibilityLabel="use a different email"
      />
    </AuthPage>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    small: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    smallLink: { fontFamily: Fonts.sansBold, color: c.text, textDecorationLine: 'underline' },
  });
