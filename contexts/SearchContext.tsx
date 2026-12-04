import { createContext, ReactNode, useContext, useMemo, useState } from 'react';

/**
 * PERSISTENCE AUDIT: none, by design. The current search is session-only — it
 * should not survive an app relaunch. If that changes, route it through
 * `@/constants/storage` (key `shroo.search`) with a validator, not a raw
 * AsyncStorage call.
 */

type SearchState = {
  query: string;
  descriptors: string[];
  /** True once the user has actually run a search (vs. the default For You feed). */
  submitted: boolean;
  setSearch: (query: string, descriptors: string[]) => void;
  clear: () => void;
};

const SearchContext = createContext<SearchState | null>(null);

export function SearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('');
  const [descriptors, setDescriptors] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const value = useMemo<SearchState>(
    () => ({
      query,
      descriptors,
      submitted,
      setSearch: (q, d) => {
        setQuery(q);
        setDescriptors(d);
        setSubmitted(q.trim().length > 0);
      },
      clear: () => {
        setQuery('');
        setDescriptors([]);
        setSubmitted(false);
      },
    }),
    [query, descriptors, submitted],
  );

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearch(): SearchState {
  const ctx = useContext(SearchContext);
  if (!ctx) throw new Error('useSearch must be used within SearchProvider');
  return ctx;
}
