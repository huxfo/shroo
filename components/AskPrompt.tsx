import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WordLink } from '@/components/grid/Grid';
import { Honeypot } from '@/components/web/Honeypot';
import { affiliateLinksEnabled } from '@/constants/affiliate';
import { bannerAsks, useAffiliateConsent, useCountConsent } from '@/constants/consent';
import { Dur, Ease, enter, web } from '@/constants/motion';
import { dueQuestion, goodMoment, markAnswered, markClosed, markShown, readAskState, sendAnswer, visitDelay } from '@/constants/survey';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useWelcomeOpen, welcomeShownThisVisit } from '@/constants/welcomePrompt';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { MAX_ANSWER, type SurveyQuestion } from '@/functions/_lib/survey';

/** How long the thank-you stays before the card leaves on its own. */
const THANKS_MS = 2600;

/**
 * A small card in the bottom corner that asks one short question now and
 * then (`constants/survey.ts` has the timing: random, rare, and each close
 * doubles that question's wait). Answers are anonymous
 * and go to `/api/answer`. Website only; mounted once in the root layout.
 */
export function AskPrompt() {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const small = !useIsWideWeb();
  const pathname = usePathname();
  const asks = bannerAsks(affiliateLinksEnabled(), useAffiliateConsent(), useCountConsent());
  const welcomeOpen = useWelcomeOpen();
  const consentBannerShowing = asks.affiliate || asks.count || welcomeOpen;

  const pages = useRef(new Set<string>());
  const here = useRef({ pathname, consentBannerShowing });
  const [question, setQuestion] = useState<SurveyQuestion | null>(null);
  const [answer, setAnswer] = useState('');
  const [trap, setTrap] = useState('');
  const [status, setStatus] = useState<'ask' | 'busy' | 'done' | 'gone'>('ask');
  const [error, setError] = useState('');

  useEffect(() => {
    pages.current.add(pathname);
    here.current = { pathname, consentBannerShowing };
  }, [pathname, consentBannerShowing]);

  // Every few seconds, see whether this is a good moment and a question is
  // due. At most one shows per visit; after that it stops looking.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const started = Date.now();
    const delayMs = visitDelay();
    const timer = setInterval(() => {
      const now = Date.now();
      const ok = goodMoment({
        platform: Platform.OS,
        shownThisVisit: false,
        pathname: here.current.pathname,
        pagesSeen: pages.current.size,
        msOnSite: now - started,
        delayMs,
        // Never in the same visit as the sign-in card.
        otherBannerShowing: here.current.consentBannerShowing || welcomeShownThisVisit(),
      });
      if (!ok) return;
      const state = readAskState();
      const q = dueQuestion(state, now, Math.random, now - started);
      if (!q) {
        // Keep watching only if a question that needs a longer visit could still come up.
        if (!dueQuestion(state, now)) clearInterval(timer);
        return;
      }
      clearInterval(timer);
      markShown(q.id, now);
      setQuestion(q);
    }, 5_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (status !== 'done') return;
    const timer = setTimeout(() => setStatus('gone'), THANKS_MS);
    return () => clearTimeout(timer);
  }, [status]);

  if (!question || status === 'gone') return null;

  const send = async () => {
    if (status === 'busy') return;
    if (!answer.trim()) return setError('type an answer first.');
    setStatus('busy');
    setError('');
    const result = await sendAnswer({ questionId: question.id, answer, page: pathname, trap });
    if (result.ok) {
      markAnswered(question.id);
      setStatus('done');
    }
    else {
      setStatus('ask');
      setError(result.error);
    }
  };

  return (
    <View style={[s.wrap, small && s.wrapSmall, { paddingBottom: (small ? 10 : 16) + insets.bottom }]} pointerEvents="box-none">
      <View style={[s.card, small && s.cardSmall, enter({ opacity: 0, transform: 'translate3d(0, 16px, 0)' }, Dur.slow, 0, Ease.spring)]} role="dialog" aria-label="a quick question">
        <WordLink
          role="button"
          onPress={() => {
            if (status !== 'done') markClosed(question.id);
            setStatus('gone');
          }}
          style={s.close}>
          close
        </WordLink>
        {status === 'done' ? (
          <Text style={[s.thanks, small && s.textSmall]} accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            thank you.
          </Text>
        ) : (
          <>
            <Text style={[s.question, small && s.textSmall]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {question.text}
            </Text>
            <View style={[s.row, question.long && s.rowLong]}>
              <TextInput
                value={answer}
                onChangeText={(t) => {
                  setAnswer(t);
                  if (error) setError('');
                }}
                onSubmitEditing={send}
                placeholder={question.placeholder}
                placeholderTextColor={c.textFaint}
                maxLength={MAX_ANSWER}
                multiline={!!question.long}
                numberOfLines={question.long ? 2 : 1}
                returnKeyType={question.long ? 'default' : 'send'}
                accessibilityLabel={question.text}
                style={[s.input, question.long && s.inputLong]}
              />
              <WordLink role="button" bold on disabled={status === 'busy'} onPress={send} style={s.send}>
                send
              </WordLink>
            </View>
            <Honeypot value={trap} onChange={setTrap} />
            {!!error && <Text style={s.error}>{error}</Text>}
          </>
        )}
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    wrap: { position: 'fixed' as 'absolute', right: 0, bottom: 0, left: 0, paddingHorizontal: 16, alignItems: 'flex-end', zIndex: 40 },
    card: {
      width: '100%',
      maxWidth: 310,
      backgroundColor: c.card,
      borderWidth: 2,
      borderColor: c.text,
      padding: 18,
      gap: 10,
    },
    close: { position: 'absolute', top: 18, right: 18, zIndex: 1 },
    question: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 19, color: c.text, paddingRight: 60 },
    thanks: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text, paddingVertical: 4 },
    row: { flexDirection: 'row', gap: 20, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.text },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      padding: 0,
      fontFamily: Fonts.sans,
      fontSize: TextSize.small,
      color: c.text,
      ...web({ outlineStyle: 'none' }),
    },
    send: { minHeight: 44, justifyContent: 'center' },
    // The longer "how's shroo doing?" comment: a few lines to write in.
    rowLong: { alignItems: 'flex-end' },
    inputLong: { minHeight: 60, paddingVertical: 8, textAlignVertical: 'top' },
    // Phones: a smaller card, so it takes as little of the screen as it can.
    wrapSmall: { paddingHorizontal: 10 },
    cardSmall: { maxWidth: 270, padding: 14 },
    textSmall: { fontSize: TextSize.small, lineHeight: 18 },
    error: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: Brand.red },
  });
