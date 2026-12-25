import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { hasAddress, isEmptyBuyer, validEmail, validPostcode, type BuyerDetails } from '@/constants/buyerDetails';
import { Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * "Your details" on Shroo's checkout page: where the pieces go, typed once
 * here and filled in on every shop's checkout, so the shop's window is just
 * for paying. Folds down to one line once an address is in.
 */
export function DeliveryDetails({
  value,
  onChange,
  remember,
  onRemember,
}: {
  value: BuyerDetails;
  onChange: (next: BuyerDetails) => void;
  remember: boolean;
  onRemember: (next: boolean) => void;
}) {
  const s = useThemedStyles(makeStyles);
  const ready = hasAddress(value);
  const [open, setOpen] = useState(!ready);
  const set = (k: keyof BuyerDetails) => (t: string) => onChange({ ...value, [k]: t });
  const emailBad = !!value.email && !validEmail(value.email);
  const postBad = value.postcode.trim().length >= 5 && !validPostcode(value.postcode);

  if (!open) {
    return (
      <View style={s.closed}>
        <View style={{ flex: 1 }}>
          <Text style={s.kicker}>delivering to</Text>
          <Text style={s.line} numberOfLines={2}>
            {`${value.firstName} ${value.lastName}, ${value.address1}, ${value.city} ${value.postcode.toUpperCase()}`}
          </Text>
          {!!value.email && <Text style={s.sub}>{value.email}</Text>}
        </View>
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="change delivery details" hitSlop={8}>
          <Text style={s.change}>change</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={s.form} role="form" aria-label="your delivery details">
      <Text style={s.kicker}>your details</Text>
      <Text style={s.sub}>type them once and every shop’s checkout is filled in for you. they go straight to the shops, never to shroo.</Text>
      <TextField
        label="email"
        value={value.email}
        onChangeText={set('email')}
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        error={emailBad ? 'that email doesn’t look right' : undefined}
      />
      <View style={s.pair}>
        <TextField style={s.half} label="first name" value={value.firstName} onChangeText={set('firstName')} autoComplete="given-name" />
        <TextField style={s.half} label="last name" value={value.lastName} onChangeText={set('lastName')} autoComplete="family-name" />
      </View>
      <TextField label="address" value={value.address1} onChangeText={set('address1')} autoComplete="address-line1" />
      <TextField label="flat, building (optional)" value={value.address2} onChangeText={set('address2')} autoComplete="address-line2" />
      <View style={s.pair}>
        <TextField style={s.half} label="town or city" value={value.city} onChangeText={set('city')} autoComplete="postal-address-locality" />
        <TextField
          style={s.half}
          label="postcode"
          value={value.postcode}
          onChangeText={set('postcode')}
          autoComplete="postal-code"
          autoCapitalize="characters"
          error={postBad ? 'check the postcode' : undefined}
        />
      </View>
      <TextField label="phone (optional)" value={value.phone} onChangeText={set('phone')} autoComplete="tel" inputMode="tel" hint="some shops text you about delivery" />
      <ConsentBox label="remember on this device" checked={remember} onChange={onRemember} />
      {ready && <Button label="done" onPress={() => setOpen(false)} variant="outline" full />}
      {!ready && !isEmptyBuyer(value) && <Text style={s.sub}>add your name, address, town and postcode to have it filled in.</Text>}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    form: { gap: 16, paddingVertical: 4 },
    closed: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 4 },
    kicker: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    line: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.text, marginTop: 2 },
    sub: { fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 18, color: c.textDim, marginTop: 2 },
    change: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.text, textDecorationLine: 'underline' },
    pair: { flexDirection: 'row', gap: 16 },
    half: { flex: 1, minWidth: 0 },
  });
