import { ModelSignupPage } from '@/components/web/ModelSignupPage';

/** A real route file for the same reason `app/privacy.tsx` is one — see its comment. */
export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function Models() {
  return <ModelSignupPage />;
}
