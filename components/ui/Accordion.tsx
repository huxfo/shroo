import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronIcon } from '@/components/icons/ShrooIcons';
import { Dur, Ease, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A titled section that folds away — the product page's "details",
 * "specifications" and the like. The whole row is the button; the chevron
 * turns over and the contents ease in beneath it. One rule above each, so a
 * stack of them reads as a tidy list.
 *
 * `question` sets the title as a sentence rather than a small capital label
 * — for the questions page, where the title is something to read, not scan.
 */
export function Accordion({ title, defaultOpen = false, question = false, children }: { title: string; defaultOpen?: boolean; question?: boolean; children: ReactNode }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={s.section}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        style={[s.head, question && s.headQuestion]}>
        {({ hovered }) => (
          <>
            <Text style={[s.title, question && s.titleQuestion, transition('color', Dur.base), (hovered || open) && s.titleOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {title}
            </Text>
            <View style={[s.chevron, transition('transform, background-color', Dur.base, Ease.out), open && s.chevronOpen, hovered && s.chevronHover]}>
              <ChevronIcon size={17} color={hovered ? Brand.offWhite : open ? Brand.red : c.text} weight={2} />
            </View>
          </>
        )}
      </Pressable>
      {open && <View style={[s.body, enter({ opacity: 0, transform: 'translate3d(0, -6px, 0)' }, Dur.base)]}>{children}</View>}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    section: { borderTopWidth: 1, borderTopColor: c.lineStrong },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 58, ...web({ cursor: 'pointer' }) },
    title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, letterSpacing: 0.7, color: c.text, textTransform: 'uppercase' },
    headQuestion: { minHeight: 68, paddingVertical: 14 },
    titleQuestion: { fontFamily: Fonts.sansSemi, fontSize: TextSize.small, lineHeight: 19, letterSpacing: 0, textTransform: 'none' },
    titleOn: { color: Brand.red },
    chevron: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    chevronOpen: { transform: [{ rotate: '180deg' }] },
    chevronHover: { backgroundColor: Brand.red },
    body: { paddingBottom: 20 },
  });
