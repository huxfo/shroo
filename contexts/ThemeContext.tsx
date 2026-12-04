import { createContext, ReactNode, useContext, useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { light, type Palette } from '@/constants/theme';

/**
 * PERSISTENCE AUDIT: none, by design. Shroo is light-only — there is nothing to
 * save. If a theme toggle returns, persist the chosen mode through
 * `@/constants/storage` (a `StoreConfig<'light' | 'dark' | 'system'>` under key
 * `shroo.theme`) rather than a raw AsyncStorage call.
 */

type ThemeValue = { c: Palette };

const ThemeContext = createContext<ThemeValue>({ c: light });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const value = useMemo(() => ({ c: light }), []);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

/** Build a themed StyleSheet: `const s = useThemedStyles(makeStyles)`. */
export function useThemedStyles<T>(factory: (c: Palette) => T): T {
  const { c } = useTheme();
  return useMemo(() => factory(c), [c, factory]);
}
