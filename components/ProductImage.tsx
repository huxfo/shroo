import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { RefreshIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { reportError } from '@/constants/errorReporting';
import type { Icon } from '@/constants/catalog';
import { shopifySized } from '@/constants/imageProxy';
import { useReducedMotion } from '@/hooks/useReducedMotion';

type Imageable = { image: string; tileColor?: string; icon: Icon };

/** Just the host, for a non-sensitive error breadcrumb. */
function hostOf(url: string): string {
  const m = /^https?:\/\/([^/]+)/i.exec(url);
  return m ? m[1] : 'local';
}

/**
 * Product / poster photo.
 *
 * Uses `expo-image` for: a persistent memory+disk cache (re-shows instantly on
 * scroll / revisit), automatic downsampling to the display size (a low-end phone
 * never decodes a full 800px JPEG for a 180px tile), and a `recyclingKey` so a
 * recycled list row swaps its picture without flashing the previous one.
 *
 * Fallback: a hanger sits behind on a neutral swatch, so the layout
 * never collapses while loading or on failure. With `retryable`, a labelled
 * retry control appears on error — one tap re-fetches. It's off by default
 * because most photos sit inside something tappable (a product tile, a
 * wardrobe row), and on the web that would put a <button> inside a <button>;
 * there the hanger alone stands in. The crossfade is skipped under
 * reduce-motion.
 */
export function ProductImage({
  listing,
  style,
  iconSize = 30,
  radius = 0,
  recyclingKey,
  priority = 'normal',
  contentFit = 'cover',
  onAspectRatio,
  retryable = false,
  alt,
  maxWidth = 640,
}: {
  listing: Imageable;
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
  radius?: number;
  /** Changes when a recycled view is reused for a different item. */
  recyclingKey?: string;
  priority?: 'low' | 'normal' | 'high';
  /** 'contain' shows the whole photo, never cropped. */
  contentFit?: 'cover' | 'contain';
  /** Called with the photo's natural height ÷ width once it has loaded. */
  onAspectRatio?: (heightOverWidth: number) => void;
  /** Show a tap-to-retry control on error. Only where the photo isn't itself inside a button. */
  retryable?: boolean;
  /**
   * What the photo shows, for screen readers and search engines. Only where
   * the photo stands alone (a product page's gallery); inside a tile or row
   * that already has its own label, leave it out so it isn't read twice.
   */
  alt?: string;
  /** Widest the photo is ever drawn, in px — shops on Shopify then send a smaller file. */
  maxWidth?: number;
}) {
  const reducedMotion = useReducedMotion();
  const [errored, setErrored] = useState(false);
  const [attempt, setAttempt] = useState(0);

  return (
    <View style={[styles.wrap, { borderRadius: radius }, style]}>
      {/* Behind every photo: a plain hanger, so a slow or missing picture is a quiet placeholder rather than a hole. */}
      <WardrobeIcon size={iconSize} color="rgba(30,27,24,0.16)" />

      {!errored && (
        <Image
          key={attempt}
          source={{ uri: shopifySized(listing.image, maxWidth) }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          cachePolicy="memory-disk"
          priority={priority}
          recyclingKey={recyclingKey ?? listing.image}
          transition={reducedMotion ? 0 : 140}
          accessibilityElementsHidden={!alt}
          importantForAccessibility={alt ? 'yes' : 'no'}
          // `expo-image`'s web renderer doesn't honour
          // `accessibilityElementsHidden`/`importantForAccessibility` on web
          // at all — confirmed by reading `ExpoImage.web.tsx`/`ImageWrapper`
          // directly: the real rendered `<img>` (not the placeholder) does
          // `alt={accessibilityLabel}` with no fallback to the `alt` prop —
          // only the placeholder path falls back from `accessibilityLabel`
          // to `alt`. Passing `alt=""` alone ships an `<img>` with no `alt`
          // attribute at all on web for the image anyone actually sees,
          // which some screen readers fall back to announcing the file URL
          // for. `accessibilityLabel=""` is what actually reaches the HTML
          // `alt` attribute on both code paths; `alt=""` stays alongside it
          // for the placeholder path and as the standard web-only prop name,
          // in case a future expo-image release fixes the fallback and
          // starts preferring it. Harmless on native either way: this view
          // is already fully excluded from the accessibility tree by the
          // props above, regardless of what its label would have been.
          accessibilityLabel={alt ?? ''}
          alt={alt ?? ''}
          onLoad={(e) => {
            const { width, height } = e.source ?? {};
            if (onAspectRatio && width > 0 && height > 0) onAspectRatio(height / width);
          }}
          onError={(e) => {
            setErrored(true);
            // A shop taking a photo down is expected, not an app fault — a
            // warning-level breadcrumb, never a user-facing message; the
            // icon-behind fallback (and retry, where offered) handle it.
            reportError(e?.error ?? 'image load failed', {
              scope: 'image',
              severity: 'warning',
              detail: { attempt, host: hostOf(listing.image) },
            });
          }}
        />
      )}

      {errored && retryable && (
        <Pressable
          style={styles.retry}
          hitSlop={10}
          onPress={() => {
            setErrored(false);
            setAttempt((a) => a + 1);
          }}
          accessibilityRole="button"
          accessibilityLabel="image didn't load, tap to retry">
          <RefreshIcon size={Math.round(iconSize * 0.7)} color="rgba(30,27,24,0.42)" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#EAE6DE' },
  retry: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
