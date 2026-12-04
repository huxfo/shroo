import { useSignIn } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { AuthPage, AuthUnavailable, ErrorNote, PasswordField, TextLink } from '@/components/auth/AuthParts';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { reportError } from '@/constants/errorReporting';
import { isSignInDisabled } from '@/constants/webGate';
import { useAccount } from '@/contexts/AuthContext';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Forgot-password, via Clerk's `resetPasswordEmailCode` custom flow
 * (https://clerk.com/docs/guides/development/custom-flows/authentication/forgot-password):
 *
 *   1. `signIn.create({ identifier })` — establish who we're resetting for.
 *   2. `signIn.resetPasswordEmailCode.sendCode()` — emails a code to that
 *      account's primary address.
 *   3. `signIn.resetPasswordEmailCode.verifyCode({ code })` — moves status to
 *      `needs_new_password`.
 *   4. `signIn.resetPasswordEmailCode.submitPassword({ password })` — sets the
 *      new password and completes the sign-in.
 *   5. `signIn.finalize()`.
 *
 * Same `{ error }`-returning "Future" API `sign-in.tsx` / `sign-up.tsx` already
 * use — nothing here throws on an expected failure (wrong code, weak
 * password); only a genuine bug or network failure does.
 */
function clerkMessage(e: unknown): string {
  const err = e as { longMessage?: string; message?: string } | null | undefined;
  return err?.longMessage || err?.message || 'something went wrong — check your details and try again.';
}

type Step = 'request' | 'reset';

/** Accounts aren't connected on the website yet (or in a build with no sign-in service) — say so instead of failing. */
export default function ResetPasswordScreen() {
  const { configured } = useAccount();
  if (isSignInDisabled() || !configured) return <AuthUnavailable />;
  return <RealResetPasswordScreen />;
}

function RealResetPasswordScreen() {
  const router = useRouter();
  const { signIn } = useSignIn();
  // Captured once, un-narrowed by any later control flow — see its use below.
  type Status = typeof signIn.status;

  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestCode = async () => {
    if (busy) return;
    const identifier = email.trim();
    if (!identifier) {
      setError('enter the email address on your account.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: createError } = await signIn.create({ identifier });
      if (createError) {
        reportError(createError, { scope: 'auth', detail: { op: 'reset-password.create' } });
        setError(clerkMessage(createError));
        return;
      }
      const { error: sendError } = await signIn.resetPasswordEmailCode.sendCode();
      if (sendError) {
        reportError(sendError, { scope: 'auth', detail: { op: 'reset-password.sendCode' } });
        setError(clerkMessage(sendError));
        return;
      }
      setStep('reset');
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'reset-password-request' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async () => {
    if (busy) return;
    if (!code.trim()) {
      setError('enter the code we emailed you.');
      return;
    }
    if (password.length < 8) {
      setError('your new password needs to be at least 8 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: verifyError } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
      if (verifyError) {
        reportError(verifyError, { scope: 'auth', detail: { op: 'reset-password.verifyCode' } });
        setError(clerkMessage(verifyError));
        return;
      }
      if (signIn.status !== 'needs_new_password') {
        setError('that code didn’t go through — double check it and try again.');
        return;
      }
      const { error: submitError } = await signIn.resetPasswordEmailCode.submitPassword({ password });
      if (submitError) {
        reportError(submitError, { scope: 'auth', detail: { op: 'reset-password.submitPassword' } });
        setError(clerkMessage(submitError));
        return;
      }
      // Cast widens past a TS quirk: narrowing from the `!== 'needs_new_password'`
      // check above (line ~101) otherwise "sticks" to that one literal across the
      // intervening `await`, making a second, different comparison here look
      // like it can never be true even though the real status has moved on.
      if ((signIn.status as Status) !== 'complete') {
        setError('couldn’t finish resetting your password — try again.');
        return;
      }
      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) {
        reportError(finalizeError, { scope: 'auth', detail: { op: 'reset-password.finalize' } });
        setError(clerkMessage(finalizeError));
        return;
      }
      router.replace('/');
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'reset-password-submit' } });
      setError(clerkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'request') {
    return (
      <AuthPage title="reset password" intro="enter the email on your account and we’ll send you a code to reset your password.">
        <TextField
          label="email"
          labelId="lbl-email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="go"
          autoFocus
          onSubmitEditing={requestCode}
          accessibilityLabel="email"
        />
        <ErrorNote text={error} />
        <Button label={busy ? 'one moment…' : 'send reset code'} onPress={requestCode} disabled={busy} size="lg" full arrow={!busy} accessibilityLabel="send reset code" />
        <TextLink back label="back to sign in" onPress={() => router.replace('/sign-in')} accessibilityLabel="back to sign in" />
      </AuthPage>
    );
  }

  return (
    <AuthPage title="new password" intro={`we sent a code to ${email.trim()}. enter it below along with your new password.`}>
      <TextField
        label="verification code"
        labelId="lbl-code"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoFocus
        returnKeyType="next"
        accessibilityLabel="verification code"
      />
      <PasswordField
        label="new password"
        labelId="lbl-password"
        hint="at least 8 characters."
        value={password}
        onChangeText={setPassword}
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submitReset}
        accessibilityLabel="new password, at least 8 characters"
      />
      <ErrorNote text={error} />
      <Button label={busy ? 'one moment…' : 'set password & sign in'} onPress={submitReset} disabled={busy} size="lg" full accessibilityLabel="set new password and sign in" />
      <TextLink back label="back" onPress={() => setStep('request')} accessibilityLabel="back" />
    </AuthPage>
  );
}
