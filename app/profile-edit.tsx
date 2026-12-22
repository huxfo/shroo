import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { Button } from '@/components/ui/Button';
import { SheetPage, useClose } from '@/components/ui/SheetPage';
import { TextField } from '@/components/ui/TextField';
import { Fonts, TextSize, type Palette } from '@/constants/theme';
import { useProfile } from '@/contexts/ProfileContext';
import { useThemedStyles } from '@/contexts/ThemeContext';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function ProfileEditScreen() {
  const close = useClose();
  const s = useThemedStyles(makeStyles);
  const { profile, updateProfile } = useProfile();

  const [h, setH] = useState(profile.handle);
  const [n, setN] = useState(profile.name);
  const [b, setB] = useState(profile.bio);

  const save = () => {
    updateProfile({
      handle: h.replace(/^@/, '').trim() || 'you',
      name: n.trim() || 'you',
      bio: b.trim() || 'add a line about your style…',
    });
    close();
  };

  return (
    <SheetPage
      kicker="your profile"
      title="edit profile"
      width={760}
      intro="shown on your picks preview. public profiles aren’t live yet, so this stays on your device, it isn’t published anywhere.">
      <View style={s.card}>
        <TextField
          label="handle"
          labelId="lbl-h"
          lead={
            <Text style={s.at} importantForAccessibility="no">
              @
            </Text>
          }
          value={h}
          onChangeText={setH}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          accessibilityLabel="handle"
        />
        <TextField label="name" labelId="lbl-n" value={n} onChangeText={setN} returnKeyType="next" accessibilityLabel="name" />
        <TextField label="bio" labelId="lbl-b" tall value={b} onChangeText={setB} maxLength={140} accessibilityLabel="bio" hint={`${b.length} of 140`} />
        <Button label="save" onPress={save} size="lg" icon={(color) => <CheckIcon size={18} color={color} weight={2.4} />} />
      </View>
    </SheetPage>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { gap: 24, marginTop: 32, backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    at: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textFaint },
  });
