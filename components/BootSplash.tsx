import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet } from 'react-native';

const BADGE = require('../assets/images/shroo-logo.png');

export function BootSplash({ onDone }: { onDone: () => void }) {
  const [visible, setVisible] = useState(true);
  const [scale] = useState(() => new Animated.Value(1));
  const [opacity] = useState(() => new Animated.Value(1));
  const [fadeOut] = useState(() => new Animated.Value(1));
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let cancelled = false;
    let done = false;

    const finish = () => {
      if (cancelled || done) return;
      done = true;
      setVisible(false);
      onDone();
    };

    // Failsafe: whatever happens with the animation or the reduce-motion query,
    // the app must never get stuck on the splash.
    const failsafe = setTimeout(finish, 4000);

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled) return;
        if (reduced) {
          // No entrance/exit animation — hold the mark briefly, then hand off.
          const t = setTimeout(finish, 650);
          return () => clearTimeout(t);
        }
        scale.setValue(0.86);
        opacity.setValue(0);
        Animated.sequence([
          Animated.parallel([
            Animated.spring(scale, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 1, duration: 380, useNativeDriver: true }),
          ]),
          Animated.delay(720),
          Animated.timing(fadeOut, { toValue: 0, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]).start(finish);
      });

    return () => {
      cancelled = true;
      clearTimeout(failsafe);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible) return null;

  return (
    <Animated.View
      style={[styles.overlay, { opacity: fadeOut }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.square, { transform: [{ scale }], opacity }]}>
        <Image source={BADGE} style={styles.logo} resizeMode="cover" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: '#BB262B', alignItems: 'center', justifyContent: 'center', zIndex: 10, overflow: 'hidden' },
  square: {
    width: 168,
    height: 168,
    borderRadius: 38,
    overflow: 'hidden',
    shadowColor: '#1E1B18',
    shadowOpacity: 0.28,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  logo: { width: 168, height: 168 },
});
