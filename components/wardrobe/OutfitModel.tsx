import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronIcon, ShuffleIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { ProductImage } from '@/components/ProductImage';
import { Button } from '@/components/ui/Button';
import { Mannequin, type Zone } from '@/components/wardrobe/Mannequin';
import type { Product } from '@/constants/catalog';
import { categoryFor } from '@/constants/catalog/categories';
import { describeMoneyTotal, sumMoney } from '@/constants/money';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/** The model's five parts, in the order the cards are read: head to toe. */
const ZONES: { key: Zone; label: string }[] = [
  { key: 'layer', label: 'outer layer' },
  { key: 'top', label: 'top or dress' },
  { key: 'bottom', label: 'bottoms' },
  { key: 'shoes', label: 'shoes' },
  { key: 'extras', label: 'extras' },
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
 * A wardrobe, tried on: a plain figure coloured in where it's wearing
 * something, and beside it one row per piece it's wearing (head to toe), with
 * arrows to try the next piece of that kind. "Shuffle" picks a new outfit.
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
  };

  // Only the parts that have something on them; a dress covers the legs.
  const parts = ZONES.filter(({ key }) => !(key === 'bottom' && dress) && !!pieceIn(key));
  const showing = parts.map(({ key }) => pieceIn(key)!);
  const total = sumMoney(showing);
  const canShuffle = ZONES.some(({ key }) => groups[key].length > 1);
  const worn = { layer: !!pieceIn('layer'), top: !!top, bottom: !!pieceIn('bottom'), shoes: !!pieceIn('shoes'), extras: !!pieceIn('extras') };

  const figureW = wide ? Math.min(220, Math.max(180, Math.round(width * 0.18))) : 120;

  return (
    <View>
      <View style={[s.row, !wide && s.rowNarrow]}>
        <View style={[s.stage, wide ? s.stageWide : s.stageNarrow]}>
          <Mannequin width={figureW} worn={worn} dress={dress} />
        </View>
        <View style={[s.list, wide && s.listWide]}>
          {parts.map(({ key, label }) => {
            const piece = pieceIn(key)!;
            const n = groups[key].length;
            return (
              <PieceRow
                key={key}
                label={n > 1 ? `${label} · ${(picks[key] % n) + 1} of ${n}` : label}
                piece={piece}
                many={n > 1}
                saved={onSave ? savedIds?.has(piece.id) : undefined}
                onOpen={onOpen}
                onSave={onSave}
                onStep={(by) => step(key, by)}
              />
            );
          })}
        </View>
      </View>

      <View style={[s.bar, !wide && s.barNarrow]}>
        <View style={s.barWords}>
          <Text style={s.barLabel} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            this outfit · {showing.length} {showing.length === 1 ? 'piece' : 'pieces'}
          </Text>
          <Text style={s.barTotal}>{describeMoneyTotal(total)}</Text>
          <Text style={s.barNote}>{priceNote}</Text>
        </View>
        <View style={[s.barActions, !wide && s.barActionsNarrow]}>
          {canShuffle && (
            <Button
              label="shuffle"
              onPress={shuffle}
              variant="outline"
              full={!wide}
              icon={(color) => <ShuffleIcon size={18} color={color} weight={2} />}
              accessibilityHint="picks a different piece for each part of the outfit"
            />
          )}
          {actions}
        </View>
      </View>
    </View>
  );
}

/** One piece the model is wearing: its photo, what it is, and arrows to try the next. */
function PieceRow({
  label,
  piece,
  many,
  saved,
  onOpen,
  onSave,
  onStep,
}: {
  label: string;
  piece: Product;
  many: boolean;
  saved?: boolean;
  onOpen: (piece: Product) => void;
  onSave?: (piece: Product) => void;
  onStep: (by: number) => void;
}) {
  const s = useThemedStyles(makeStyles);
  return (
    // The row opens the piece; the arrows and the hanger sit beside it as
    // siblings — on the web a button can't hold another button.
    <View style={s.piece}>
      <Pressable
        onPress={() => onOpen(piece)}
        accessibilityRole="link"
        accessibilityLabel={`${label}: ${piece.title}, ${piece.brand}${piece.price ? `, ${piece.price}` : ''}`}
        accessibilityHint="opens the piece"
        style={s.pieceMain}>
        <ProductImage listing={piece} style={s.photo} radius={8} iconSize={18} recyclingKey={piece.id} />
        <View style={s.words}>
          <Text style={s.slot} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {label}
          </Text>
          <Text style={s.title} numberOfLines={1}>
            {piece.title}
          </Text>
          <Text style={[s.price, !piece.price && s.priceUnknown]}>{piece.price ?? 'price not confirmed'}</Text>
        </View>
      </Pressable>
      <View style={s.controls}>
        {onSave && (
          <Round label={saved ? `${piece.title}, in your wardrobes, tap to change` : `add ${piece.title} to wardrobe`} onPress={() => onSave(piece)}>
            <WardrobeIcon size={17} color={Brand.red} filled={saved} />
          </Round>
        )}
        {many && (
          <>
            <Round label="previous" onPress={() => onStep(-1)}>
              <ChevronIcon direction="left" size={15} color={Brand.red} weight={2.2} />
            </Round>
            <Round label="next" onPress={() => onStep(1)}>
              <ChevronIcon direction="right" size={15} color={Brand.red} weight={2.2} />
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
    row: { flexDirection: 'row', alignItems: 'center', gap: 32 },
    rowNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },

    stage: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderRadius: 20 },
    stageWide: { paddingHorizontal: 32, paddingVertical: 24 },
    stageNarrow: { paddingVertical: 16 },

    list: { gap: 8 },
    listWide: { flex: 1, maxWidth: 620 },
    piece: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 14, paddingRight: 10 },
    pieceMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 8, ...web({ cursor: 'pointer' }) },
    photo: { width: 56, height: 70, backgroundColor: c.bgSunk },
    words: { flex: 1, minWidth: 0 },
    slot: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.6, color: Brand.red, textTransform: 'uppercase' },
    title: { fontFamily: Fonts.sansBold, fontSize: 14, color: c.text, marginTop: 3 },
    price: { fontFamily: Fonts.display, fontSize: 14.5, color: c.text, marginTop: 3 },
    priceUnknown: { fontFamily: Fonts.sansMedium, fontSize: 12, color: c.textFaint },
    controls: { flexDirection: 'row', gap: 6 },
    round: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderWidth: 1.5, borderColor: Brand.red, ...web({ cursor: 'pointer' }) },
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
