import { Stack, useRouter } from 'expo-router';

import { ErrorScreen } from '@/components/ErrorScreen';
import { usePageTitle } from '@/constants/pageTitle';

/** Any address that isn't a page: say so plainly and give the one way on — home. */
export default function NotFoundScreen() {
  const router = useRouter();
  usePageTitle('page not found');
  return (
    <>
      <Stack.Screen options={{ title: 'not found' }} />
      <ErrorScreen
        variant="notFound"
        title="this page doesn’t exist"
        message="the link may be old or mistyped."
        onHome={() => router.replace('/')}
        homeLabel="back to shroo"
      />
    </>
  );
}
