import { useEffect } from 'react';
import { router } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';

import { ErrorScreen } from '@/components/ErrorScreen';
import { reportError } from '@/constants/errorReporting';

/**
 * The branded replacement for expo-router's default error boundary. Re-exported
 * as `ErrorBoundary` from `app/_layout.tsx` (app-wide fallback) and from the
 * heavier routes (so a failure there recovers in place instead of blanking the
 * whole app).
 *
 * expo-router's built-in boundary prints `Error: <message>` to the user in
 * production — this one never does. It shows friendly copy, a retry that
 * re-renders the route, and a way home; the raw error only appears in a
 * development-only panel.
 */
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error, { scope: 'route' });
  }, [error]);

  const goHome = () => {
    try {
      // retry() first so this route isn't left in its error state behind us.
      void retry();
      router.replace('/');
    } catch (e) {
      reportError(e, { scope: 'route', detail: { action: 'goHome' } });
    }
  };

  return (
    <ErrorScreen variant="error" error={error} onRetry={retry} retryLabel="try again" onHome={goHome} />
  );
}
