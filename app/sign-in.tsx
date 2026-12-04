import { useSignIn } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  needsSentCode,
  pickSecondFactor,
  SECOND_FACTOR_LABEL,
  unsupportedSecondFactorMessage,
  type SecondFactorStrategy,
} from '@/constants/auth';
import { AuthPage, AuthUnavailable, ErrorNote, PasswordField, TextLink } from '@/components/auth/AuthParts';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { reportError } from '@/constants/errorReporting';
import { isSignInDisabled } from '@/constants/webGate';
import { useAccount } from '@/contexts/AuthContext';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * A message Clerk itself already wrote to be shown to a user — never a raw/
 * internal error. `signIn.password()` et al resolve `{ error }` rather than
 * throwing (Clerk's newer "Future" custom-flow API — see
 * https://clerk.com/docs/guides/development/custom-flows/overview) — but a
 * network failure or a bug can still throw, so both paths go through this.
 */
function clerkMessage(e: unknown): string {
  const err = e as { longMessage?: string; message?: string } | null | undefined;
  return err?.longMessage || err?.message || 'something went wrong — check your details and try again.';
}

type Step = 'password' | 'second-factor';

/**
 * Independent of the page gate (`constants/webGate.ts`) — the website shows
 * the real app again, but accounts aren't connected for web visitors yet.
 * `isSignInDisabled()` is the one switch for this; native is unaffected.
 */
export default function SignInScreen() {
  const { configured } = useAccount();
  if (isSignInDisabled() || !configured) return <AuthUnavailable />;
  return <RealSignInScreen />;
}

function RealSignInScreen() {
  const router = useRouter();
  const { signIn } = useSignIn();

  const [step, setStep] = useState<Step>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaStrategy, setMfaStrategy] = useState<SecondFactorStrategy | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    const identifier = email.trim();
    if (!identifier || !password) {
      setError('enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: passwordError } = await signIn.password({ identifier, password });
      if (passwordError) {
        reportError(passwordError, { scope: 'auth', detail: { op: 'sign-in.password' } });
        setError(clerkMessage(passwordError));
        return;
      }

      if (signIn.status === 'needs_second_factor') {
        const strategy = pickSecondFactor(signIn.supportedSecondFactors);
        if (!strategy) {
          setError(unsupportedSecondFactorMessage(signIn.supportedSecondFactors));
          return;
        }
        if (needsSentCode(strategy)) {
          const { error: sendError } =
            strategy === 'email_code' ? await signIn.mfa.sendEmailCode() : await signIn.mfa.sendPhoneCode();
          if (sendError) {
            reportError(sendError, { scope: 'auth', detail: { op: 'sign-in.mfa.sendCode', strategy } });
            setError(clerkMessage(sendError));
            return;
          }
        }
        setMfaStrategy(strategy);
        setStep('second-factor');
        return;
      }

      if (signIn.status !== 'complete') {
        // Everything else (`needs_new_password`, `needs_client_trust`,
        // `needs_protect_check`, an unexpected `needs_identifier` /
        // `needs_first_factor`) is rare enough for a password-only app that
        // building a dedicated flow blind, with no live account to verify it
        // against, would be guessing. Name the actual status rather than a
        // generic "doesn't work" so support isn't chasing a vague report.
        setError(
          signIn.status === 'needs_new_password'
            ? 'this account needs a new password set first — use "forgot your password?" below.'
            : `this account can’t finish signing in here yet (status: ${signIn.status}) — try the web dashboard.`,
        );
        return;
      }
      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) {
        reportError(finalizeError, { scope: 'auth', detail: { op: 'sign-in.finalize' } });
        setError(clerkMessage(finalizeError));
        return;
      }
      router.replace('/');
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'sign-in' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submitSecondFactor = async () => {
    if (busy || !mfaStrategy) return;
    if (!mfaCode.trim()) {
      setError('enter the code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const code = mfaCode.trim();
      const { error: verifyError } =
        mfaStrategy === 'totp' ? await signIn.mfa.verifyTOTP({ code })
        : mfaStrategy === 'backup_code' ? await signIn.mfa.verifyBackupCode({ code })
        : mfaStrategy === 'email_code' ? await signIn.mfa.verifyEmailCode({ code })
        : await signIn.mfa.verifyPhoneCode({ code });
      if (verifyError) {
        reportError(verifyError, { scope: 'auth', detail: { op: 'sign-in.mfa.verify', strategy: mfaStrategy } });
        setError(clerkMessage(verifyError));
        return;
      }
      if (signIn.status !== 'complete') {
        setError('that code didn’t complete sign-in — double check it and try again.');
        return;
      }
      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) {
        reportError(finalizeError, { scope: 'auth', detail: { op: 'sign-in.finalize' } });
        setError(clerkMessage(finalizeError));
        return;
      }
      router.replace('/');
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'sign-in-second-factor' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'password') {
    return (
      <AuthPage
        title="sign in"
        intro="this just signs you in — it doesn’t sync or back up your data anywhere yet. your wardrobe, fit and profile stay on this device either way, and everything here works fully offline if you’d rather skip this.">
        <TextField
          label="email"
          labelId="lbl-email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          accessibilityLabel="email"
        />
        <View style={styles.password}>
          <PasswordField
            label="password"
            labelId="lbl-password"
            value={password}
            onChangeText={setPassword}
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            accessibilityLabel="password"
          />
          <View style={styles.forgot}>
            <TextLink label="forgot your password?" onPress={() => router.push('/reset-password')} accessibilityLabel="forgot your password?" />
          </View>
        </View>
        <ErrorNote text={error} />
        <Button label={busy ? 'one moment…' : 'sign in'} onPress={submit} disabled={busy} size="lg" full arrow={!busy} accessibilityLabel="sign in" />
        <TextLink lead="new here?" label="create an account" onPress={() => router.replace('/sign-up')} accessibilityLabel="new here? create an account" />
      </AuthPage>
    );
  }

  return (
    <AuthPage title="one more step" intro={`this account has an extra verification step turned on. enter ${mfaStrategy ? SECOND_FACTOR_LABEL[mfaStrategy] : 'the code'} below.`}>
      <TextField
        label="verification code"
        labelId="lbl-mfa"
        value={mfaCode}
        onChangeText={setMfaCode}
        keyboardType={mfaStrategy === 'backup_code' ? 'default' : 'number-pad'}
        autoCapitalize="none"
        autoFocus
        returnKeyType="go"
        onSubmitEditing={submitSecondFactor}
        accessibilityLabel="verification code"
      />
      <ErrorNote text={error} />
      <Button label={busy ? 'one moment…' : 'verify & sign in'} onPress={submitSecondFactor} disabled={busy} size="lg" full accessibilityLabel="verify and sign in" />
      <TextLink
        back
        label="back"
        onPress={() => {
          setStep('password');
          setMfaCode('');
          setError(null);
        }}
        accessibilityLabel="back"
      />
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  password: { gap: 6 },
  forgot: { alignSelf: 'flex-end' },
});
