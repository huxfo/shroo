import { Platform, TextInput } from 'react-native';

/**
 * A box people never see and spam bots fill in. Moved off-screen rather than
 * hidden with display:none, which some bots know to skip; kept out of the
 * tab order and away from screen readers so nobody fills it by accident.
 * The server quietly drops anything that arrives with it filled.
 */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  if (Platform.OS !== 'web') return null;
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      aria-hidden
      tabIndex={-1}
      autoComplete="off"
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: -10000, width: 1, height: 1, opacity: 0 }}
    />
  );
}
