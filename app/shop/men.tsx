import { DepartmentShop } from '@/components/DepartmentShop';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** The men's shop — see `components/DepartmentShop.tsx`. */
export default function MenShop() {
  return <DepartmentShop department="men" />;
}
