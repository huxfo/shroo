import { Platform } from 'react-native';

/**
 * On the web, `accessibilityRole="header"` renders as an `<h1>` unless it's
 * given a level, so a page ends up with several main headings. Spread this
 * next to it for a sub-heading: `<Text accessibilityRole="header" {...headingLevel(2)}>`.
 * Keep plain `header` (an `<h1>`) for the one main title of a page.
 */
export function headingLevel(level: 2 | 3 | 4): object {
  return Platform.OS === 'web' ? { 'aria-level': level } : {};
}
