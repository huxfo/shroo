import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { TextField } from '@/components/ui/TextField';
import { WebPageShell } from '@/components/web/WebPageShell';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { Dur, enter } from '@/constants/motion';
import { Brand, Fonts, type Palette } from '@/constants/theme';
import { isValidEmail, signupConfigured, submitSignup } from '@/constants/signup';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A pitch line, a short honest explanation of what the app does, and an
 * email sign-up. Wired back in at "/" while the pre-launch gate is active
 * (`constants/webGate.ts`, `app/(tabs)/index.tsx`).
 *
 * The sign-up form only appears when a sign-up endpoint is actually
 * configured (`EXPO_PUBLIC_SIGNUP_ENDPOINT`, see `constants/signup.ts`).
 * Without one there's nothing to collect an address — Shroo has no backend
 * yet (see `BACKEND_BRIEF.md`) — so the page says sign-ups aren't open rather
 * than showing a box that can't keep its promise.
 *
 * Everything here is a plain claim checked against the real app rather than
 * written as marketing copy first: the retailer count is read from
 * `SHOPIFY_STORES.length` rather than hand-typed, because a hand-typed list
 * goes stale the moment a retailer is added or removed — it already had,
 * naming five retailers against twenty-seven real ones, before this page
 * was briefly dead code and nobody caught it. "read live from each shop"
 * because that's literally what `hooks/useLiveProducts` does. The headline
 * says "browse", not "shop" — "shop" as a verb reads as "buy", and there is
 * no unified buying across shops: `constants/links.ts` only ever opens the
 * retailer's own page, and the explain paragraph below says so explicitly,
 * not just by implication — a past read of this exact copy left the
 * impression that checkout was unified, which it never is.
 */
export function LandingPage() {
  const s = useThemedStyles(makeStyles);

  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (status === 'busy') return;
    if (!isValidEmail(email)) {
      setStatus('error');
      setError('enter a valid email address.');
      return;
    }
    setStatus('busy');
    setError(null);
    const result = await submitSignup(email);
    if (result.ok) {
      setStatus('done');
    } else {
      setStatus('error');
      setError(result.error);
    }
  };

  return (
    <WebPageShell showBack={false}>
      <View style={enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)}>
        <Kicker>shroo</Kicker>
        <Display size={54} color={Brand.red} style={s.pitch}>
          browse everywhere at once
        </Display>
        <Text style={s.explain}>
          one feed across {SHOPIFY_STORES.length} shops — mainstream and alternative fashion, prices and stock read live from each one, so what you see is what’s actually there. we don’t sell anything ourselves and
          there’s no shared checkout: tap buy and you pay on that shop’s own site, with their own payment methods — not here.
        </Text>
      </View>

      {!signupConfigured() ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>sign-ups aren’t open yet.</Text>
          <Text style={s.fine}>there’s no mailing list behind this page yet, so we’re not asking for your email. check back soon.</Text>
        </View>
      ) : status === 'done' ? (
        <View style={[s.card, s.done]} accessible accessibilityRole="text" accessibilityLabel="you're on the list — we'll email you when shroo's ready.">
          <View style={s.tick}>
            <CheckIcon size={20} color={Brand.offWhite} weight={2.6} />
          </View>
          <Text style={s.doneText}>you’re on the list — we’ll email you when shroo’s ready.</Text>
        </View>
      ) : (
        <View style={s.card}>
          <Text style={s.cardTitle}>want to know when it’s ready?</Text>
          <View style={s.fieldRow}>
            <TextField
              style={s.field}
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                if (status === 'error') setStatus('idle');
              }}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="go"
              onSubmitEditing={submit}
              accessibilityLabel="email address"
              error={status === 'error' && error ? error : undefined}
            />
            <Button label={status === 'busy' ? 'sending…' : 'notify me'} onPress={submit} disabled={status === 'busy'} arrow accessibilityLabel="sign up" />
          </View>
          <Text style={s.fine}>no spam — just the one email when it’s ready.</Text>
        </View>
      )}
    </WebPageShell>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    pitch: { marginTop: 10 },
    explain: { fontFamily: Fonts.sansMedium, fontSize: 16.5, lineHeight: 26, color: c.textDim, marginTop: 18 },

    card: { marginTop: 32, gap: 12, backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    cardTitle: { fontFamily: Fonts.display, fontSize: 22, color: c.text },
    fieldRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' },
    field: { flex: 1, minWidth: 220 },
    fine: { fontFamily: Fonts.sansMedium, fontSize: 13.5, lineHeight: 20, color: c.textFaint },

    done: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    tick: { width: 40, height: 40, borderRadius: 20, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    doneText: { flex: 1, fontFamily: Fonts.sansSemi, fontSize: 15.5, color: c.text, lineHeight: 22 },
  });
