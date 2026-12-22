import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { Honeypot } from '@/components/web/Honeypot';
import { InfoLink } from '@/components/web/InfoShell';
import { submitSignup } from '@/constants/signup';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { SUBSCRIBER_CONSENT } from '@/functions/_lib/forms';

/**
 * The shopper email sign-up: an email, an optional first name and town, and
 * an unticked box saying yes to emails (the wording saved with each address
 * is `SUBSCRIBER_CONSENT`, the same words shown here). Used on /join, the
 * home page's last band and the pre-launch page; `source` records which, so
 * Sam can see what's working.
 */
export function EmailSignupCard({ source, title = 'hear about new shops first', intro }: { source: string; title?: string; intro?: string }) {
  const s = useThemedStyles(makeStyles);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [city, setCity] = useState('');
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState('');
  const [status, setStatus] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);

  const submit = async () => {
    if (status === 'busy') return;
    setStatus('busy');
    setError(null);
    const result = await submitSignup({ email, firstName, city, consent, source, trap });
    if (result.ok) setStatus('done');
    else {
      setStatus('idle');
      setError({ text: result.error, field: result.field });
    }
  };

  if (status === 'done') {
    return (
      <View style={[s.card, s.done]} accessible accessibilityRole="text" accessibilityLabel="you're on the list. we'll email you when there's something worth telling you.">
        <View style={s.tick}>
          <CheckIcon size={20} color={Brand.offWhite} weight={2.6} />
        </View>
        <Text style={s.doneText}>you’re on the list{firstName.trim() ? `, ${firstName.trim()}` : ''}. we’ll email you when there’s something worth telling you.</Text>
      </View>
    );
  }

  const fieldError = (f: string) => (error?.field === f ? error.text : undefined);

  return (
    <View style={s.card}>
      <Text style={s.title}>{title}</Text>
      {!!intro && <Text style={s.intro}>{intro}</Text>}
      <TextField
        label="email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        accessibilityLabel="email address"
        error={fieldError('email')}
      />
      <View style={s.row}>
        <TextField style={s.half} label="first name (optional)" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" accessibilityLabel="first name, optional" />
        <TextField style={s.half} label="town or city (optional)" value={city} onChangeText={setCity} placeholder="manchester" accessibilityLabel="town or city, optional" />
      </View>
      <ConsentBox label={SUBSCRIBER_CONSENT} checked={consent} onChange={setConsent} error={fieldError('consent')} />
      <Honeypot value={trap} onChange={setTrap} />
      {!!error && !error.field && (
        <Text style={s.error} accessibilityLiveRegion="polite">
          {error.text}
        </Text>
      )}
      <Button label={status === 'busy' ? 'sending…' : 'sign me up'} onPress={submit} disabled={status === 'busy'} arrow accessibilityLabel="sign up for emails" />
      <Text style={s.fine}>
        we only use this to email you about shroo, never sell it, and you can leave whenever you like. <InfoLink href="/privacy">how we look after it</InfoLink>
      </Text>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { gap: 16, backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)', width: '100%', maxWidth: 640 },
    title: { fontFamily: Fonts.display, fontSize: TextSize.medium, color: c.text },
    intro: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, marginTop: -6 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    half: { flex: 1, minWidth: 200 },
    error: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 21, color: Brand.red },
    fine: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textFaint },
    done: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    tick: { width: 40, height: 40, borderRadius: 20, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    doneText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text, lineHeight: 20 },
  });
