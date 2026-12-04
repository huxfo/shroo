import { StyleSheet, Text } from 'react-native';

import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { Fonts, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * Plain-English, and specific rather than boilerplate: every claim here is
 * checked against what the app's code actually does (same discipline as
 * `LandingPage.tsx`), not written as generic privacy-policy filler. It is not
 * legal advice, and says so. The retailer count is read from
 * `SHOPIFY_STORES.length` rather than hand-typed — the "in the app" section
 * used to name five retailers against twenty-seven real ones.
 */
const LAST_UPDATED = '16 October 2026';

export function PrivacyPage() {
  const s = useThemedStyles(makeStyles);

  return (
    <InfoShell
      title="privacy"
      intro="the short version: the app keeps your stuff on your device unless you tell it otherwise, and this website doesn’t collect anything from you right now. the rest of this page is the specifics."
      note={`last updated ${LAST_UPDATED}`}>
      <InfoSection title="in the app">
        <P>
          your wardrobe, fit profile and search history are stored locally on your device and nowhere else, by default. shroo doesn’t have a server to send them to — there’s genuinely nothing collecting them.
        </P>
        <P>
          if you create an account, that’s handled by Clerk, a third-party sign-in provider — they hold your email and password. right now, signing in only identifies you; it doesn’t back up or sync your wardrobe
          data anywhere. if that changes, this page will say so.
        </P>
        <P>
          when you browse, your device reads prices and stock straight from each of the {SHOPIFY_STORES.length} retailers’ own sites — the same as visiting their site directly. we don’t see or store that traffic;
          it doesn’t pass through us at all.
        </P>
        <P>we don’t run analytics or ad trackers in the app.</P>
      </InfoSection>

      <InfoSection title="on this website">
        <P>
          the product feed on this site works the same way the app does: when you browse, your browser reads prices and stock straight from each retailer’s own site — the same as visiting their site directly, and
          nothing passes through us or any server we run. tapping “buy” or “view” on a product takes you to that retailer’s own page to finish there; this site doesn’t process payments or hold a cart.
        </P>
        <P>
          beyond that, this site doesn’t collect anything from you right now — no analytics, no advertising trackers — though whoever hosts this site may keep basic server logs (like any website does) that we
          don’t control.
        </P>
      </InfoSection>

      <InfoSection title="your choices">
        <P>
          have a question about any of this? email <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink> and we’ll sort it out.
        </P>
      </InfoSection>

      <InfoSection title="changes">
        <P>if this changes — a backend gets built, a new third party gets added — we’ll update this page and the date at the top rather than quietly change what it says.</P>
      </InfoSection>

      <Text style={s.disclaimer}>
        this is a plain description of what the app and this site actually do, written by the people who built them — not legal advice, and not reviewed by a lawyer.
      </Text>
    </InfoShell>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    disclaimer: { fontFamily: Fonts.sansMedium, fontSize: 13, lineHeight: 20, color: c.textFaint, borderTopWidth: 1, borderTopColor: c.lineStrong, paddingTop: 20 },
  });
