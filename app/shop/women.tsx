import { DepartmentShop } from '@/components/DepartmentShop';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** The women's shop — see `components/DepartmentShop.tsx`. */
export default function WomenShop() {
  return <DepartmentShop department="women" />;
}
