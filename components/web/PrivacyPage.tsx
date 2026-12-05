import { StyleSheet, Text } from 'react-native';

import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { OPERATOR } from '@/constants/legal';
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
const LAST_UPDATED = '4 December 2026';

/** Whether live price checks go through Shroo's own server (see `catalogApi.ts`) or straight to each shop. */
// The website always checks prices through Shroo's own price checker (`functions/api/live`), or the catalogue server when one is set.
const VIA_SERVER = true;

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
          when you browse, your device reads prices and stock straight from each of the {SHOPIFY_STORES.length} shops’ own sites, the same as visiting their site directly. that means each shop can see your
          device’s IP address, as it would if you visited it. we don’t see or store that traffic.
        </P>
        <P>we don’t run analytics or ad trackers in the app.</P>
      </InfoSection>

      <InfoSection title="on this website">
        <P>
          {VIA_SERVER
            ? 'on this website, prices, sizes and stock are checked by shroo’s own price checker, which asks each shop on your behalf. your browser only talks to shroo, so the shops don’t see your IP address while you browse. like any website, the server’s hosting provider keeps basic request logs (IP address, time and page) for a short time to keep the service secure.'
            : 'on this website, your browser reads prices, sizes and stock straight from each shop’s own site while you browse, the same as visiting their site directly, so each shop can see your IP address. nothing about that passes through us.'}
        </P>
        <P>
          tapping “buy” takes you to the shop’s own page to finish there; this site doesn’t process payments. some of those links go through an affiliate network (such as Skimlinks, Sovrn or Rakuten
          Advertising) so that shroo can earn a commission if you buy, but only if you’ve said yes to affiliate links on the cookie banner. the network records that you followed the link, usually with a cookie on its own site, under its own privacy policy. it doesn’t cost you anything.
        </P>
        <P>
          beyond that, this site doesn’t collect anything from you right now — no analytics, no advertising trackers — though whoever hosts this site may keep basic server logs (like any website does) that we
          don’t control.
        </P>
      </InfoSection>

      <InfoSection title="who is responsible">
        <P>
          {OPERATOR.name ?? 'shroo'} is responsible for the information described here.{OPERATOR.address ? ` postal address: ${OPERATOR.address}.` : ''}
          {OPERATOR.icoNumber ? ` registered with the Information Commissioner’s Office, number ${OPERATOR.icoNumber}.` : ''} you can ask what we hold about you, or for it to be deleted, at any time, and you can
          complain to the ICO (ico.org.uk) if you’re unhappy with how we handle it.
        </P>
      </InfoSection>

      <InfoSection title="your choices">
        <P>
          have a question about any of this? email <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink> and we’ll sort it out.
        </P>
      </InfoSection>

      <InfoSection title="changes">
        <P>if this changes, for example a new third party gets added, we’ll update this page and the date at the top rather than quietly change what it says.</P>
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
