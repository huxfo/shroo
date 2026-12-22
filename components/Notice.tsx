import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlertIcon, CloseIcon } from '@/components/icons/ShrooIcons';
import { Dur, enter, transition, web } from '@/constants/motion';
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
        <AlertIcon size={22} color={Brand.offWhite} />
        <View style={s.words}>
          <Text style={s.title}>{notice.title}</Text>
          <Text style={s.message}>{notice.message}</Text>
        </View>
        <Pressable
          onPress={() => setNotice(null)}
          hitSlop={10}
          style={({ hovered }) => [s.close, transition('background-color', Dur.fast), hovered && s.closeHover]}
          accessibilityRole="button"
          accessibilityLabel="dismiss this message">
          <CloseIcon size={18} color={Brand.offWhite} weight={2.2} />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', top: 88, left: 0, right: 0, paddingHorizontal: 16, zIndex: 60, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    width: '100%',
    maxWidth: 560,
    paddingVertical: 16,
    paddingLeft: 20,
    paddingRight: 14,
    borderRadius: 22,
    backgroundColor: Brand.red,
    boxShadow: '0 18px 44px rgba(120,20,24,0.34)',
  },
  words: { flex: 1, gap: 3 },
  title: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: Brand.offWhite },
  message: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: Brand.offWhite, opacity: 0.92 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
  closeHover: { backgroundColor: 'rgba(255,255,255,0.18)' },
});
