import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AuthPage, AuthUnavailable, ErrorNote, TextLink } from '@/components/auth/AuthParts';
import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { submitSignup } from '@/constants/signup';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { isSignInDisabled } from '@/constants/webGate';
import { peekPendingSignIn, takePendingSignIn } from '@/constants/welcomePrompt';
import { useAccount } from '@/contexts/AuthContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { SUBSCRIBER_CONSENT } from '@/functions/_lib/forms';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * One page for signing in and making a profile: type your email, get a
 * 6-digit code, type it in. No passwords. If the email has no profile yet,
 * the same code creates one. Shroo sends the code itself
 * (`functions/api/auth/code.ts`), in its own design. See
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

  const [step, setStep] = useState<'email' | 'code'>('email');
  // Arrived from the sign-in prompt (`components/WelcomePrompt.tsx`) with an
  // email already typed: start with it, and send the code straight away (below).
  const [arrived] = useState(peekPendingSignIn);
  const [email, setEmail] = useState(arrived?.email ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The unticked "email me" box. Signing in alone never adds anyone to the
  // email list: only this, and only once the code has worked.
  const [joinEmails, setJoinEmails] = useState(arrived?.joinEmails ?? false);
  const verifiedHere = useRef(false);

  // Already signed in (or just finished): off to the wardrobes. Someone who
  // ticked the box joins the list now, with the address they just proved.
  useEffect(() => {
    if (account.status !== 'authenticated') return;
    if (verifiedHere.current && joinEmails) void submitSignup({ email: email.trim(), consent: true, source: 'sign-in' });
    router.replace('/wardrobe');
  }, [account.status, router]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const pending = takePendingSignIn();
    // After this render, not during it.
    if (pending) void Promise.resolve().then(() => sendCode(pending.email));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      <AuthPage title="sign in" intro="keep your wardrobes on any device. no password, just a sign-in code by email.">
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
          onSubmitEditing={() => sendCode()}
          accessibilityLabel="email"
        />
        <ConsentBox label={SUBSCRIBER_CONSENT} checked={joinEmails} onChange={setJoinEmails} />
        <ErrorNote text={error} />
        <Button label={busy ? 'one moment…' : 'send sign-in code'} onPress={() => sendCode()} disabled={busy} arrow={!busy} accessibilityLabel="send sign-in code" />
        <Text style={s.small}>
          new here? the same code makes your profile. by carrying on you agree to the{' '}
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
    <AuthPage title="check your email" intro={`we sent a 6-digit code to ${email.trim()}. it can take a minute, and might be in spam.`}>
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
      <Button label={busy ? 'one moment…' : 'sign in'} onPress={verify} disabled={busy} arrow={!busy} />
      <TextLink
        label="send a new code"
        onPress={() => {
          setCode('');
          void sendCode();
        }}
        accessibilityLabel="send a new code"
      />
      <TextLink
        back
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
    small: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.textDim, textAlign: 'center' },
    smallLink: { fontFamily: Fonts.sansBold, color: Brand.red, textDecorationLine: 'underline' },
  });
