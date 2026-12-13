import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { Honeypot } from '@/components/web/Honeypot';
import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';
import { submitModelSignup } from '@/constants/signup';
import { Brand, Fonts, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { MODEL_AGE_CONFIRM, MODEL_CONSENT } from '@/functions/_lib/forms';

/**
 * /models — sign up to be in a shroo advert. The sticker's QR code leads here.
 *
 * Fields chosen by Sam (13 Dec 2026): "simple, no photos". First name, email,
 * Instagram (which shows their style, so nobody uploads pictures of
 * themselves), an optional town, an 18+ tick and a consent tick. Both ticks
 * start empty and both words are saved with the record.
 */
export function ModelSignupPage() {
  const s = useThemedStyles(makeStyles);
  const [f, setF] = useState({ firstName: '', email: '', instagram: '', city: '' });
  const [over18, setOver18] = useState(false);
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState('');
  const [status, setStatus] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);

  const doneRef = useRef<View>(null);
  useEffect(() => {
    if (status === 'done') (doneRef.current as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [status]);

  const set = (key: keyof typeof f) => (v: string) => setF((prev) => ({ ...prev, [key]: v }));
  const fieldError = (name: string) => (error?.field === name ? error.text : undefined);

  const submit = async () => {
    if (status === 'busy') return;
    setStatus('busy');
    setError(null);
    const result = await submitModelSignup({ ...f, over18, consent }, trap);
    if (result.ok) setStatus('done');
    else {
      setStatus('idle');
      setError({ text: result.error, field: result.field });
    }
  };

  return (
    <InfoShell title="be in our ads" intro="we film our own adverts with real people. leave your details and we’ll message you when we’re shooting.">
      {status === 'done' ? (
        <View ref={doneRef} style={[s.card, s.done]} accessible accessibilityRole="text" accessibilityLabel="thanks, you're on the list. we'll message you when we're next shooting.">
          <View style={s.tick}>
            <CheckIcon size={20} color={Brand.offWhite} weight={2.6} />
          </View>
          <View style={s.doneBody}>
            <Text style={s.doneTitle}>thanks {f.firstName.trim()}, you’re on the list.</Text>
            <Text style={s.doneText}>we’ll email {f.email.trim()} when we’re next shooting. changed your mind? write to {CONTACT_EMAIL} and we’ll delete your details.</Text>
          </View>
        </View>
      ) : (
        <View style={s.card}>
          <View style={s.row}>
            <TextField style={s.half} label="first name" value={f.firstName} onChangeText={set('firstName')} autoComplete="given-name" textContentType="givenName" error={fieldError('firstName')} accessibilityLabel="first name" />
            <TextField style={s.half} label="email" value={f.email} onChangeText={set('email')} placeholder="you@example.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" error={fieldError('email')} accessibilityLabel="email address" />
          </View>
          <View style={s.row}>
            <TextField style={s.half} label="instagram" value={f.instagram} onChangeText={set('instagram')} placeholder="@yourname" autoCapitalize="none" autoCorrect={false} error={fieldError('instagram')} accessibilityLabel="instagram" />
            <TextField style={s.half} label="town or city (optional)" value={f.city} onChangeText={set('city')} placeholder="manchester" error={fieldError('city')} accessibilityLabel="town or city, optional" />
          </View>

          <ConsentBox label={MODEL_AGE_CONFIRM} checked={over18} onChange={setOver18} error={fieldError('over18')} />
          <ConsentBox label={MODEL_CONSENT} checked={consent} onChange={setConsent} error={fieldError('consent')} />
          <Text style={s.fine}>
            no photos needed, your Instagram is enough. we only use your details to cast shroo adverts. <InfoLink href="/privacy">our privacy notice</InfoLink> has the rest.
          </Text>
          <Honeypot value={trap} onChange={setTrap} />
          {!!error && (
            <Text style={s.error} accessibilityLiveRegion="polite">
              {error.text}
            </Text>
          )}
          <Button label={status === 'busy' ? 'sending…' : 'sign me up'} onPress={submit} disabled={status === 'busy'} size="lg" arrow />
        </View>
      )}

      <InfoSection title="what happens next">
        <P>when we’re planning a shoot, we look through the list and message the people who fit it. we’ll tell you the date, the place and the pay before you say yes to anything.</P>
        <P>
          nothing is filmed or used without a separate agreement. questions? email <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink>.
        </P>
      </InfoSection>
    </InfoShell>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { gap: 18, backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)', marginTop: 8, marginBottom: 32 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    half: { flex: 1, minWidth: 220 },
    fine: { fontFamily: Fonts.sansMedium, fontSize: 13, lineHeight: 20, color: c.textFaint },
    error: { fontFamily: Fonts.sansSemi, fontSize: 14, lineHeight: 20, color: Brand.red },
    done: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
    doneBody: { flex: 1, gap: 6 },
    tick: { width: 40, height: 40, borderRadius: 20, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    doneTitle: { fontFamily: Fonts.display, fontSize: 22, color: c.text },
    doneText: { fontFamily: Fonts.sansMedium, fontSize: 15, lineHeight: 22, color: c.textDim },
  });
