import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { reportError } from '@/constants/errorReporting';
import { useReducedMotion } from '@/hooks/useReducedMotion';

// A dancer in a slip dress under a neon tube, moving through violet haze —
// Mixkit clip 39881 (free for commercial use, no credit required), 720p,
// bundled with the site so it plays from Shroo's own domain.
const CLIP = require('@/assets/video/shroo-loop.mp4');
const POSTER = require('@/assets/video/shroo-loop-poster.jpg');

/**
 * A short fashion film playing on repeat, silent, filling whatever it's put
 * in (absolutely positioned — the parent sets the size). It makes the home
 * page feel alive without asking anything of anyone: no sound, no controls,
 * no taps. The poster frame shows until the clip is ready, if it fails, and
 * always for anyone who has asked their device to reduce motion.
 */
export function LoopVideo() {
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useVideoPlayer(reducedMotion ? null : CLIP, (p) => {
    p.loop = true;
    p.muted = true;
  });

  useEffect(() => {
    if (!player) return;
    const sub = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'readyToPlay') {
        setReady(true);
        try {
          player.play();
        } catch {
          /* released */
        }
      } else if (status === 'error' || error) {
        setFailed(true);
        reportError(error ?? 'loop video failed', { scope: 'video', detail: { kind: 'home-loop' } });
      }
    });
    return () => {
      sub.remove();
      try {
        player.pause();
      } catch {
        /* already released */
      }
    };
  }, [player]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Image source={POSTER} style={StyleSheet.absoluteFill} contentFit="cover" />
      {!reducedMotion && !failed && (
        <VideoView
          style={[styles.fill, !ready && styles.hidden]}
          player={player}
          nativeControls={false}
          contentFit="cover"
          pointerEvents="none"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Explicit width/height rather than left/right insets: on the web the
  // <video> otherwise keeps its own 1280px width and leaves a seam on a wide screen.
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  hidden: { opacity: 0 },
});
