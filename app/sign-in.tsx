import { useSignIn, useSignUp } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AuthPage, AuthUnavailable, ErrorNote, TextLink } from '@/components/auth/AuthParts';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { clerkErrorCode, clerkMessage, isNewEmail } from '@/constants/auth';
import { reportError } from '@/constants/errorReporting';
import { Brand, Fonts, type Palette } from '@/constants/theme';
import { isSignInDisabled } from '@/constants/webGate';
import { useAccount } from '@/contexts/AuthContext';
import { useThemedStyles } from '@/contexts/ThemeContext';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * One page for signing in and making a profile: type your email, get a
 * 6-digit code, type it in. No passwords. If the email has no profile yet,
 * the same code creates one (Clerk sends it either way). See
 * `constants/sync/README.md` for what a profile keeps.
 */
export default function SignInScreen() {
  const { configured } = useAccount();
  if (isSignInDisabled() || !configured) return <AuthUnavailable />;
  return <EmailCodeSignIn />;
}

type Mode = 'sign-in' | 'sign-up';

function EmailCodeSignIn() {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const account = useAccount();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();

  const [step, setStep] = useState<'email' | 'code'>('email');
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already signed in (or just finished): off to the wardrobes.
  useEffect(() => {
    if (account.status === 'authenticated') router.replace('/wardrobe');
  }, [account.status, router]);

  const sendCode = async () => {
    if (busy) return;
    const emailAddress = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(emailAddress)) {
      setError('enter your email address.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: signInError } = await signIn.emailCode.sendCode({ emailAddress });
      if (!signInError) {
        setMode('sign-in');
        setStep('code');
        return;
      }
      if (!isNewEmail(signInError)) {
        reportError(signInError, { scope: 'auth', detail: { op: 'sign-in.emailCode.sendCode', code: clerkErrorCode(signInError) } });
        setError(clerkMessage(signInError));
        return;
      }
      // No profile for this email yet: make one, with the same kind of code.
      const { error: createError } = await signUp.create({ emailAddress });
      if (createError) {
        reportError(createError, { scope: 'auth', detail: { op: 'sign-up.create', code: clerkErrorCode(createError) } });
        setError(clerkMessage(createError));
        return;
      }
      const { error: sendError } = await signUp.verifications.sendEmailCode();
      if (sendError) {
        reportError(sendError, { scope: 'auth', detail: { op: 'sign-up.sendEmailCode', code: clerkErrorCode(sendError) } });
        setError(clerkMessage(sendError));
        return;
      }
      setMode('sign-up');
      setStep('code');
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'send-code' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (busy) return;
    const entered = code.replace(/\s/g, '');
    if (!entered) {
      setError('enter the code we emailed you.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'sign-in') {
        const { error: verifyError } = await signIn.emailCode.verifyCode({ code: entered });
        if (verifyError) {
          setError(clerkMessage(verifyError));
          return;
        }
        if (signIn.status !== 'complete') {
          reportError(new Error(`sign-in status ${signIn.status}`), { scope: 'auth', detail: { op: 'sign-in.verify' } });
          setError('that didn’t finish signing you in. email contact@shroo.uk and we’ll sort it.');
          return;
        }
        const { error: finalizeError } = await signIn.finalize();
        if (finalizeError) {
          reportError(finalizeError, { scope: 'auth', detail: { op: 'sign-in.finalize' } });
          setError(clerkMessage(finalizeError));
        }
        return;
      }
      const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code: entered });
      if (verifyError) {
        setError(clerkMessage(verifyError));
        return;
      }
      if (signUp.status !== 'complete') {
        // e.g. the Clerk dashboard still asks for a password or a name.
        reportError(new Error(`sign-up status ${signUp.status}`), { scope: 'auth', detail: { op: 'sign-up.verify', missing: signUp.missingFields.join(',') } });
        setError('that didn’t finish making your profile. email contact@shroo.uk and we’ll sort it.');
        return;
      }
      const { error: finalizeError } = await signUp.finalize();
      if (finalizeError) {
        reportError(finalizeError, { scope: 'auth', detail: { op: 'sign-up.finalize' } });
        setError(clerkMessage(finalizeError));
      }
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'verify-code' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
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
          onSubmitEditing={sendCode}
          accessibilityLabel="email"
        />
        <ErrorNote text={error} />
        <Button label={busy ? 'one moment…' : 'send sign-in code'} onPress={sendCode} disabled={busy} size="lg" full arrow={!busy} accessibilityLabel="send sign-in code" />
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
      <Button label={busy ? 'one moment…' : mode === 'sign-up' ? 'make my profile' : 'sign in'} onPress={verify} disabled={busy} size="lg" full arrow={!busy} />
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
    small: { fontFamily: Fonts.sansMedium, fontSize: 13, lineHeight: 19, color: c.textDim, textAlign: 'center' },
    smallLink: { fontFamily: Fonts.sansBold, color: Brand.red, textDecorationLine: 'underline' },
  });
