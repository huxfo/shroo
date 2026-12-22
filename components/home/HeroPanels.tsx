import { Image } from 'expo-image';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ArrowIcon } from '@/components/icons/ShrooIcons';
import { HoverZoom } from '@/components/motion/HoverZoom';
import { Shade } from '@/components/motion/Shade';
import { Display } from '@/components/ui/Display';
import { Dur, Ease, enter, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize } from '@/constants/theme';
import { shopifySized } from '@/constants/imageProxy';

/** How far (px) a panel's photo drifts against the pointer. */
const DRIFT = 14;

/**
 * The shop — the point of Shroo, so it comes first and biggest: women | men,
 * side by side, each opening its own shop page. The names (in the logo's own
 * face) rise into place as the page loads; hovering a panel pushes in on its
 * photo, which also drifts a little against the pointer, fills its button
 * red and nudges the arrow, and the other panel dims a little so it's plain
 * which one you're on.
 */
export function HeroPanels({
  width,
  wide,
  departments,
  onDepartment,
}: {
  width: number;
  wide: boolean;
  departments: { label: string; image?: string }[];
  onDepartment: (label: string) => void;
}) {
  const { height: windowH } = useWindowDimensions();
  // Tall enough to fill a laptop screen under the bar and ticker, never so
  // tall the search band below falls off it.
  const h = wide ? Math.max(440, Math.min(720, windowH - 196)) : 280;
  const gap = wide ? 4 : 3;
  const panelW = (width - gap * (departments.length - 1)) / departments.length;

  return (
    <View style={[s.row, { gap }]}>
      {departments.map((d, i) => (
        <Panel key={d.label} label={d.label} image={d.image} width={panelW} height={h} wide={wide} order={i} onPress={() => onDepartment(d.label)} />
      ))}
    </View>
  );
}

function Panel({ label, image, width, height, wide, order, onPress }: { label: string; image?: string; width: number; height: number; wide: boolean; order: number; onPress: () => void }) {
  const photo = useRef<View>(null);
  // The photo slides a few px the opposite way to the pointer — straight on
  // the DOM node, so moving the mouse never re-renders anything.
  const drift = (clientX: number, clientY: number, target: unknown) => {
    const node = photo.current as unknown as HTMLElement | null;
    const frame = target as HTMLElement | null;
    if (!node || !frame?.getBoundingClientRect) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const r = frame.getBoundingClientRect();
    const dx = ((clientX - r.left) / r.width - 0.5) * -2 * DRIFT;
    const dy = ((clientY - r.top) / r.height - 0.5) * -2 * DRIFT;
    node.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.05)`;
  };
  const settle = () => {
    const node = photo.current as unknown as HTMLElement | null;
    if (node) node.style.transform = '';
  };

  return (
    <View style={{ width, height }} onPointerMove={(e) => drift(e.nativeEvent.clientX, e.nativeEvent.clientY, e.currentTarget)} onPointerLeave={settle}>
      <Pressable style={s.fill} onPress={onPress} accessibilityRole="link" accessibilityLabel={`shop ${label}`}>
        {({ hovered, pressed }) => (
          <>
            <HoverZoom active={hovered} scale={1.05} ms={1400} style={s.fill}>
              <View ref={photo} style={[s.fill, transition('transform', 900, Ease.out)]}>
                {image ? <Image source={{ uri: shopifySized(image, 1000) }} style={s.fill} contentFit="cover" priority="high" /> : <View style={[s.fill, s.blank]} />}
              </View>
            </HoverZoom>
            <Shade opacity={0.7} from={0.35} />
            <View style={[s.tint, transition('opacity', Dur.slow), (hovered || pressed) && s.tintOff]} pointerEvents="none" />
            <View style={[s.words, { left: wide ? 36 : 14, right: wide ? 36 : 10, bottom: wide ? 36 : 18 }]}>
              <View style={enter({ opacity: 0, transform: 'translate3d(0, 30px, 0)' }, Dur.reveal, 120 + order * 140)}>
                {/* On a phone the big word says it all. */}
                {wide && (
                  <Text style={[s.kicker, { fontSize: TextSize.small }]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    THE {label.toUpperCase()}’S SHOP
                  </Text>
                )}
                <Display size={wide ? TextSize.large : TextSize.medium} color="#FFFFFF" header={false}>
                  {label}
                </Display>
              </View>
              <View style={enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal, 320 + order * 140)}>
                <View style={[s.button, wide && s.buttonWide, transition('background-color', Dur.base, Ease.out), hovered && s.buttonHover]}>
                  <Text style={[s.buttonText, { fontSize: TextSize.small }, transition('color', Dur.base), hovered && s.buttonTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {/* On a phone the big word above already says which; "SHOP WOMEN" wrapped onto two lines. */}
                    {wide ? `SHOP ${label.toUpperCase()}` : 'SHOP'}
                  </Text>
                  <View style={[transition('transform', Dur.base, Ease.out), hovered && s.arrowGo]}>
                    <ArrowIcon size={wide ? 18 : 15} color={hovered ? Brand.offWhite : Brand.red} weight={2.2} />
                  </View>
                </View>
              </View>
            </View>
          </>
        )}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', backgroundColor: Brand.offWhite },
  fill: { width: '100%', height: '100%' },
  blank: { backgroundColor: Brand.red },
  // A light veil that lifts off the panel you're pointing at.
  tint: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(20,10,10,0.16)' },
  tintOff: { opacity: 0 },
  words: { position: 'absolute', alignItems: 'flex-start' },
  kicker: { fontFamily: Fonts.sansMedium, letterSpacing: 3, color: '#FFFFFF', opacity: 0.9, marginBottom: 2 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, backgroundColor: Brand.offWhite, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, ...web({ cursor: 'pointer' }) },
  buttonWide: { marginTop: 20, paddingHorizontal: 26, paddingVertical: 15, gap: 10 },
  buttonHover: { backgroundColor: Brand.red },
  buttonText: { fontFamily: Fonts.sansBold, letterSpacing: 1.6, color: Brand.red },
  buttonTextHover: { color: Brand.offWhite },
  arrowGo: { transform: [{ translateX: 5 }] },
});
