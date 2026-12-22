import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { WordLink, Words } from '@/components/grid/Grid';
import { PageHead, Section, Sections } from '@/components/grid/Page';
import { SiteFooter } from '@/components/SiteFooter';
import { web } from '@/constants/motion';
import { Fonts, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

export const CONTACT_EMAIL = 'contact@shroo.uk';

/**
 * The frame the housekeeping pages share — about, how it works, the
 * questions, contact, privacy, terms, cookies: the page's name, its
 * introduction, then sections hanging from their rules. The way to the
 * others is the footer, which lists every one.
 *
 * The site's header comes from the root layout, as on a product or shop page.
 */
export function InfoShell({ title, intro, note, children }: { title: string; intro?: string; /** A line under the intro — "last updated…". */ note?: string; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <PageHead title={title} intro={intro} aside={note ? <Words dim>{note}</Words> : undefined} />
      <Sections>{children}</Sections>
      <SiteFooter />
    </ScrollView>
  );
}

/** A titled stretch of a housekeeping page. */
export const InfoSection = Section;

/** A paragraph of a housekeeping page. */
export function P({ children }: { children: ReactNode }) {
  return <Words>{children}</Words>;
}

/** A link inside a paragraph — to another page of the site, or (given an email address) to write to it. */
export function InfoLink({ children, href, email }: { children: string; href?: Href; email?: string }) {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  return (
    <Text style={s.link} accessibilityRole="link" onPress={() => (email ? Linking.openURL(`mailto:${email}`) : href && router.push(href))}>
      {children}
    </Text>
  );
}

/** Where to go next: other pages, each with a line on what's there. */
export function NextLinks({ links }: { links: { title: string; text: string; href: Href }[] }) {
  const router = useRouter();
  return (
    <Section title="next">
      {links.map((l) => (
        <View key={l.title}>
          <WordLink bold onPress={() => router.push(l.href)} label={`${l.title}. ${l.text}`}>
            {l.title}
          </WordLink>
          <Words>{l.text}</Words>
        </View>
      ))}
    </Section>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1 },
    link: { fontFamily: Fonts.sans, color: c.text, textDecorationLine: 'underline', ...web({ cursor: 'pointer' }) },
  });
