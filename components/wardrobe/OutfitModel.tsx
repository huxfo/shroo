import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronIcon, ShuffleIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { ProductImage } from '@/components/ProductImage';
import { Button } from '@/components/ui/Button';
import { Mannequin, mannequinHeight, type Zone } from '@/components/wardrobe/Mannequin';
import type { Product } from '@/constants/catalog';
import { categoryFor } from '@/constants/catalog/categories';
import { describeMoneyTotal, sumMoney } from '@/constants/money';
import { Dur, Ease, enter, Moves, play, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/** The model's five parts, in the order the cards are read: head to toe. */
const ZONES: { key: Zone; label: string; none: string }[] = [
  { key: 'layer', label: 'outer layer', none: 'no jackets or coats here yet' },
  { key: 'top', label: 'top or dress', none: 'no tops or dresses here yet' },
  { key: 'bottom', label: 'bottoms', none: 'no trousers or skirts here yet' },
  { key: 'shoes', label: 'shoes', none: 'no shoes here yet' },
  { key: 'extras', label: 'extras', none: 'no bags or extras here yet' },
];

const ONE_PIECE = /dress|jumpsuit|playsuit|romper/i;
const NOT_A_DRESS = /dress\s+(shirt|shoe|trouser|pant)/i;

/** Tops the shop filters don't have a word for — only asked once nothing else has claimed the piece. */
const MORE_TOPS = /\b(crew|polo|henley|tunic|jersey|vest|bralette|bustier|corset|cami|camisole|bodysuit|blouse|halter|tank|v-?neck|long sleeve|short sleeve)\b/i;

/** Worn from the shoulders to the legs — a dress, a jumpsuit — so nothing goes underneath. */
export const isOnePiece = (title: string) => ONE_PIECE.test(title) && !NOT_A_DRESS.test(title);

/**
 * Which part of the model a piece goes on — read from its name, the same way
 * the shop's own filters sort pieces (`constants/catalog/categories.ts`).
 * Anything it can't place goes with the extras rather than on the wrong part.
 */
export function zoneOf(title: string): Zone {
  const kind = categoryFor(undefined, title);
  if (kind === 'jacket') return 'layer';
  if (kind === 'top' || kind === 'knit') return 'top';
  if (kind === 'jeans') return 'bottom';
  if (kind === 'skirt') return isOnePiece(title) ? 'top' : 'bottom';
  if (kind === 'shoes') return 'shoes';
  if (kind === 'piece' && MORE_TOPS.test(title)) return 'top';
  return 'extras';
}

const NONE_PICKED: Record<Zone, number> = { layer: 0, top: 0, bottom: 0, shoes: 0, extras: 0 };

/**
 * A wardrobe, tried on. The pieces are sorted onto the model's five parts;
 * each part shows one piece at a time on a card beside the figure, and the
 * arrows (or the round buttons on the figure itself) swap it for the next.
 * "Shuffle" picks a whole new outfit. Pointing at a card lights its part of
 * the model, and the other way round, so it's always plain what goes where.
 *
 * The total under it is for the outfit showing, from the prices the pieces
 * carry — the caller says where those came from in `priceNote`.
 */
export function OutfitModel({
  items,
  wide,
  width,
  priceNote,
  savedIds,
  onOpen,
  onSave,
  actions,
}: {
  items: Product[];
  wide: boolean;
  /** The room there is to lay out in. */
  width: number;
  /** One line under the total: where these prices come from. */
  priceNote: string;
  /** With `onSave`, each card gets a hanger — for pieces that aren't in the wardrobe yet. */
  savedIds?: ReadonlySet<string>;
  onOpen: (piece: Product) => void;
  onSave?: (piece: Product) => void;
  /** Extra buttons beside "shuffle" (the shopping list, say). */
  actions?: ReactNode;
}) {
  const s = useThemedStyles(makeStyles);
  const groups = useMemo(() => {
    const by: Record<Zone, Product[]> = { layer: [], top: [], bottom: [], shoes: [], extras: [] };
    for (const it of items) by[zoneOf(it.title)].push(it);
    return by;
  }, [items]);

  const [picks, setPicks] = useState(NONE_PICKED);
  const [hot, setHot] = useState<Zone | null>(null);
  // Bumped by "shuffle", so the figure and the cards replay their little entrance.
  const [spin, setSpin] = useState(0);

  const pieceIn = (zone: Zone): Product | undefined => {
    const list = groups[zone];
    return list.length ? list[picks[zone] % list.length] : undefined;
  };
  const top = pieceIn('top');
  const dress = !!top && isOnePiece(top.title);
  const step = (zone: Zone, by: number) => {
    const n = groups[zone].length;
    if (n > 1) setPicks((p) => ({ ...p, [zone]: (((p[zone] + by) % n) + n) % n }));
  };
  const shuffle = () => {
    setPicks((p) => {
      const next = { ...p };
      for (const { key } of ZONES) {
        const n = groups[key].length;
        // Always a different piece where there's more than one to choose from.
        if (n > 1) next[key] = (p[key] + 1 + Math.floor(Math.random() * (n - 1))) % n;
      }
      return next;
    });
    setSpin((n) => n + 1);
  };

  const showing = ZONES.map(({ key }) => (key === 'bottom' && dress ? undefined : pieceIn(key))).filter((p): p is Product => !!p);
  const total = sumMoney(showing);
  const canShuffle = ZONES.some(({ key }) => groups[key].length > 1);
  const worn = { layer: !!pieceIn('layer'), top: !!top, bottom: !!pieceIn('bottom'), shoes: !!pieceIn('shoes'), extras: !!pieceIn('extras') };
  const labels = Object.fromEntries(
    ZONES.map(({ key, label }) => [key, groups[key].length > 1 ? `next ${label}, ${groups[key].length} to choose from` : `${label}: ${pieceIn(key)?.title ?? 'nothing yet'}`]),
  ) as Record<Zone, string>;

  const figureW = wide ? Math.min(250, Math.max(200, Math.round(width * 0.22))) : 150;
  const card = (zone: Zone) => {
    const meta = ZONES.find((z) => z.key === zone)!;
    return (
      <SlotCard
        key={zone}
        label={meta.label}
        none={zone === 'bottom' && dress ? 'the dress covers this' : meta.none}
        piece={zone === 'bottom' && dress ? undefined : pieceIn(zone)}
        at={groups[zone].length ? (picks[zone] % groups[zone].length) + 1 : 0}
        of={zone === 'bottom' && dress ? 0 : groups[zone].length}
        hot={hot === zone}
        wide={wide}
        spin={spin}
        saved={onSave && pieceIn(zone) ? savedIds?.has(pieceIn(zone)!.id) : undefined}
        onOpen={onOpen}
        onSave={onSave}
        onStep={(by) => step(zone, by)}
        onHover={(on) => setHot(on ? zone : null)}
      />
    );
  };
  const figure = (
    <View style={[s.stage, wide ? s.stageWide : s.stageNarrow]}>
      <View key={spin} style={spin ? play(Moves.hop, 520, Ease.out) : undefined}>
        <Mannequin width={figureW} worn={worn} dress={dress} hot={hot} labels={labels} onZone={(z) => step(z, 1)} onHover={setHot} />
      </View>
    </View>
  );

  return (
    <View>
      {wide ? (
        <View style={[s.row, { minHeight: mannequinHeight(figureW) + 48 }]}>
          <View style={[s.column, s.columnLeft]}>
            {card('layer')}
            {card('bottom')}
          </View>
          {figure}
          <View style={s.column}>
            {card('top')}
            {card('extras')}
            {card('shoes')}
          </View>
        </View>
      ) : (
        <View style={s.stack}>
          {figure}
          {ZONES.map(({ key }) => card(key))}
        </View>
      )}

      <View style={[s.bar, !wide && s.barNarrow]}>
        <View style={s.barWords}>
          <Text style={s.barLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            this outfit · {showing.length} {showing.length === 1 ? 'piece' : 'pieces'}
          </Text>
          <Text style={s.barTotal}>{describeMoneyTotal(total)}</Text>
          <Text style={s.barNote}>{priceNote}</Text>
        </View>
        <View style={[s.barActions, !wide && s.barActionsNarrow]}>
          <Button
            label="shuffle the outfit"
            onPress={shuffle}
            variant="outline"
            disabled={!canShuffle}
            full={!wide}
            icon={(color) => (
              <View key={spin} style={spin ? play(Moves.swing, Dur.slow) : undefined}>
                <ShuffleIcon size={18} color={color} weight={2} />
              </View>
            )}
            accessibilityHint="picks a different piece for each part of the model"
          />
          {actions}
        </View>
      </View>
    </View>
  );
}

/** One part of the model: the piece on it now, and the arrows to try the next. */
function SlotCard({
  label,
  none,
  piece,
  at,
  of,
  hot,
  wide,
  spin,
  saved,
  onOpen,
  onSave,
  onStep,
  onHover,
}: {
  label: string;
  none: string;
  piece?: Product;
  at: number;
  of: number;
  hot: boolean;
  wide: boolean;
  spin: number;
  saved?: boolean;
  onOpen: (piece: Product) => void;
  onSave?: (piece: Product) => void;
  onStep: (by: number) => void;
  onHover: (on: boolean) => void;
}) {
  const s = useThemedStyles(makeStyles);
  if (!piece) {
    return (
      <View style={[s.card, s.cardEmpty, wide && s.cardWide]}>
        <Text style={s.slot} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {label}
        </Text>
        <Text style={s.none}>{none}</Text>
      </View>
    );
  }
  return (
    // The card opens the piece; the arrows and the hanger sit over it as
    // siblings — on the web a button can't hold another button.
    <View style={[s.card, wide && s.cardWide, transition('border-color, box-shadow', Dur.base), hot && s.cardHot]} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)}>
      <Pressable
        onPress={() => onOpen(piece)}
        accessibilityRole="link"
        accessibilityLabel={`${label}: ${piece.title}, ${piece.brand}${piece.price ? `, ${piece.price}` : ''}`}
        accessibilityHint="opens the piece"
        style={s.cardMain}>
        <View key={`${piece.id}:${spin}`} style={[s.cardInner, enter({ opacity: 0, transform: 'translate3d(0, 10px, 0)' }, Dur.base)]}>
          <ProductImage listing={piece} style={s.photo} radius={8} iconSize={20} recyclingKey={piece.id} />
          <View style={s.words}>
            <Text style={s.slot} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {label}
              {of > 1 ? ` · ${at} of ${of}` : ''}
            </Text>
            <Text style={s.title} numberOfLines={2}>
              {piece.title}
            </Text>
            <Text style={s.brand} numberOfLines={1}>
              {piece.brand}
            </Text>
            <Text style={[s.price, !piece.price && s.priceUnknown]}>{piece.price ?? 'price not confirmed'}</Text>
          </View>
        </View>
      </Pressable>
      <View style={s.controls}>
        {onSave && (
          <Round label={saved ? `${piece.title}, in your wardrobes, tap to change` : `add ${piece.title} to wardrobe`} onPress={() => onSave(piece)}>
            <WardrobeIcon size={18} color={Brand.red} filled={saved} />
          </Round>
        )}
        {of > 1 && (
          <>
            <Round label={`previous ${label}`} onPress={() => onStep(-1)}>
              <ChevronIcon direction="left" size={16} color={Brand.red} weight={2.2} />
            </Round>
            <Round label={`next ${label}`} onPress={() => onStep(1)}>
              <ChevronIcon direction="right" size={16} color={Brand.red} weight={2.2} />
            </Round>
          </>
        )}
      </View>
    </View>
  );
}

function Round({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={5}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ hovered, pressed }) => [s.round, transition('background-color, transform', Dur.fast, Ease.out), hovered && s.roundHover, pressed && s.roundPressed]}>
      {children}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', gap: 28 },
    column: { flex: 1, maxWidth: 380, justifyContent: 'space-around', gap: 16, paddingVertical: 12 },
    columnLeft: { alignItems: 'flex-end' },
    stack: { gap: 10 },

    stage: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderRadius: 20 },
    stageWide: { paddingHorizontal: 36, paddingVertical: 24 },
    stageNarrow: { paddingVertical: 20, marginBottom: 4 },

    card: { width: '100%', minHeight: 112, backgroundColor: c.card, borderRadius: 14, borderWidth: 1.5, borderColor: 'transparent' },
    cardWide: { minHeight: 132 },
    cardHot: { borderColor: Brand.red, boxShadow: '0 10px 28px rgba(200,36,43,0.14)' },
    cardEmpty: { backgroundColor: 'transparent', borderColor: c.lineStrong, borderStyle: 'dashed', justifyContent: 'center', paddingHorizontal: 18, gap: 5 },
    cardMain: { flex: 1, ...web({ cursor: 'pointer' }) },
    cardInner: { flex: 1, flexDirection: 'row', gap: 14, padding: 10 },
    photo: { width: 84, alignSelf: 'stretch', minHeight: 92, backgroundColor: c.bgSunk },
    words: { flex: 1, paddingVertical: 2, paddingRight: 4 },
    slot: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.8, color: Brand.red, textTransform: 'uppercase' },
    title: { fontFamily: Fonts.sansBold, fontSize: 14, lineHeight: 18, color: c.text, marginTop: 5 },
    brand: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: c.textDim, marginTop: 2 },
    price: { fontFamily: Fonts.display, fontSize: 15, color: c.text, marginTop: 'auto', paddingTop: 6 },
    priceUnknown: { fontFamily: Fonts.sansMedium, fontSize: 12, color: c.textFaint },
    none: { fontFamily: Fonts.sansMedium, fontSize: 13.5, color: c.textDim },
    controls: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 6 },
    round: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderWidth: 1.5, borderColor: Brand.red, ...web({ cursor: 'pointer' }) },
    roundHover: { backgroundColor: c.accentSoft },
    roundPressed: { transform: [{ scale: 0.9 }] },

    bar: { flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 24, paddingTop: 20, borderTopWidth: 1, borderTopColor: c.lineStrong },
    barNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 14, marginTop: 16, paddingTop: 16 },
    barWords: { flex: 1 },
    barLabel: { fontFamily: Fonts.sansBold, fontSize: 11, letterSpacing: 1.8, color: Brand.red, textTransform: 'uppercase' },
    barTotal: { fontFamily: Fonts.display, fontSize: 26, color: c.text, marginTop: 4 },
    barNote: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: c.textDim, marginTop: 2 },
    barActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    barActionsNarrow: { flexDirection: 'column', alignItems: 'stretch' },
  });
