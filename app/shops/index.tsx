import { ShopsDirectory } from '@/components/shops/ShopsDirectory';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Every shop on Shroo, Manchester first. */
export default function Shops() {
  return <ShopsDirectory />;
}
