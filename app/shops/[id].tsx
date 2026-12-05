import { useLocalSearchParams } from 'expo-router';

import { ShopProfilePage } from '@/components/shops/ShopProfilePage';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** One HTML page per shop at build time, so each shop has a real address it can share and search engines can find. */
export async function generateStaticParams(): Promise<Record<string, string>[]> {
  return SHOPIFY_STORES.map((s) => ({ id: s.retailerId }));
}

export default function Shop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ShopProfilePage id={String(id ?? '')} />;
}
