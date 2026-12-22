import { useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { ArrowIcon, BackIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { PieceCard } from '@/components/product/PieceCard';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import type { Product } from '@/constants/catalog';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, TextSize, type Palette } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A titled row of pieces you flick through sideways — by touch, trackpad or
 * the two round arrows (wide screens). Every card opens its product page and
 * says so; the optional "see all" button on the right goes to the shop.
 *
 * Used for the listings on the home page and for "you may also like" on a
 * product. The caller hands in pieces already resolved against the shops'
 * live answers, so a price here is a confirmed one.
 */
export function PieceRail({
  kicker,
  title,
  items,
  wide,
  pad,
  savedIds,
  onOpen,
  onToggleSave,
  seeAll,
  aside,
  cue,
}: {
  kicker?: string;
  title: string;
  items: Product[];
  wide: boolean;
  /** Side padding, matching the page around it. */
  pad: number;
  savedIds?: ReadonlySet<string>;
  onOpen: (item: Product) => void;
  onToggleSave?: (item: Product) => void;
  seeAll?: { label: string; onPress: () => void };
  /** Anything else for the right of the heading. */
  aside?: ReactNode;
  cue?: string;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const rail = useRef<ScrollView>(null);
  const x = useRef(0);
  if (items.length === 0) return null;

  const cardW = wide ? 248 : 164;
  const gap = wide ? 20 : 12;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    x.current = e.nativeEvent.contentOffset.x;
  };
  const nudge = (dir: 1 | -1) => rail.current?.scrollTo({ x: Math.max(0, x.current + dir * (cardW + gap) * 3), animated: true });

  return (
    <View style={s.block}>
      <Reveal style={[s.head, { paddingHorizontal: pad }]}>
        <View style={s.headText}>
          {kicker ? <Kicker>{kicker}</Kicker> : null}
          <Display size={TextSize.medium} color={c.text} style={kicker ? s.titleGap : undefined}>
            {title}
          </Display>
        </View>
        <View style={s.headActions}>
          {aside}
          {seeAll && wide && <Button label={seeAll.label} onPress={seeAll.onPress} variant="outline" size="sm" arrow role="link" />}
          {wide && (
            <View style={s.arrows}>
              {([-1, 1] as const).map((dir) => (
                <Pressable
                  key={dir}
                  onPress={() => nudge(dir)}
                  accessibilityRole="button"
                  accessibilityLabel={dir < 0 ? 'scroll back' : 'scroll on'}
                  style={({ hovered, pressed }) => [s.arrow, transition('background-color, transform', Dur.base, Ease.out), hovered && s.arrowHover, pressed && s.arrowPressed]}>
                  {({ hovered }) => (dir < 0 ? <BackIcon size={19} color={hovered ? Brand.offWhite : Brand.red} weight={2} /> : <ArrowIcon size={19} color={hovered ? Brand.offWhite : Brand.red} weight={2} />)}
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </Reveal>

      <Reveal delay={90}>
        <ScrollView
          ref={rail}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
          snapToInterval={cardW + gap}
          decelerationRate="fast"
          style={web({ scrollbarWidth: 'none', scrollSnapType: 'x proximity', scrollPaddingLeft: pad, scrollPaddingRight: pad })}
          contentContainerStyle={{ paddingHorizontal: pad, gap, paddingBottom: 6 }}>
          {items.map((item) => (
            <View key={item.id} style={web({ scrollSnapAlign: 'start' })}>
              <PieceCard
                item={item}
                width={cardW}
                saved={savedIds?.has(item.id)}
                onPress={() => onOpen(item)}
                onToggleSave={onToggleSave ? () => onToggleSave(item) : undefined}
                cue={cue}
              />
            </View>
          ))}
        </ScrollView>
      </Reveal>

      {seeAll && !wide && (
        <View style={{ paddingHorizontal: pad, marginTop: 18 }}>
          <Button label={seeAll.label} onPress={seeAll.onPress} variant="outline" arrow full role="link" />
        </View>
      )}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    block: { backgroundColor: c.bg },
    head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 22 },
    headText: { flexShrink: 1 },
    titleGap: { marginTop: 6 },
    headActions: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 4 },
    arrows: { flexDirection: 'row', gap: 8 },
    arrow: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    arrowHover: { backgroundColor: Brand.red },
    arrowPressed: { transform: [{ scale: 0.92 }] },
  });
