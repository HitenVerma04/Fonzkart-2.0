// The Admin app's launch animation, built on its icon: the artwork starts exactly where the splash screen showed it,
// a ring pulses out around it, and its three cards (chart, checklist, parcel) lift off and float out while the rest
// dims, then settle back into place as "Fonzkart Admin" rises in; then the screen fades. The cards are cut from the
// artwork itself (assets/intro/card-*.png), so they land exactly on their own spots. Transforms and opacity only.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useFestiveTheme } from '@fonzkart/api';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const ART = require('../assets/intro/art.png');
const BACKDROP = require('../assets/intro/intro-bg.png');
const SIZE = 240; // the splash screen's imageWidth: the intro picks up exactly where the splash leaves off
const SPLASH = '#0d4223'; // the splash screen's background colour
const SHOW = 2500;

// Where each card sits on the artwork (fractions of its side: left, top, right, bottom) and where it floats to (px).
const CARDS = [
  { src: require('../assets/intro/card-chart.png'), box: [0.012, 0.275, 0.302, 0.622], dx: -58, dy: -8, turn: '-6deg' },
  { src: require('../assets/intro/card-check.png'), box: [0.316, 0.084, 0.686, 0.345], dx: 0, dy: -62, turn: '0deg' },
  { src: require('../assets/intro/card-box.png'), box: [0.704, 0.275, 0.986, 0.618], dx: 58, dy: -8, turn: '6deg' },
] as const;

export function LaunchIntro() {
  useFestiveTheme(); // asked for already, so the home page opens in it
  const [done, setDone] = useState(false);
  const lift = useRef(new Animated.Value(0)).current; // 0 on the artwork → 1 floating out
  const pulse = useRef(new Animated.Value(0)).current;
  const intro = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(0)).current; // the exit: 0 → 1

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
    const native = { useNativeDriver: true };
    const ring = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), ...native }),
      Animated.timing(pulse, { toValue: 0, duration: 0, ...native }),
    ]));
    ring.start();
    Animated.timing(intro, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), ...native }).start();
    Animated.sequence([
      Animated.delay(250),
      Animated.spring(lift, { toValue: 1, friction: 6, tension: 60, ...native }),
      Animated.delay(650),
      Animated.timing(lift, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.cubic), ...native }),
    ]).start();
    const exit = setTimeout(() => {
      Animated.timing(out, { toValue: 1, duration: 420, easing: Easing.in(Easing.quad), ...native }).start(() => {
        ring.stop();
        setDone(true);
      });
    }, SHOW);
    return () => {
      clearTimeout(exit);
      ring.stop();
    };
  }, [intro, lift, out, pulse]);

  if (done) return null;

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, { opacity: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
      <Animated.Image source={BACKDROP} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: intro }]} />
      <Animated.View style={[styles.stage, { transform: [{ scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }]}>
        <Animated.View style={[styles.ring, {
          opacity: pulse.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.8, 0] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.55] }) }],
        }]} />
        <Animated.Image source={ART} style={[styles.art, { opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) }]} />
        {CARDS.map(({ src, box: [l, t, r, b], dx, dy, turn }, i) => (
          <Animated.Image key={i} source={src} style={[styles.card, {
            left: l * SIZE, top: t * SIZE, width: (r - l) * SIZE, height: (b - t) * SIZE,
            transform: [
              { translateX: lift.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
              { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
              { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) },
              { rotate: lift.interpolate({ inputRange: [0, 1], outputRange: ['0deg', turn] }) },
            ],
          }]} />
        ))}
        <Animated.View style={[styles.words, {
          opacity: intro.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }),
          transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
        }]}>
          <Text style={styles.brand}>Fonzkart</Text>
          <Text style={styles.app}>ADMIN</Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: SPLASH, alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  stage: { width: SIZE, height: SIZE },
  art: { width: SIZE, height: SIZE },
  ring: { position: 'absolute', left: -SIZE * 0.1, top: -SIZE * 0.1, width: SIZE * 1.2, height: SIZE * 1.2, borderRadius: SIZE * 0.6, borderWidth: 3, borderColor: '#4ade80' },
  card: { position: 'absolute' },
  words: { position: 'absolute', top: SIZE + 34, left: -80, width: SIZE + 160, alignItems: 'center' },
  brand: { color: '#ffffff', fontSize: 34, fontWeight: '800', letterSpacing: 0.5 },
  app: { color: '#86efac', fontSize: 14, fontWeight: '700', letterSpacing: 6, marginTop: 4 },
});
