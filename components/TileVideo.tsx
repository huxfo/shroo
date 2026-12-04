import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { reportError } from '@/constants/errorReporting';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const PREVIEW_SECONDS = 5;

/**
 * Silent looping preview of the first ~5s of a clip. Only mounted for the one
 * creator tile currently in view, so at most one video downloads/decodes at a
 * time. Nothing shows until the player is `readyToPlay` (the poster image behind
 * covers the gap); on failure it renders nothing and the poster stays. On
 * unmount the player is paused and released so no buffering continues off-screen.
 */
export function TileVideo({ url }: { url: string }) {
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const player = useVideoPlayer(reducedMotion ? null : url, (p) => {
    p.loop = true;
    p.muted = true;
    p.timeUpdateEventInterval = 1;
  });

  useEffect(() => {
    if (!player) return;
    const subs = [
      player.addListener('statusChange', ({ status, error }) => {
        if (status === 'readyToPlay') {
          setReady(true);
          try {
            player.play();
          } catch {
            /* released */
          }
        } else if (status === 'error' || error) {
          setFailed(true);
          // The poster image stays visible, so this is a silent breadcrumb —
          // a failed autoplaying preview isn't worth interrupting a scroll.
          reportError(error ?? 'video preview failed', { scope: 'video', detail: { kind: 'tile-preview' } });
        }
      }),
      player.addListener('timeUpdate', ({ currentTime }) => {
        if (currentTime >= PREVIEW_SECONDS) {
          try {
            player.currentTime = 0;
          } catch {
            /* released */
          }
        }
      }),
    ];
    return () => {
      subs.forEach((sub) => sub.remove());
      try {
        player.pause();
      } catch {
        /* already released */
      }
    };
  }, [player]);

  // Reduced motion: no autoplay preview — the poster image behind stays.
  if (reducedMotion || failed) return null;

  return (
    <VideoView
      style={[StyleSheet.absoluteFill, ready ? undefined : styles.hidden]}
      player={player}
      nativeControls={false}
      contentFit="cover"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

const styles = StyleSheet.create({ hidden: { opacity: 0 } });
