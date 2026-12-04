import { createContext, ReactNode, useContext, useMemo, useState } from 'react';

/**
 * PERSISTENCE AUDIT: none, by design — session-only, same as `SearchContext`.
 * See that file's note if this ever needs to survive a relaunch.
 *
 * `'both'` is the only department every retailer in the catalogue can
 * honestly back — it's today's unfiltered feed. `'women'` is real where a
 * shop tags its own products that way (`Product.gender`, see
 * `constants/catalog/README.md`); most of the catalogue doesn't tag gender at
 * all, so switching to `'women'` or `'men'` narrows to only the items a shop
 * has actually said are theirs, not a guess from the brand or the title.
 *
 * `'new'` isn't a gender filter at all — it swaps the feed itself to the
 * newest additions across every retailer (`newArrivalProducts`,
 * `constants/catalog/index.ts`) and, like `'both'`, shows every department;
 * see `app/(tabs)/index.tsx` for how it's kept out of the gender-filter path.
 */

export type Department = 'women' | 'men' | 'both' | 'new';

type DepartmentState = {
  department: Department;
  setDepartment: (d: Department) => void;
};

const DepartmentContext = createContext<DepartmentState | null>(null);

export function DepartmentProvider({ children }: { children: ReactNode }) {
  const [department, setDepartment] = useState<Department>('both');
  const value = useMemo<DepartmentState>(() => ({ department, setDepartment }), [department]);
  return <DepartmentContext.Provider value={value}>{children}</DepartmentContext.Provider>;
}

export function useDepartment(): DepartmentState {
  const ctx = useContext(DepartmentContext);
  if (!ctx) throw new Error('useDepartment must be used within DepartmentProvider');
  return ctx;
}
