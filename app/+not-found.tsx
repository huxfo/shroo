import { Stack, useRouter } from 'expo-router';

import { ErrorScreen } from '@/components/ErrorScreen';

/** Any address that isn't a page: say so plainly and give the one way on — home. */
export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ title: 'not found' }} />
      <ErrorScreen
        variant="notFound"
        title="this page doesn’t exist"
        message="the link may be old, or the address has a typo in it. everything on shroo is one step from the home page."
        onHome={() => router.replace('/')}
        homeLabel="back to shroo"
      />
    </>
  );
}
