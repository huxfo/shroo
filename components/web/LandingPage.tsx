import { StyleSheet, Text, View } from 'react-native';

import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { EmailSignupCard } from '@/components/web/EmailSignupCard';
import { WebPageShell } from '@/components/web/WebPageShell';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { Dur, enter } from '@/constants/motion';
import { Brand, Fonts, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A pitch line, a short honest explanation of what the app does, and an
 * email sign-up. Wired back in at "/" while the pre-launch gate is active
 * (`constants/webGate.ts`, `app/(tabs)/index.tsx`).
 *
 * The sign-up is the shared `EmailSignupCard`, which saves to Shroo's own
 * Cloudflare functions (`functions/api/subscribe.ts`).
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

      <View style={s.signup}>
        <EmailSignupCard source="landing page" title="want to know when it’s ready?" />
      </View>
    </WebPageShell>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    pitch: { marginTop: 10 },
    explain: { fontFamily: Fonts.sansMedium, fontSize: 16.5, lineHeight: 26, color: c.textDim, marginTop: 18 },

    signup: { marginTop: 32 },
  });
