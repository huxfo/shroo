import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  type AuditedField,
  type DataStatus,
  DATA_STATUS,
  type DataStatusMeta,
  statusOf,
} from '@/constants/dataQuality';
import { Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The one consistent way to mark a value's data-quality status.
 *
 *   <DataStatusPill field="price" status={productStatus(p)} />  → live / last checked / not confirmed
 *   <DataStatusPill field="sizeGuidance" />                     → always "estimate"
 *   <DataStatusPill status="unavailable" />
 *
 * For a retailer-sourced `field`, pass the **product's** status (from
 * `productStatus`) — freshness is per product now, not a property of the app, so
 * there is no global value to fall back on. Omitting it reads as "not
 * confirmed", which is the safe default.
 *
 * Visual language is the app's existing tiny-uppercase tag — nothing new.
 */
type Props = {
  field?: AuditedField;
  /** The product's status for a retailer-sourced field, or a status to show directly. */
  status?: DataStatus;
  /** drop the auto right-align (some rows place it inline) */
  inline?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function DataStatusPill({ field, status, inline, style }: Props) {
  const s = useThemedStyles(makeStyles);
  const meta: DataStatusMeta = field ? statusOf(field, status) : DATA_STATUS[status ?? 'estimated'];

  return (
    <View
      style={[s.pill, s[meta.tone], inline ? null : s.push, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${meta.label}. ${meta.blurb}`}>
      <Text
        style={[s.text, meta.tone === 'quiet' ? s.textQuiet : s.textLoud]}
        maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
        {meta.pill}
      </Text>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    pill: {
      borderRadius: 4,
      paddingHorizontal: 5,
      paddingVertical: 2,
      overflow: 'hidden',
    },
    push: { marginLeft: 'auto' },
    quiet: { borderWidth: 1, borderColor: c.lineStrong, backgroundColor: 'transparent' },
    estimate: { backgroundColor: c.accentSoft },
    warn: { backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.primary },
    text: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.7, textTransform: 'uppercase' },
    textQuiet: { color: c.textFaint },
    textLoud: { color: c.primary },
  });
