import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { Dur, transition } from '@/constants/motion';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A tick box with its words beside it, for agreeing to something. Always
 * starts unticked: under UK GDPR consent has to be a clear yes the person
 * gives, never one already given for them.
 */
export function ConsentBox({ label, checked, onChange, error }: { label: string; checked: boolean; onChange: (next: boolean) => void; error?: string }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View>
      <Pressable onPress={() => onChange(!checked)} accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label} style={s.row}>
        <View style={[s.box, transition('background-color, border-color', Dur.fast), checked && s.boxOn, !!error && !checked && s.boxBad]}>
          {checked && <CheckIcon size={14} color={Brand.offWhite} weight={2.8} />}
        </View>
        <Text style={s.label}>{label}</Text>
      </Pressable>
      {!!error && (
        <Text style={s.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: c.lineStrong, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    boxOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    boxBad: { borderColor: Brand.red },
    label: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.text },
    error: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: Brand.red, marginTop: 6, marginLeft: 34 },
  });
