import { useRouter, type Href } from 'expo-router';
import { useRef } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Col, Row, sectionGap, WordLink, Words } from '@/components/grid/Grid';
import { TAGLINE } from '@/constants/positioning';
import { useIsWideWeb } from '@/hooks/useResponsive';

type SiteLink = { label: string; href: Href };

/** The housekeeping pages, in the groups their own frame lists them in (`components/web/InfoShell.tsx`). */
export const SITE_SECTIONS: { title: string; links: SiteLink[] }[] = [
  {
    title: 'shroo',
    links: [
      { label: 'the shops', href: '/shops' },
      { label: 'about', href: '/about' },
      { label: 'how it works', href: '/how-it-works' },
      { label: 'contact', href: '/contact' },
      { label: 'get the emails', href: '/join' },
      { label: 'list your shop', href: '/list-your-shop' },
    ],
  },
  {
    title: 'help',
    links: [
      { label: 'faqs', href: '/faq' },
      { label: 'sizing help', href: '/style' },
    ],
  },
  {
    title: 'legal',
    links: [
      { label: 'privacy & confidentiality', href: '/privacy' },
      { label: 'terms of use', href: '/terms' },
      { label: 'cookies', href: '/cookies' },
    ],
  },
];

/** The footer's four columns: Shroo, the shops, you, the small print. */
const COLUMNS: SiteLink[][] = [
  [
    { label: 'about', href: '/about' },
    { label: 'how it works', href: '/how-it-works' },
    { label: 'contact', href: '/contact' },
    { label: 'faq', href: '/faq' },
  ],
  [
    { label: 'shop everything', href: '/shop/all' },
    { label: 'all shops', href: '/shops' },
    { label: 'list your shop', href: '/list-your-shop' },
  ],
  [
    { label: 'your profile', href: '/profile' },
    { label: 'your sizes', href: '/style' },
    { label: 'get the emails', href: '/join' },
  ],
  [
    { label: 'privacy', href: '/privacy' },
    { label: 'cookies', href: '/cookies' },
    { label: 'terms', href: '/terms' },
  ],
];

const EMAIL = 'contact@shroo.uk';

/**
 * The end of every page: the tagline, then the site's other pages as plain
 * lists hanging from the same grid as everything above. On the website "back
 * to top" runs the page back up.
 */
export function SiteFooter() {
  const router = useRouter();
  const wide = useIsWideWeb();
  const foot = useRef<View>(null);

  // The site scrolls inside each screen, not the window, so find the
  // scroller this footer is at the bottom of, and send that to the top.
  const toTop = () => {
    let el = (foot.current as unknown as HTMLElement | null)?.parentElement ?? null;
    while (el && !(el.scrollHeight - el.clientHeight > 80 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el?.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  };

  const first = (
    <Col span={2} rule>
      <Words bold>{TAGLINE}</Words>
      <Words>Manchester</Words>
      <WordLink onPress={() => void Linking.openURL(`mailto:${EMAIL}`)}>{EMAIL}</WordLink>
      {Platform.OS === 'web' && (
        <WordLink role="button" onPress={toTop} label="back to the top of the page" style={s.top}>
          back to top
        </WordLink>
      )}
    </Col>
  );
  const column = (links: SiteLink[]) => (
    <Col key={links[0].label} rule>
      {links.map((l) => (
        <WordLink key={l.label} onPress={() => router.push(l.href)} style={!wide && s.link}>
          {l.label}
        </WordLink>
      ))}
    </Col>
  );

  return (
    <View ref={foot} style={[s.footer, { paddingTop: sectionGap(wide) }]}>
      {wide ? (
        <Row>
          {first}
          {COLUMNS.map(column)}
        </Row>
      ) : (
        <View style={s.stack}>
          <Row>{first}</Row>
          <Row>{COLUMNS.slice(0, 2).map(column)}</Row>
          <Row>{COLUMNS.slice(2).map(column)}</Row>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  footer: { paddingBottom: 40 },
  stack: { gap: 20 },
  top: { marginTop: 20 },
  link: { paddingVertical: 6 },
});
