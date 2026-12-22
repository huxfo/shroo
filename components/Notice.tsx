import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ink, WordLink } from '@/components/grid/Grid';
import { Dur, enter } from '@/constants/motion';
import { onNotice, type NoticeMessage } from '@/constants/notice';
import { Brand, Fonts, TextSize } from '@/constants/theme';

/** How long a message stays up before it clears itself. */
const STAY_MS = 9000;

/**
 * The website's stand-in for a system alert (`constants/notice.ts`): a red
 * bar that drops in under the header, says what went wrong in plain words,
 * and leaves on its own — or straight away, by its cross. Mounted once in
 * the root layout; shows the latest message only.
 */
export function Notice() {
  const [notice, setNotice] = useState<NoticeMessage | null>(null);

  useEffect(() => onNotice(setNotice), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), STAY_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;

  return (
    <View style={s.wrap} pointerEvents="box-none">
      <View key={notice.id} style={[s.bar, enter({ opacity: 0, transform: 'translate3d(0, -14px, 0)' }, Dur.slow)]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
        <View style={s.words}>
          <Text style={s.title}>{notice.title}</Text>
          <Text style={s.message}>{notice.message}</Text>
        </View>
        <Ink.Provider value={Brand.offWhite}>
          <WordLink role="button" onPress={() => setNotice(null)} label="dismiss this message">
            close
          </WordLink>
        </Ink.Provider>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', top: 88, left: 0, right: 0, paddingHorizontal: 16, zIndex: 60, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
    width: '100%',
    maxWidth: 560,
    padding: 20,
    backgroundColor: Brand.red,
  },
  words: { flex: 1, gap: 0 },
  title: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: Brand.offWhite },
  message: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: Brand.offWhite },
});
