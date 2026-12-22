import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { InfoIcon } from '@/components/icons/ShrooIcons';
import { type AuditedField, type DataStatus, distinctStatuses } from '@/constants/dataQuality';
import { Fonts, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The screen-level counterpart to <DataStatusPill>: one small block that spells
 * out every data-quality status present on the screen, in a fixed order, using
 * the same copy as the pills. Drop it once near the bottom of a screen that
 * shows flagged values.
 *
 *   <DataStatusNote fields={['price', 'availability']} status={productStatus(p)} />
 */
export function DataStatusNote({
  fields,
  status,
  style,
}: {
  fields: readonly AuditedField[];
  /** The product's status, for the retailer-sourced fields in `fields`. */
  status?: DataStatus;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const metas = distinctStatuses([...fields], status);
  if (!metas.length) return null;

  return (
    <View style={[s.wrap, style]} accessible accessibilityRole="text">
      <View style={s.icon}>
        <InfoIcon size={14} color={c.textFaint} />
      </View>
      <View style={s.lines}>
        {metas.map((m) => (
          <Text key={m.status} style={s.line}>
            <Text style={s.tag}>{m.pill}</Text>
            {'  '}
            {m.blurb}
          </Text>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    wrap: { flexDirection: 'row', gap: 7, marginTop: 16 },
    icon: { marginTop: 1 },
    lines: { flex: 1, gap: 5 },
    line: { fontFamily: Fonts.sans, fontSize: TextSize.small, color: c.textFaint, lineHeight: 20 },
    tag: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      color: c.textDim,
    },
  });
