import { DepartmentShop } from '@/components/DepartmentShop';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** Every listing, women's and men's together — "shop everything" on the home page. See `components/DepartmentShop.tsx`. */
export default function ShopEverything() {
  return <DepartmentShop department="all" />;
}
