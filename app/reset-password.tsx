import { Redirect } from 'expo-router';

/** There are no passwords to reset: signing in is by emailed code. Old links land on sign-in. */
export default function ResetPasswordScreen() {
  return <Redirect href="/sign-in" />;
}
