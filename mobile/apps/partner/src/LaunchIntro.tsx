// The Partner app's launch animation, built on its icon: the scooter rider starts exactly where the splash screen
// showed it, then rides on the spot (road dashes stream under it, speed lines whoosh behind, it leans back and bobs
// like an idling engine) while "Fonzkart Partner" rises in, and finally rides off to the right as the screen fades.
// Only transforms and opacity animate, all on the native driver.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const ART = require('../assets/intro/art.png');
const BACKDROP = require('../assets/intro/intro-bg.png');
const SIZE = 240; // the splash screen's imageWidth: the intro picks up exactly where the splash leaves off
const SPLASH = '#0d4223'; // the splash screen's background colour
const SHOW = 2300; // ms before riding off
const DASH = 60; // road dash spacing

export function LaunchIntro() {
  const { width } = useWindowDimensions();
  const [done, setDone] = useState(false);
  const clock = useRef(new Animated.Value(0)).current; // 0 → 1 over and over: road and speed lines
  const bob = useRef(new Animated.Value(0)).current;
  const lean = useRef(new Animated.Value(0)).current; // -1 leaning back, 0 upright, 1 forward
  const ride = useRef(new Animated.Value(0)).current; // 0 centre → 1 gone to the right
  const intro = useRef(new Animated.Value(0)).current; // backdrop, road and words coming in
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
    const native = { useNativeDriver: true };
    const loops = [
      Animated.loop(Animated.timing(clock, { toValue: 1, duration: 480, easing: Easing.linear, ...native })),
      Animated.loop(Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 240, easing: Easing.inOut(Easing.quad), ...native }),
        Animated.timing(bob, { toValue: 0, duration: 240, easing: Easing.inOut(Easing.quad), ...native }),
      ])),
    ];
    loops.forEach(l => l.start());
    Animated.timing(lean, { toValue: -1, duration: 320, easing: Easing.out(Easing.quad), ...native }).start();
    Animated.timing(intro, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), ...native }).start();
    const exit = setTimeout(() => {
      Animated.parallel([
        Animated.timing(lean, { toValue: 1, duration: 220, ...native }),
        Animated.timing(ride, { toValue: 1, duration: 560, easing: Easing.in(Easing.cubic), ...native }),
        Animated.timing(fade, { toValue: 0, duration: 380, delay: 320, ...native }),
      ]).start(() => {
        loops.forEach(l => l.stop());
        setDone(true);
      });
    }, SHOW);
    return () => {
      clearTimeout(exit);
      loops.forEach(l => l.stop());
    };
  }, [bob, clock, fade, intro, lean, ride]);

  if (done) return null;

  const words = {
    opacity: intro.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }),
    transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
  };
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]}>
      <Animated.Image source={BACKDROP} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: intro }]} />
      <View style={styles.stage}>
        {/* speed lines behind the scooter */}
        {[0, 1, 2].map(i => (
          <Animated.View key={i} style={[styles.speed, {
            top: SIZE * (0.58 + i * 0.09), left: -SIZE * 0.12 - i * 14, width: 70 - i * 14,
            opacity: Animated.multiply(intro, clock.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [0, 1, 1, 0] })),
            transform: [{ translateX: clock.interpolate({ inputRange: [0, 1], outputRange: [24 - i * 6, -70 - i * 10] }) }],
          }]} />
        ))}
        <Animated.Image source={ART} style={[styles.art, {
          transform: [
            { translateX: ride.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) },
            { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
            { rotate: lean.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-4deg', '0deg', '5deg'] }) },
          ],
        }]} />
        {/* the road */}
        <Animated.View style={[styles.road, { opacity: intro }]}>
          <Animated.View style={[styles.dashes, { transform: [{ translateX: clock.interpolate({ inputRange: [0, 1], outputRange: [0, -DASH] }) }] }]}>
            {Array.from({ length: 9 }, (_, i) => <View key={i} style={styles.dash} />)}
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.words, words]}>
          <Text style={styles.brand}>Fonzkart</Text>
          <Text style={styles.app}>PARTNER</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: SPLASH, alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  stage: { width: SIZE, height: SIZE },
  art: { width: SIZE, height: SIZE },
  speed: { position: 'absolute', height: 9, borderRadius: 5, backgroundColor: '#86efac' },
  road: { position: 'absolute', top: SIZE + 14, left: -SIZE * 0.2, width: SIZE * 1.4, height: 8, overflow: 'hidden', borderRadius: 4 },
  dashes: { flexDirection: 'row', width: DASH * 9 },
  dash: { width: DASH - 24, height: 8, marginRight: 24, borderRadius: 4, backgroundColor: 'rgba(187,247,208,0.55)' },
  words: { position: 'absolute', top: SIZE + 40, left: -80, width: SIZE + 160, alignItems: 'center' },
  brand: { color: '#ffffff', fontSize: 34, fontWeight: '800', letterSpacing: 0.5 },
  app: { color: '#86efac', fontSize: 14, fontWeight: '700', letterSpacing: 6, marginTop: 4 },
});
