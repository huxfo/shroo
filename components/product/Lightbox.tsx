import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { GUTTER, WordLink, Words } from '@/components/grid/Grid';
import { shopifySized } from '@/constants/imageProxy';
import { web } from '@/constants/motion';
import type { Palette } from '@/constants/theme';
import { useThemedStyles } from '@/contexts/ThemeContext';

/**
 * A piece's photos full screen and uncropped, on white. "close", Esc or a
 * click on the photo shuts it; "next" and "back", or the arrow keys, turn
 * the photos.
 */
export function Lightbox({
  open,
  onClose,
  title,
  photos,
  index,
  onIndex,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  photos: string[];
  index: number;
  onIndex: (i: number) => void;
}) {
  const s = useThemedStyles(makeStyles);
  const many = photos.length > 1;
  useEffect(() => {
    if (Platform.OS !== 'web' || !open || !many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onIndex((index + 1) % photos.length);
      if (e.key === 'ArrowLeft') onIndex((index - 1 + photos.length) % photos.length);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, many, index, onIndex, photos.length]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.screen} accessibilityViewIsModal>
        <Pressable style={s.stage} onPress={onClose} accessibilityRole="button" accessibilityLabel="close the photo">
          <Image key={photos[index]} source={{ uri: shopifySized(photos[index], 1600) }} style={s.fill} contentFit="contain" transition={160} accessibilityLabel={`${title}, photo ${index + 1} of ${photos.length}`} />
        </Pressable>
        <View style={s.words}>
          <Words>{`${index + 1} of ${photos.length}`}</Words>
          {many && (
            <WordLink role="button" bold tall label="previous photo" onPress={() => onIndex((index - 1 + photos.length) % photos.length)}>
              back
            </WordLink>
          )}
          {many && (
            <WordLink role="button" bold tall label="next photo" onPress={() => onIndex((index + 1) % photos.length)}>
              next
            </WordLink>
          )}
          <WordLink role="button" bold tall onPress={onClose}>
            close
          </WordLink>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg, padding: GUTTER, paddingBottom: 10 },
    stage: { flex: 1, ...web({ cursor: 'zoom-out' }) },
    fill: { width: '100%', height: '100%' },
    words: { flexDirection: 'row', alignItems: 'center', gap: GUTTER * 2, borderTopWidth: 2, borderTopColor: c.text, marginTop: GUTTER },
  });
