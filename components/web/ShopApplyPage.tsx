import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons/ShrooIcons';
import { FilterChip } from '@/components/FilterChip';
import { Button } from '@/components/ui/Button';
import { ConsentBox } from '@/components/ui/ConsentBox';
import { TextField } from '@/components/ui/TextField';
import { Honeypot } from '@/components/web/Honeypot';
import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';
import { submitShopApplication } from '@/constants/signup';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { PRICE_RANGES, SHOP_CONTACT_CONSENT, SHOP_LISTING_CONSENT, SIZE_OPTIONS, YES_NO, YES_NO_UNSURE } from '@/functions/_lib/forms';

/**
 * /list-your-shop — where an independent shop asks to be on Shroo.
 *
 * Every application is read by a person (Sam) before anything is listed;
 * the page says so. Ticking the listing box is the shop's permission to be
 * shown, which is what lets Shroo add a shop without a separate exchange of
 * emails. Fields were chosen by Sam (5 Dec 2026): the essentials plus a
 * little detail — Shopify tells us straight away whether live prices will
 * work, and sizes surface the tall / petite / plus ranges shoppers ask for.
 */
export function ShopApplyPage() {
  const s = useThemedStyles(makeStyles);
  const [f, setF] = useState({ shopName: '', website: '', contactName: '', email: '', city: '', sells: '', instagram: '', notes: '' });
  const [onShopify, setOnShopify] = useState<(typeof YES_NO_UNSURE)[number] | ''>('');
  const [priceRange, setPriceRange] = useState<(typeof PRICE_RANGES)[number] | ''>('');
  const [sizes, setSizes] = useState<string[]>([]);
  const [physicalShop, setPhysicalShop] = useState<(typeof YES_NO)[number] | ''>('');
  const [listingConsent, setListingConsent] = useState(false);
  const [trap, setTrap] = useState('');
  const [status, setStatus] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);

  // The form is long and the thank-you is short: bring it into view, or a phone is left looking at the footer.
  const doneRef = useRef<View>(null);
  useEffect(() => {
    if (status === 'done') (doneRef.current as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [status]);

  const set = (key: keyof typeof f) => (v: string) => setF((prev) => ({ ...prev, [key]: v }));
  const fieldError = (name: string) => (error?.field === name ? error.text : undefined);
  const toggleSize = (size: string) => setSizes((prev) => (prev.includes(size) ? prev.filter((x) => x !== size) : [...prev, size]));

  const submit = async () => {
    if (status === 'busy') return;
    setStatus('busy');
    setError(null);
    const result = await submitShopApplication({ ...f, onShopify: onShopify || 'not sure', priceRange, sizes, physicalShop, listingConsent }, trap);
    if (result.ok) setStatus('done');
    else {
      setStatus('idle');
      setError({ text: result.error, field: result.field });
    }
  };

  return (
    <InfoShell title="list your shop" intro="run an independent clothing shop in the UK? get listed on shroo. it’s free, and people buy on your own site.">
      <InfoSection title="how it works">
        <P>tell us about your shop below. it takes about two minutes, and there’s no fee to apply.</P>
        <P>
          we read every application ourselves and reply within a few days. if it’s a fit, we add your products with their photos and prices, and every “buy” sends shoppers to your own site to pay. we
          never take payments or orders off you.
        </P>
        <P>if your shop runs on Shopify, we can usually show your live prices and stock straight away. other platforms take a bit longer, but still apply.</P>
      </InfoSection>

      {status === 'done' ? (
        <View ref={doneRef} style={[s.card, s.done]} accessible accessibilityRole="text" accessibilityLabel="thanks, your application is in. we'll be in touch within a few days.">
          <View style={s.tick}>
            <CheckIcon size={20} color={Brand.offWhite} weight={2.6} />
          </View>
          <View style={s.doneBody}>
            <Text style={s.doneTitle}>thanks, {f.shopName.trim() || 'your shop'} is in the queue.</Text>
            <Text style={s.doneText}>
              we’ll email {f.email.trim()} within a few days. anything to add in the meantime? write to {CONTACT_EMAIL}.
            </Text>
          </View>
        </View>
      ) : (
        <View style={s.card}>
          <Text style={s.cardTitle}>about your shop</Text>
          <View style={s.row}>
            <TextField style={s.half} label="shop name" value={f.shopName} onChangeText={set('shopName')} autoComplete="organization" error={fieldError('shopName')} accessibilityLabel="shop name" />
            <TextField style={s.half} label="website" value={f.website} onChangeText={set('website')} placeholder="yourshop.co.uk" autoCapitalize="none" autoCorrect={false} keyboardType="url" autoComplete="url" error={fieldError('website')} accessibilityLabel="website" />
          </View>
          <View style={s.row}>
            <TextField style={s.half} label="town or city" value={f.city} onChangeText={set('city')} placeholder="manchester" error={fieldError('city')} accessibilityLabel="town or city" />
            <TextField style={s.half} label="instagram (optional)" value={f.instagram} onChangeText={set('instagram')} placeholder="@yourshop" autoCapitalize="none" autoCorrect={false} error={fieldError('instagram')} accessibilityLabel="instagram, optional" />
          </View>
          <TextField label="what do you sell?" value={f.sells} onChangeText={set('sells')} placeholder="e.g. vintage workwear and our own-label knitwear" tall error={fieldError('sells')} accessibilityLabel="what do you sell" />

          <Choice label="is your shop on Shopify?">
            {YES_NO_UNSURE.map((o) => (
              <FilterChip key={o} label={o} on={onShopify === o} onPress={() => setOnShopify(onShopify === o ? '' : o)} accessibilityLabel={`on shopify: ${o}`} />
            ))}
          </Choice>
          <Choice label="typical price of an item">
            {PRICE_RANGES.map((o) => (
              <FilterChip key={o} label={o} on={priceRange === o} onPress={() => setPriceRange(priceRange === o ? '' : o)} accessibilityLabel={`price range: ${o}`} />
            ))}
          </Choice>
          <Choice label="sizes you stock (pick any)">
            {SIZE_OPTIONS.map((o) => (
              <FilterChip key={o} label={o} on={sizes.includes(o)} onPress={() => toggleSize(o)} toggle accessibilityLabel={`sizes: ${o}`} />
            ))}
          </Choice>
          <Choice label="do you have a physical shop people can visit?">
            {YES_NO.map((o) => (
              <FilterChip key={o} label={o} on={physicalShop === o} onPress={() => setPhysicalShop(physicalShop === o ? '' : o)} accessibilityLabel={`physical shop: ${o}`} />
            ))}
          </Choice>

          <Text style={[s.cardTitle, s.gapTop]}>about you</Text>
          <View style={s.row}>
            <TextField style={s.half} label="your name" value={f.contactName} onChangeText={set('contactName')} autoComplete="name" textContentType="name" error={fieldError('contactName')} accessibilityLabel="your name" />
            <TextField style={s.half} label="email" value={f.email} onChangeText={set('email')} placeholder="you@yourshop.co.uk" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" error={fieldError('email')} accessibilityLabel="email address" />
          </View>
          <TextField label="anything else? (optional)" value={f.notes} onChangeText={set('notes')} tall accessibilityLabel="anything else, optional" />

          <ConsentBox label={SHOP_LISTING_CONSENT} checked={listingConsent} onChange={setListingConsent} error={fieldError('listingConsent')} />
          <Text style={s.fine}>{SHOP_CONTACT_CONSENT} we’ll only use your details for your application and listing. <InfoLink href="/privacy">our privacy notice</InfoLink> has the rest.</Text>
          <Honeypot value={trap} onChange={setTrap} />
          {/* Shown by the button too, since the field it's about may be scrolled out of sight on a phone. */}
          {!!error && (
            <Text style={s.error} accessibilityLiveRegion="polite">
              {error.text}
            </Text>
          )}
          <Button label={status === 'busy' ? 'sending…' : 'send application'} onPress={submit} disabled={status === 'busy'} size="lg" arrow />
        </View>
      )}

      <InfoSection title="rather talk first?">
        <P>
          email <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink> and we’ll get back to you. if you’re already on shroo and want to change something or be taken off, write to the same address.
        </P>
      </InfoSection>
    </InfoShell>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View role="group" aria-label={label}>
      <Text style={s.choiceLabel}>{label}</Text>
      <View style={s.chips}>{children}</View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { gap: 18, backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)', marginTop: 8, marginBottom: 32 },
    cardTitle: { fontFamily: Fonts.display, fontSize: TextSize.medium, color: c.text },
    gapTop: { marginTop: 10 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    half: { flex: 1, minWidth: 220 },
    choiceLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: c.textDim, marginBottom: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    fine: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textFaint },
    error: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: Brand.red },
    done: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
    doneBody: { flex: 1, gap: 6 },
    tick: { width: 40, height: 40, borderRadius: 20, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    doneTitle: { fontFamily: Fonts.display, fontSize: TextSize.medium, color: c.text },
    doneText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textDim },
  });
