import { useSignUp } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { AuthPage, AuthUnavailable, ErrorNote, PasswordField, TextLink } from '@/components/auth/AuthParts';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { reportError } from '@/constants/errorReporting';
import { isSignInDisabled } from '@/constants/webGate';
import { useAccount } from '@/contexts/AuthContext';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** A message Clerk itself already wrote to be shown to a user — never a raw/internal error. */
function clerkMessage(e: unknown): string {
  const err = e as { longMessage?: string; message?: string } | null | undefined;
  return err?.longMessage || err?.message || 'something went wrong — check your details and try again.';
}

/** Accounts aren't connected on the website yet (or in a build with no sign-in service) — say so instead of failing. */
export default function SignUpScreen() {
  const { configured } = useAccount();
  if (isSignInDisabled() || !configured) return <AuthUnavailable />;
  return <RealSignUpScreen />;
}

function RealSignUpScreen() {
  const router = useRouter();
  const { signUp } = useSignUp();

  const [step, setStep] = useState<'details' | 'verify'>('details');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitDetails = async () => {
    if (busy) return;
    const emailAddress = email.trim();
    if (!emailAddress || password.length < 8) {
      setError('enter your email and a password of at least 8 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: passwordError } = await signUp.password({ emailAddress, password });
      if (passwordError) {
        reportError(passwordError, { scope: 'auth', detail: { op: 'sign-up.password' } });
        setError(clerkMessage(passwordError));
        return;
      }
      const { error: sendError } = await signUp.verifications.sendEmailCode();
      if (sendError) {
        reportError(sendError, { scope: 'auth', detail: { op: 'sign-up.sendEmailCode' } });
        setError(clerkMessage(sendError));
        return;
      }
      setStep('verify');
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'sign-up-create' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async () => {
    if (busy) return;
    if (!code.trim()) {
      setError('enter the code we emailed you.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
      if (verifyError) {
        reportError(verifyError, { scope: 'auth', detail: { op: 'sign-up.verifyEmailCode' } });
        setError(clerkMessage(verifyError));
        return;
      }
      if (signUp.status !== 'complete') {
        setError('that code didn’t complete sign-up — double check it and try again.');
        return;
      }
      const { error: finalizeError } = await signUp.finalize();
      if (finalizeError) {
        reportError(finalizeError, { scope: 'auth', detail: { op: 'sign-up.finalize' } });
        setError(clerkMessage(finalizeError));
        return;
      }
      router.replace('/');
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'sign-up-verify' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'details') {
    return (
      <AuthPage
        title="create account"
        intro="an account just gives you a sign-in — it doesn’t sync or back up your wardrobe, fit or profile anywhere yet, so switching devices won’t bring them with you. shroo still works fully offline without one.">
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
        <PasswordField
          label="password"
          labelId="lbl-password"
          hint="at least 8 characters."
          value={password}
          onChangeText={setPassword}
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submitDetails}
          accessibilityLabel="password, at least 8 characters"
        />
        <ErrorNote text={error} />
        <Button label={busy ? 'one moment…' : 'continue'} onPress={submitDetails} disabled={busy} size="lg" full arrow={!busy} accessibilityLabel="continue" />
        <TextLink lead="already have an account?" label="sign in" onPress={() => router.replace('/sign-in')} accessibilityLabel="already have an account? sign in" />
      </AuthPage>
    );
  }

  return (
    <AuthPage title="check your email" intro={`we sent a code to ${email.trim()}. enter it below to finish creating your account.`}>
      <TextField
        label="verification code"
        labelId="lbl-code"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoFocus
        returnKeyType="go"
        onSubmitEditing={submitCode}
        accessibilityLabel="verification code"
      />
      <ErrorNote text={error} />
      <Button label={busy ? 'one moment…' : 'verify & finish'} onPress={submitCode} disabled={busy} size="lg" full accessibilityLabel="verify and finish" />
      <TextLink back label="back" onPress={() => setStep('details')} accessibilityLabel="back" />
    </AuthPage>
  );
}
