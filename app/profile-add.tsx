import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckIcon, PlayIcon, PlusIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { ProductImage } from '@/components/ProductImage';
import { Button } from '@/components/ui/Button';
import { SheetPage, useClose } from '@/components/ui/SheetPage';
import { TextField } from '@/components/ui/TextField';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useProfile } from '@/contexts/ProfileContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe, type WardrobeItem } from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Post a piece you own: pick it from your wardrobe, say a word about it if
 * you like, post. Two numbered steps and one button — and on a wide screen
 * a preview beside them, so what's about to go on your profile is in front
 * of you before you press anything.
 */
export default function ProfileAddScreen() {
  const router = useRouter();
  const close = useClose();
  const wide = useIsWideWeb();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { items } = useWardrobe();
  const { addPost, hasPosted } = useProfile();

  const [picked, setPicked] = useState<WardrobeItem | null>(null);
  const [note, setNote] = useState('');
  const [video, setVideo] = useState<string | undefined>();

  const pickVideo = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 0.7 });
      if (!res.canceled && res.assets[0]) setVideo(res.assets[0].uri);
    } catch {
      /* picker unavailable */
    }
  };

  const post = () => {
    if (!picked) return;
    addPost(
      {
        sourceId: picked.id,
        image: picked.image,
        video,
        tileColor: picked.tileColor,
        icon: picked.icon,
        title: picked.title,
        brand: picked.brand,
        price: picked.price,
        priceMinor: picked.priceMinor,
        currency: picked.currency,
        productUrl: picked.productUrl,
        storeId: picked.storeId,
      },
      note.trim(),
    );
    close();
  };

  if (items.length === 0) {
    return (
      <SheetPage kicker="your profile" title="post a piece" width={980}>
        <Reveal style={s.empty}>
          <View style={s.emptyDisc}>
            <WardrobeIcon size={30} color={Brand.red} />
          </View>
          <Text style={s.emptyTitle} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            nothing to post yet
          </Text>
          <Text style={s.emptyText}>save a few things to your wardrobe first, then come back and post the ones you actually bought.</Text>
          <Button label="go to the shop" onPress={() => router.replace('/shop/all')} arrow role="link" style={s.emptyGo} />
        </Reveal>
      </SheetPage>
    );
  }

  const postButton = (
    <Button
      label="post it"
      onPress={post}
      disabled={!picked}
      size="lg"
      full
      icon={(color) => <CheckIcon size={18} color={color} weight={2.4} />}
      accessibilityLabel="post it"
      accessibilityHint={picked ? undefined : 'pick a piece first'}
    />
  );

  const steps = (
    <View style={s.steps}>
      <Reveal style={s.card}>
        <Step s={s} n={1} title="pick something from your wardrobe" done={!!picked} />
        <View style={s.grid}>
          {items.map((item) => {
            const active = picked?.id === item.id;
            const already = hasPosted(item.id);
            return (
              <Pressable
                key={item.id}
                disabled={already}
                onPress={() => setPicked(active ? null : item)}
                accessible
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled: already }}
                accessibilityLabel={`${item.brand}, ${item.title}${already ? ', already posted' : ''}`}
                style={({ hovered, pressed }) => [
                  s.pick,
                  wide ? s.pickWide : s.pickPhone,
                  transition('transform, border-color, box-shadow', Dur.base, Ease.out),
                  hovered && !already && !active && s.pickHover,
                  pressed && s.pickPressed,
                  active && s.pickOn,
                  already && s.pickDim,
                ]}>
                <ProductImage listing={item} style={s.pickImg} iconSize={22} />
                {active && (
                  <View style={s.tick}>
                    <CheckIcon size={14} color={c.onPrimary} weight={2.8} />
                  </View>
                )}
                {already && (
                  <Text style={s.already} importantForAccessibility="no" maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    posted
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </Reveal>

      <Reveal delay={90} style={s.card}>
        <Step s={s} n={2} title="say something about it" optional />
        <TextField
          tall
          label="add a note (optional)"
          labelId="add-note-label"
          value={note}
          onChangeText={setNote}
          placeholder="got it in the sale · runs big · wear it weekly"
          maxLength={120}
          accessibilityLabel="note about this piece"
          hint={`${note.length} of 120`}
        />
        <Pressable
          onPress={pickVideo}
          accessibilityRole="button"
          accessibilityLabel={video ? 'outfit video added, tap to change' : 'add an outfit video, optional'}
          style={({ hovered, pressed }) => [s.video, transition('border-color, background-color', Dur.base), (hovered || pressed) && s.videoHover, !!video && s.videoOn]}>
          <View style={[s.videoDisc, !!video && s.videoDiscOn]}>
            {video ? <CheckIcon size={16} color={c.onPrimary} weight={2.6} /> : <PlayIcon size={16} color={Brand.red} />}
          </View>
          <Text style={s.videoText}>{video ? 'outfit video added, tap to change' : 'add an outfit video (optional)'}</Text>
          {!video && <PlusIcon size={18} color={Brand.red} weight={2.2} />}
        </Pressable>
      </Reveal>

      {!wide && postButton}
    </View>
  );

  return (
    <SheetPage kicker="your profile" title="post a piece" intro="the things you actually bought and wear, picked from what you’ve saved.">
      {wide ? (
        <View style={s.columns}>
          {steps}
          <View style={[s.aside, web({ position: 'sticky', top: 96 })]}>
            <View style={s.card}>
              <Text style={s.label} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                how it will look
              </Text>
              <View style={s.preview}>
                {picked ? (
                  <ProductImage key={picked.id} listing={picked} style={s.previewImg} iconSize={40} contentFit="cover" />
                ) : (
                  <View style={[s.previewImg, s.previewBlank]}>
                    <WardrobeIcon size={40} color={c.lineStrong} />
                    <Text style={s.previewHint}>pick a piece and it shows up here</Text>
                  </View>
                )}
              </View>
              {picked && (
                <View style={s.previewWords}>
                  <Text style={s.previewBrand} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {picked.brand}
                  </Text>
                  <Text style={s.previewTitle} numberOfLines={2}>
                    {picked.title}
                  </Text>
                  {!!note.trim() && <Text style={s.previewNote}>“{note.trim()}”</Text>}
                </View>
              )}
              {postButton}
            </View>
          </View>
        </View>
      ) : (
        steps
      )}
    </SheetPage>
  );
}

/** A step's heading: its number in a red disc (a tick once it's done) and what to do. */
function Step({ s, n, title, done = false, optional = false }: { s: ReturnType<typeof makeStyles>; n: number; title: string; done?: boolean; optional?: boolean }) {
  return (
    <View style={s.step}>
      <View style={[s.stepDisc, transition('background-color', Dur.base), done && s.stepDiscDone]}>
        {done ? (
          <CheckIcon size={15} color={Brand.offWhite} weight={2.8} />
        ) : (
          <Text style={s.stepN} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {n}
          </Text>
        )}
      </View>
      <Text style={s.stepTitle} accessibilityRole="header" maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
        {title}
      </Text>
      {optional && (
        <Text style={s.stepOptional} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          optional
        </Text>
      )}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 32, marginTop: 36 },
    steps: { flex: 1, gap: 20, marginTop: 0 },
    aside: { width: 360 },
    card: { gap: 20, backgroundColor: c.card, borderRadius: 22, padding: 24, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    label: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.8, textTransform: 'uppercase', color: Brand.red },

    step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stepDisc: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
    stepDiscDone: { backgroundColor: Brand.red },
    stepN: { fontFamily: Fonts.display, fontSize: TextSize.small, color: Brand.red },
    stepTitle: { flex: 1, fontFamily: Fonts.display, fontSize: TextSize.small, color: c.text },
    stepOptional: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: c.textFaint },

    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    pick: { borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', backgroundColor: c.bgSunk, ...web({ cursor: 'pointer' }) },
    pickWide: { width: 132, height: 176 },
    pickPhone: { width: '30.6%', aspectRatio: 3 / 4 },
    pickHover: { transform: [{ translateY: -3 }], boxShadow: '0 12px 26px rgba(30,27,24,0.14)' },
    pickPressed: { transform: [{ scale: 0.97 }] },
    pickOn: { borderColor: Brand.red, boxShadow: '0 10px 26px rgba(187,38,43,0.22)' },
    pickDim: { opacity: 0.4, ...web({ cursor: 'default' }) },
    pickImg: { width: '100%', height: '100%' },
    tick: { position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.red },
    already: {
      position: 'absolute',
      left: 6,
      bottom: 6,
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      color: c.text,
      backgroundColor: c.card,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
      overflow: 'hidden',
    },

    video: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, paddingVertical: 8, paddingLeft: 8, paddingRight: 18, ...web({ cursor: 'pointer' }) },
    videoHover: { borderColor: Brand.red },
    videoOn: { borderColor: Brand.red, backgroundColor: c.accentSoft },
    videoDisc: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
    videoDiscOn: { backgroundColor: Brand.red },
    videoText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },

    preview: { borderRadius: 16, overflow: 'hidden', backgroundColor: c.bgSunk },
    previewImg: { width: '100%', aspectRatio: 5 / 6 },
    previewBlank: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
    previewHint: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, textAlign: 'center' },
    previewWords: { gap: 3 },
    previewBrand: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: c.textDim },
    previewTitle: { fontFamily: Fonts.display, fontSize: TextSize.small, lineHeight: 18, color: c.text },
    previewNote: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: c.textDim, marginTop: 6 },

    empty: { alignItems: 'center', marginTop: 40, backgroundColor: c.card, borderRadius: 22, paddingVertical: 56, paddingHorizontal: 28, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    emptyDisc: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
    emptyTitle: { fontFamily: Fonts.logo, fontSize: TextSize.medium, color: c.text, marginTop: 20, textAlign: 'center' },
    emptyText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textDim, textAlign: 'center', maxWidth: 440, marginTop: 10 },
    emptyGo: { marginTop: 24 },
  });
