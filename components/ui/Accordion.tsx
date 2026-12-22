import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Words } from '@/components/grid/Grid';
import { web } from '@/constants/motion';
import type { Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/** A question that opens onto its answer. The whole row is the button, and a thin rule stands above each but the first, which hangs from its section's own. */
export function Accordion({ title, defaultOpen = false, first = false, children }: { title: string; defaultOpen?: boolean; first?: boolean; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={[s.item, first && s.first]}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title} style={s.head}>
        {({ hovered }) => (
          <Words bold={open} red={hovered}>
            {title}
          </Words>
        )}
      </Pressable>
      {open && <View style={s.body}>{children}</View>}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    item: { borderTopWidth: 1, borderTopColor: c.text },
    first: { borderTopWidth: 0, marginTop: -12 },
    head: { minHeight: 44, paddingVertical: 12, justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    body: { paddingBottom: 20 },
  });
