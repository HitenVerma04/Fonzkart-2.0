// The Partner app's launch animation. First the doodle wall (src/launch/doodles.ts): every doodle at once over the
// whole screen, the small stories among them. Then, over it, the Fonzkart warehouse of src/launch/scene.ts seen from
// above, parcels on the conveyor and the forklift at work, one delivery partner riding out of a loading door and
// another riding home on the other road. Each launch looks a little different: the time of day, which door, the truck,
// and a fresh layout of the wall (launchVariant). After it the app's screens keep only a quieter, still wall.
//
// It lasts as long as the app takes to start: it ends as soon as the saved sign-in has been checked, after at least
// MIN_SHOW (so it can be seen) and at most MAX_SHOW (a slow network never holds it). The splash screen's icon hands
// over to it on the same paper colour. Only transforms and opacity animate, all on the native driver.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useFestiveTheme } from '@fonzkart/api';
import { usePartnerSession } from './session';
import { LiveScene } from './launch/LiveScene';
import { PAPER } from './launch/scene';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const SPLASH_ICON = require('../assets/splash-icon.png');
const WORDMARK = require('../../../brand/fonzkart_wordmark.png');
const SPLASH_SIZE = 240; // the splash screen's imageWidth
const WORDMARK_RATIO = 346 / 1408;

const MIN_SHOW = 1500;
const MAX_SHOW = 2800;
const ENTER = 650;
const EXIT = 320;

export function LaunchIntro() {
  useFestiveTheme(); // asked for already, so the home page opens in it
  const { session } = usePartnerSession();
  const ready = session.status !== 'loading';
  const { width, height } = useWindowDimensions();
  const [done, setDone] = useState(false);
  const started = useRef(Date.now());
  const leaving = useRef(false);
  const enter = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(exit, { toValue: 1, duration: EXIT, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => setDone(true));
  }, [exit]);

  useEffect(() => {
    let cancelled = false;
    // The intro is on screen behind the splash; hide the splash once it has drawn.
    requestAnimationFrame(() => requestAnimationFrame(() => void SplashScreen.hideAsync().catch(() => undefined)));
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then(reduce => {
      if (cancelled) return;
      if (reduce) setDone(true);
      else Animated.timing(enter, { toValue: 1, duration: ENTER, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
    return () => { cancelled = true; };
  }, [enter]);

  // Ends with the app's start: the sign-in checked (not before MIN_SHOW), or MAX_SHOW whatever happens.
  useEffect(() => {
    if (done) return;
    const elapsed = Date.now() - started.current;
    const timer = setTimeout(leave, ready ? Math.max(0, MIN_SHOW - elapsed) : Math.max(0, MAX_SHOW - elapsed));
    return () => clearTimeout(timer);
  }, [done, leave, ready]);

  const wordW = Math.min(170, width * 0.44);
  const wordBottom = Math.max(48, height * 0.08);
  // the wall leaves room for the wordmark card
  const clear = useMemo(() => [{ x: width / 2 - 130, y: height - wordBottom - 104, w: 260, h: 112 }], [height, width, wordBottom]);

  if (done) return null;

  // the wall first, then the warehouse settles in over it
  const wallStyle = { opacity: enter.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }) };
  const sceneOpacity = enter.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0, 1] });
  const sceneScale = enter.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.94, 0.94, 1] });
  const splashStyle = {
    opacity: enter.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 0, 0] }),
    transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }],
  };

  return (
    <Animated.View pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.root, {
        opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
      }]}>
      <Animated.View style={[StyleSheet.absoluteFill, wallStyle]}>
        <LiveScene width={width} height={height} duration={MAX_SHOW} clear={clear} sceneOpacity={sceneOpacity} sceneScale={sceneScale} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: sceneOpacity }]}>
        <View style={[styles.words, { bottom: wordBottom }]}>
          <View style={styles.wordsCard}>
            <Image source={WORDMARK} style={{ width: wordW, height: wordW * WORDMARK_RATIO }} resizeMode="contain" />
            <Text style={styles.app}>PARTNER</Text>
          </View>
        </View>
      </Animated.View>

      {/* The splash icon, where the splash screen left it, gives way to the scene. */}
      <Animated.Image source={SPLASH_ICON} style={[styles.splash, splashStyle]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: PAPER, alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  words: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  wordsCard: {
    alignItems: 'center', backgroundColor: PAPER, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 18,
    borderWidth: 1, borderColor: '#e3eae6',
  },
  app: { color: '#16a34a', fontSize: 12, fontWeight: '800', letterSpacing: 6, marginTop: 6 },
  splash: { position: 'absolute', width: SPLASH_SIZE, height: SPLASH_SIZE },
});
