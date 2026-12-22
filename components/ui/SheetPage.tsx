import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Col, Row, WordLink } from '@/components/grid/Grid';
import { PageHead, Sections } from '@/components/grid/Page';
import { SiteFooter } from '@/components/SiteFooter';
import type { Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * The way out of a page that opened over another one: back to where you
 * were — or, if the page was opened cold (a link, a refresh on the website),
 * to somewhere sensible instead of nowhere.
 */
export function useClose(fallback: Href = '/profile') {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback));
}

/**
 * The frame every "side" page shares — your sizes, the account page, signing
 * in, adding a piece: the page's name and a line of introduction, a word to
 * leave by, then its sections. In the app these slide up as sheets; on the
 * website they sit under the site's header and end in its footer like any
 * other page.
 */
export function SheetPage({
  title,
  intro,
  close = 'close',
  onClose,
  children,
}: {
  title: string;
  /** A line or two beside the title saying what the page is for. */
  intro?: string;
  /** `done`: there's nothing to lose by leaving. */
  close?: 'close' | 'done';
  onClose?: () => void;
  children: ReactNode;
}) {
  const s = useThemedStyles(makeStyles);
  const back = useClose();

  return (
    <SafeAreaView style={s.screen} edges={Platform.OS === 'web' ? [] : ['top', 'bottom']}>
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* No "dismiss on drag" on the website: there it would take the cursor out of a box the moment the page scrolled — including the scroll the browser does to bring that box into view. */}
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}>
          <PageHead title={title} intro={intro} />
          <Sections>{children}</Sections>
          <Row style={s.leave}>
            <Col>
              <WordLink role="button" bold tall onPress={onClose ?? back}>
                {close}
              </WordLink>
            </Col>
          </Row>
          {Platform.OS === 'web' && <SiteFooter />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    flex: { flex: 1 },
    scroll: { flexGrow: 1 },
    leave: { marginTop: 40 },
  });
