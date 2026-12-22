import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Col, Row, Words } from '@/components/grid/Grid';
import { Accordion } from '@/components/ui/Accordion';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, NextLinks, P } from '@/components/web/InfoShell';
import { SHOPIFY_STORES } from '@/constants/catalog/live/shopify';
import { Brand, TextSize } from '@/constants/theme';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { OPERATOR, TERMS_EFFECTIVE } from '@/constants/legal';
import { setAffiliateConsent, setCountConsent, useAffiliateConsent, useCountConsent } from '@/constants/consent';

/**
 * The housekeeping pages that are words rather than a form: about, how it
 * works, the questions, terms and cookies. (Privacy and contact have files of
 * their own beside this one.)
 *
 * Same discipline as `PrivacyPage` and `LandingPage`: every claim is
 * something the app really does — the shop count and the shop names are read
 * from `SHOPIFY_STORES`, "you pay on the shop's own site" is what
 * `constants/links.ts` does, "kept in this browser" is where the stores in
 * `constants/storage.ts` write. Where something hasn't been written yet
 * (formal terms, a full cookie list) the page says so rather than filling the
 * gap with boilerplate nobody has checked.
 */

/** Each shop's name once — a shop with a women's and a men's side is still one shop to read. */
const SHOP_NAMES = [...new Set(SHOPIFY_STORES.map((store) => store.brand))];

/** The way back into the shop, because that's what the site is for. */
function ShopButton() {
  const router = useRouter();
  return <Button label="shop everything" onPress={() => router.push('/shop/all')} size="lg" full role="link" />;
}

/** A figure as big as the page's name. */
function Figure({ children }: { children: string }) {
  return (
    <Display size={TextSize.large} color={Brand.ink} header={false} leading={60 / 56}>
      {children}
    </Display>
  );
}

export function AboutPage() {
  const wide = useIsWideWeb();
  const facts = [
    [String(SHOPIFY_STORES.length), 'independent shops in one search'],
    ['live', 'prices and stock from each shop'],
    ['0', 'checkouts here. you pay the shop'],
  ].map(([figure, words]) => (
    <Col key={words} span={2} rule>
      <Figure>{figure}</Figure>
      <Words>{words}</Words>
    </Col>
  ));
  return (
    <InfoShell title="about" intro="shroo puts independent UK clothing shops in one place, Manchester first. you find the piece here; you buy it from the shop that sells it.">
      {wide ? <Row>{facts}</Row> : facts.map((f) => <Row key={f.key}>{f}</Row>)}

      <InfoSection title="what it is">
        <P>
          small shops are hard to find and harder to browse together. shroo puts {SHOPIFY_STORES.length} of them in one search, starting with Manchester.
        </P>
        <P>save what you like to a wardrobe, then buy the lot, one shop at a time.</P>
      </InfoSection>

      <InfoSection title="what it isn’t">
        <P>shroo isn’t a shop. you pay the shop on their own site, and they send it to you.</P>
      </InfoSection>

      <InfoSection title="who makes it">
        <P>
          I’m Sam, and I’m building shroo in Manchester. if something’s broken, <InfoLink href="/contact">email me</InfoLink>.
        </P>
        <ShopButton />
      </InfoSection>
    </InfoShell>
  );
}

const STEPS: { title: string; text: string }[] = [
  {
    title: 'search every shop at once',
    text: 'type what you’re after, like “black denim jacket”, a brand or a colour. or browse the shop pages.',
  },
  {
    title: 'see what’s really there',
    text: 'prices and stock come from each shop as you browse. if a shop doesn’t give us a price, we leave it blank.',
  },
  {
    title: 'keep what you like',
    text: 'save pieces to as many wardrobes as you like. tell shroo your size once and anything out of stock in it drops out of your feed. no account needed.',
  },
  {
    title: 'buy from the shop itself',
    text: 'the button on a piece opens it on the shop’s own site. you pay there, and your order is with the shop.',
  },
];

export function HowItWorksPage() {
  return (
    <InfoShell title="how it works" intro="four steps. the last one is on the shop’s site.">
      {STEPS.map((step, i) => (
        <InfoSection key={step.title} lead={<Figure>{String(i + 1)}</Figure>}>
          <View>
            <Words bold header={2}>
              {step.title}
            </Words>
            <Words>{step.text}</Words>
          </View>
          {i === STEPS.length - 1 && <ShopButton />}
        </InfoSection>
      ))}
    </InfoShell>
  );
}

export function FaqPage() {
  const answer = (children: ReactNode) => <Words>{children}</Words>;
  return (
    <InfoShell title="questions" intro="not here? email contact@shroo.uk.">
      <InfoSection title="buying">
        <View>
          <Accordion first defaultOpen title="does shroo sell clothes?">
            {answer('no. shroo is a search across other shops. every piece you see belongs to the shop it came from, and that’s who you buy it from.')}
          </Accordion>
          <Accordion title="how do I buy something?">
            {answer('open the piece and press the button that takes you to the shop. it opens that piece on the shop’s own site, and you check out there, the way you would if you’d found it yourself.')}
          </Accordion>
          <Accordion title="who do I talk to about an order or a return?">
            {answer('the shop you bought from. your order never passes through shroo, so we can’t see it, change it or refund it.')}
          </Accordion>
          <Accordion title="why does a piece have no price?">
            {answer('the shop didn’t give us one just then. the shop’s own page will have it.')}
          </Accordion>
          <Accordion title="is the price here the price I’ll pay?">
            {answer('prices and stock are read from each shop while you browse, so they should match. the shop’s own page always has the final word, including delivery.')}
          </Accordion>
        </View>
      </InfoSection>

      <InfoSection title="the shops">
        <View>
          <Accordion first title="which shops does shroo search?">
            {answer(`right now: ${SHOP_NAMES.join(', ')}.`)}
          </Accordion>
          <Accordion title="can you add a shop?">
            <Words>
              tell us which one at <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink>.
            </Words>
          </Accordion>
          <Accordion title="I run a shop. can it be on shroo?">
            <Words>
              if you’re an independent UK clothing shop, <InfoLink href="/list-your-shop">apply to be listed</InfoLink>. it takes a couple of minutes.
            </Words>
          </Accordion>
        </View>
      </InfoSection>

      <InfoSection title="your wardrobe and your fit">
        <View>
          <Accordion first title="what’s the wardrobe for?">
            {answer('it’s where the pieces you save go. make as many wardrobes as you like, name them, and buy a whole one, one shop at a time.')}
          </Accordion>
          <Accordion title="do I need an account?">
            {answer('no. searching, saving and your fit all work without one. sign in (no password, just a sign-in code by email) if you want your wardrobes on any device.')}
          </Accordion>
          <Accordion title="where is my wardrobe kept?">
            <Words>
              on this device (on the website, that means in this browser). sign in and your wardrobes are also saved to your profile, so they follow you to any device you sign in on. you can save a copy,
              or erase the lot, from <InfoLink href="/account">the account page</InfoLink>.
            </Words>
          </Accordion>
          <Accordion title="how do I tell shroo my size?">
            <Words>
              on <InfoLink href="/style">your sizes</InfoLink>: tap the sizes you usually wear. each piece then says whether the shop has your size in stock, and pieces sold out in your size drop out of the shop pages. it reads the shop’s own size list, it can’t promise a fit. your
              sizes are kept on this device with your wardrobe.
            </Words>
          </Accordion>
        </View>
      </InfoSection>

      <NextLinks links={[{ title: 'still stuck?', text: 'email me. I’ll reply within a couple of days.', href: '/contact' }]} />
    </InfoShell>
  );
}

export function TermsPage() {
  return (
    <InfoShell title="terms of use" intro="the rules for using shroo, in plain words." note={`in effect from ${TERMS_EFFECTIVE}`}>
      <InfoSection title="who we are">
        <P>
          shroo{OPERATOR.name && OPERATOR.name.toLowerCase() !== 'shroo' ? ` (${OPERATOR.name})` : ', an independent project based in Manchester, UK,'} runs this website.
          {OPERATOR.registration ? ` ${OPERATOR.registration}.` : ''}
          {OPERATOR.address ? ` postal address: ${OPERATOR.address}.` : ''} you can reach us at <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink>.
        </P>
      </InfoSection>

      <InfoSection title="what shroo does">
        <P>shroo is a search and discovery service. it shows you clothes and shoes from UK shops and links you to them. shroo doesn’t sell anything itself, doesn’t hold stock and never takes payment.</P>
      </InfoSection>

      <InfoSection title="prices and stock">
        <P>
          every shop shown on shroo sells in pounds on a UK storefront. prices and sizes are checked with the shop when you open a product, but shops change them all the time, so the price and stock on the
          shop’s own page when you check out are the ones that count. delivery costs are set by each shop and aren’t included in the prices shown here.
        </P>
      </InfoSection>

      <InfoSection title="when you buy something">
        <P>
          when you tap “buy”, you leave shroo for the shop’s own site. your contract is with that shop, under its own terms: price, delivery, returns, refunds and faulty items are all the shop’s responsibility,
          and your statutory rights as a UK consumer apply to that shop. contact the shop about an order; if you get stuck, write to us and we’ll try to help.
        </P>
      </InfoSection>

      <InfoSection title="how shroo earns money">
        <P>
          some links to shops are affiliate links. if you buy something after following one, shroo may earn a small commission from the shop or an affiliate network. it never costs you anything extra, and
          it doesn’t change which products we show or the order they appear in.
        </P>
      </InfoSection>

      <InfoSection title="photos, names and trademarks">
        <P>
          product photos, names, descriptions and logos belong to the shops and brands that made them. they’re shown only to help you find the product and link you to the shop that sells it. if you own
          content shown here and want it changed or removed, email <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink> and we’ll act on it promptly.
        </P>
      </InfoSection>

      <InfoSection title="using shroo fairly">
        <P>please don’t copy the catalogue in bulk, scrape the site, try to break or overload it, or use it for anything unlawful. we may block access that does.</P>
      </InfoSection>

      <InfoSection title="accounts and your saved things">
        <P>
          your wardrobe, fit and searches are saved in your browser, and you can erase them from the account page. if you make a profile, your wardrobes are also saved to it; keep access to your email safe, as that’s how you sign in. you can delete your profile at any time from the account page. how your information is handled is on the <InfoLink href="/privacy">privacy page</InfoLink>.
        </P>
      </InfoSection>

      <InfoSection title="our responsibility to you">
        <P>
          we work hard to keep shroo accurate and available, but it’s provided as it is, and we can’t promise it will always be error-free or online. we aren’t responsible for the shops’ products, sites or
          orders. nothing in these terms limits any right you have by law that can’t be limited, including liability for death or personal injury caused by negligence, or for fraud.
        </P>
      </InfoSection>

      <InfoSection title="changes and law">
        <P>
          if these terms change, we’ll update this page and the date at the top. these terms are governed by the law of England and Wales; if you live elsewhere in the UK, you can also bring a claim in your
          own country’s courts.
        </P>
      </InfoSection>

      <InfoSection title="questions">
        <P>
          write to <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink>.
        </P>
      </InfoSection>
    </InfoShell>
  );
}

/** Change your mind about affiliate links, any time. */
function ConsentChoice() {
  const consent = useAffiliateConsent();
  const now = consent === 'yes' ? 'you said yes to affiliate links.' : consent === 'no' ? 'you said no to affiliate links.' : 'you haven’t chosen yet, so links go straight to the shop.';
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      <P>{now}</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button label="allow affiliate links" size="sm" variant={consent === 'yes' ? 'primary' : 'outline'} onPress={() => setAffiliateConsent('yes')} />
        <Button label="links straight to shops" size="sm" variant={consent === 'no' ? 'primary' : 'outline'} onPress={() => setAffiliateConsent('no')} />
      </View>
    </View>
  );
}

/** Change your mind about the counting cookie, any time. */
function CountChoice() {
  const consent = useCountConsent();
  const now = consent === 'yes' ? 'you said yes to the counting cookie.' : consent === 'no' ? 'you said no to the counting cookie.' : 'you haven’t chosen yet, so there’s no counting cookie.';
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      <P>{now}</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button label="allow the counting cookie" size="sm" variant={consent === 'yes' ? 'primary' : 'outline'} onPress={() => setCountConsent('yes')} />
        <Button label="no counting cookie" size="sm" variant={consent === 'no' ? 'primary' : 'outline'} onPress={() => setCountConsent('no')} />
      </View>
    </View>
  );
}

export function CookiesPage() {
  return (
    <InfoShell title="cookies" intro="what this website keeps in your browser, and why.">
      <InfoSection title="what’s kept in your browser">
        <P>shroo itself sets no cookies unless you allow the counting cookie below. it keeps these in your browser’s own storage, so they’re still there when you come back, and they aren’t sent to us:</P>
        <P>· your wardrobes and saved pieces{'\n'}· your sizes and fit{'\n'}· your recent searches{'\n'}· your answers to the two questions below{'\n'}· a note of which quick questions you’ve answered or closed{'\n'}· recent prices from the shops, so pages load faster{'\n'}· a random id for this browser, used only to keep your saved things in order</P>
      </InfoSection>

      <InfoSection title="what isn’t here">
        <P>no advertising trackers. shroo counts visits, searches and clicks to shops as anonymous daily totals, without storing anything in your browser. see the <InfoLink href="/privacy">privacy page</InfoLink>.</P>
      </InfoSection>

      <InfoSection title="counting cookie, only if you agree">
        <P>
          shroo_count holds a random number, so we can see how many browsers come back and what they do over several visits (search, view, save, go to a shop). it isn’t linked to your name, email,
          profile or IP address, and isn’t shared. it lasts a year. say no, or don’t answer, and it isn’t set; say no later and it’s deleted.
        </P>
        <CountChoice />
      </InfoSection>

      <InfoSection title="affiliate links, only if you agree">
        <P>
          when you go to a shop, shroo can send you through an affiliate network, which sets a cookie on its own site to record that shroo sent you, so shroo may earn a small commission. we only do this if
          you say yes on the banner. say no, or don’t answer, and every link goes straight to the shop. your answer is kept in this browser only.
        </P>
        <ConsentChoice />
      </InfoSection>

      <InfoSection title="signing in">
        <P>
          if you sign in, we set one cookie (__Host-shroo_session on shroo.uk) that keeps you signed in.
          it’s needed for signing in to work, so it doesn’t ask first, and it’s only set once you sign in. signing out clears it.
        </P>
      </InfoSection>

      <InfoSection title="clearing it">
        <P>
          <InfoLink href="/account">the account page</InfoLink> can erase everything saved on this device, the counting cookie included. clearing this site’s data in your browser does the same.
        </P>
      </InfoSection>

      <InfoSection title="more">
        <P>
          the <InfoLink href="/privacy">privacy page</InfoLink> has the rest.
        </P>
      </InfoSection>
    </InfoShell>
  );
}
