import { Redirect } from 'expo-router';

/** Making a profile and signing in are one page now (an emailed code does both). */
export default function SignUpScreen() {
  return <Redirect href="/sign-in" />;
}
