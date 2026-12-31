// The launch animation, played once per app start over the first screen. Behind it lies a green circuit board, drawn
// dimmed so the dial leads: grooves engraved in the board run from the edges to a ring round the logo, where five
// sockets sit, and pairs of data pulses run along them, one each way (./launch/circuit.ts, ./launch/CircuitBoard.tsx).
// A festive theme tints the board in its colour. In the Winter theme the aurora ripples over the board, frost grows in
// from the corners, snow falls and banks up along the bottom (./launch/WinterLaunch.tsx), and snow lies on the letters. At
// New Year fireworks open over the dial and the city rises along the bottom (./launch/NewYearLaunch.tsx). The
// Fonzkart cart appears and the FONZKART lettering is unveiled under it (./launch/Wordmark.tsx), while Fonzkart's
// services (Sell, Buy, Repair, Screen Guard, Refurbish) turn round the upright ring like a precision dial: small
// round icons snap from socket to socket, smearing as they surge. Each stop is one service's moment: it pops forward,
// large and glowing, with a pulse ring, the others dim, and its name appears under the logo. When the app has loaded,
// the board fades away and each icon flies to its real button with a trail of stardust, landing with a ripple: Sell,
// Buy and Repair on the tab bar (Refurbish with Buy), Screen Guard on its card further down home.
//
// Smoothness rules, as this is the app's first impression: only transforms and opacity animate (never width, zIndex or
// shadows, which redo layout or repainting every frame); two clocks drive everything that loops (`angle` the board's
// light, `spin` the dial); the copper is one still drawing; the home screen's drawings wait (launchCovering); and
// nothing starts until the first screen has been mounted.
import { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { useIsFetching } from '@tanstack/react-query';
import { useColors, useTheme } from '@fonzkart/ui';
import { festiveGreeting, useDesign } from './design';
import { buildBoard } from './launch/circuit';
import { CircuitBoard } from './launch/CircuitBoard';
import { NewYearLaunch } from './launch/NewYearLaunch';
import { WinterLaunch } from './launch/WinterLaunch';
import { Wordmark, wordmarkHeight } from './launch/Wordmark';
import { ServiceGlyph, type ServiceGlyphName } from './launchGlyphs';
import { launchCovering, measureLaunchTarget } from './launchTargets';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const CART = require('../../../brand/fonzkart_cart_icon.png');
const CART_RATIO = 722 / 585; // the cart's width / height

// In the order the dial shows them.
const SERVICES: { id: ServiceGlyphName; word: string; target: string }[] = [
  { id: 'sell', word: 'Sell', target: 'sell' },
  { id: 'buy', word: 'Buy', target: 'buy' },
  { id: 'repair', word: 'Repair', target: 'repair' },
  { id: 'guard', word: 'Screen Guard', target: 'screenguard' },
  { id: 'refurbish', word: 'Refurbish', target: 'buy' },
];
const COUNT = SERVICES.length;

const TILE = 56;
const LANDING_SCALE = 0.72; // a tile's size on arrival: about the size of the tab bar's icons
const TILT = 1.34; // the orbit's height against its width: a tall ring, upright, which keeps the logo in the middle clear
const SKY_SECONDS = 14; // one turn of the board's clock: every packet's runs repeat within it
const BEAT = 700; // one click of the dial, in milliseconds
const MOVE = 0.6; // the share of a beat spent moving; the rest is the service's moment
const SPOTLIGHT = 0.5; // how much larger the lit service grows
const FRONT = Math.PI / 2; // the lit position: the bottom of the ring, nearest the viewer
const WORD_HEIGHT = 22;
const MIN_SHOW = 4500; // one full round of the dial
const MAX_SHOW = 6500; // never held longer, however slow the network
const STAGGER = 95;
const FLIGHT = 780;
const LANDED = 460; // the ripple after the last landing
const TAU = Math.PI * 2;
// The light along the top of a disc.
const GLOSS_DARK = 'linear-gradient(180deg, rgba(255,255,255,0.17) 0%, rgba(255,255,255,0) 100%)';
const GLOSS_LIGHT = 'linear-gradient(180deg, rgba(22,163,74,0.07) 0%, rgba(22,163,74,0) 100%)';
const GLOSS_LIT = 'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 100%)';

type Spot = { x: number; y: number };
type Orbit = { cx: number; cy: number; radius: number; spin: SharedValue<number> };

function place(angle: number, radius: number) {
  'worklet';
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * TILT, depth: Math.sin(angle) };
}

/** "#0369a1" as "3,105,161", or null for any other kind of colour. */
function rgbOf(hex: string) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? m.slice(1).map(h => parseInt(h, 16)).join(',') : null;
}

/** How far through the current click: 0 at a stop, surging to 1 at the next one. */
function click(spin: number) {
  'worklet';
  const beats = spin * COUNT;
  const t = Math.min(1, (beats - Math.floor(beats)) / MOVE);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** The dial's turn for `spin` (0 to 1 is one round at a steady speed), moving in clicks. */
function dial(spin: number) {
  'worklet';
  return (-(Math.floor(spin * COUNT) + click(spin)) / COUNT) * TAU;
}

/** 1 while the service at `offset` is at the lit position, fading to 0 half a click away. */
function lit(spin: number, offset: number) {
  'worklet';
  const a = dial(spin) + offset;
  const c = Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / (Math.PI / COUNT));
  return c * c * (3 - 2 * c);
}

/** How long ago (in beats) the service at `index` reached the lit position. */
function since(spin: number, index: number) {
  'worklet';
  const u = (spin * COUNT - index + 1 - MOVE) % COUNT;
  return u < 0 ? u + COUNT : u;
}

export function LaunchIntro() {
  const colors = useColors();
  const d = useDesign();
  const { scheme } = useTheme();
  const greeting = festiveGreeting(d.festive);
  const { width: screen, height: tall } = useWindowDimensions();
  const fetching = useIsFetching();
  const [started, setStarted] = useState(false);
  const [spots, setSpots] = useState<(Spot | null)[] | null>(null);
  const [waited, setWaited] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [done, setDone] = useState(false);

  const full = Math.min(screen * 0.52, 230); // the lettering's width
  const winter = d.festive === 'winter';
  const height = wordmarkHeight(full, winter);
  const cartWidth = full * 0.6;
  const markHeight = cartWidth / CART_RATIO;
  const radius = Math.min(screen * 0.365, 180);
  const cx = screen / 2;
  const cy = tall * 0.46;

  const board = useMemo(() => buildBoard({
    width: screen, height: tall, cx, cy, radius, tilt: TILT, count: COUNT, front: FRONT, tile: TILE,
    litReach: 0.08 * radius * TILT + (TILE / 2) * (0.94 + SPOTLIGHT) + 6,
  }), [screen, tall, cx, cy, radius]);

  const angle = useSharedValue(-Math.PI / 2); // the board's clock
  const spin = useSharedValue(0); // the dial's clock
  const sky = useSharedValue(0);
  const logo = useSharedValue(0);
  const hidden = useSharedValue(full); // how much of the wordmark is still covered
  const burst = useSharedValue(0);
  const sweep = useSharedValue(0);
  const exit = useSharedValue(0);

  // Wait two frames, so the first screen has been mounted and nothing competes with the opening.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        SplashScreen.hide();
        setStarted(true);
        const out = Easing.bezier(0.22, 1, 0.36, 1);
        sky.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) });
        logo.value = withDelay(120, withTiming(1, { duration: 760, easing: Easing.bezier(0.2, 1.25, 0.35, 1) }));
        burst.value = withDelay(220, withTiming(1, { duration: 1050, easing: out }));
        hidden.value = withDelay(460, withTiming(0, { duration: 780, easing: out }));
        sweep.value = withDelay(1180, withTiming(1, { duration: 720, easing: Easing.inOut(Easing.quad) }));
        angle.value = withRepeat(withTiming(angle.value + TAU, { duration: SKY_SECONDS * 1000, easing: Easing.linear }), -1, false);
        spin.value = withDelay(1000, withRepeat(withTiming(1, { duration: BEAT * COUNT, easing: Easing.linear }), -1, false));
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimation(angle);
      cancelAnimation(spin);
    };
  }, [sky, logo, burst, hidden, sweep, angle, spin]);

  useEffect(() => {
    if (!started) return undefined;
    const finish = () => {
      launchCovering.value = false;
      setDone(true);
    };
    const min = setTimeout(() => setWaited(true), MIN_SHOW);
    const max = setTimeout(() => setGaveUp(true), MAX_SHOW);
    const last = setTimeout(finish, MAX_SHOW + 3000); // whatever happens, the app is never left behind this
    return () => {
      clearTimeout(min);
      clearTimeout(max);
      clearTimeout(last);
    };
  }, [started]);

  // Loaded: find the real buttons, then let the icons go.
  useEffect(() => {
    if (spots || !(gaveUp || (waited && fetching === 0))) return;
    void Promise.all(SERVICES.map(s => measureLaunchTarget(s.target))).then(found => {
      setSpots(found.map(spot => (spot ? { x: spot.x + spot.width / 2, y: Math.min(spot.y + spot.height / 2, tall + TILE) } : null)));
      exit.value = withTiming(1, { duration: 620, easing: Easing.inOut(Easing.quad) });
      // The dial finishes its click and stops.
      const next = (Math.floor(spin.value * COUNT) + 1) / COUNT;
      spin.value = withTiming(next, { duration: (next - spin.value) * BEAT * COUNT, easing: Easing.linear });
      setTimeout(() => {
        launchCovering.value = false;
        setDone(true);
      }, STAGGER * (COUNT - 1) + FLIGHT + LANDED);
    });
  }, [spots, gaveUp, waited, fetching, tall, exit, spin]);

  const [glowA] = d.launchGlow;
  const dark = d.scheme === 'dark';
  const ring = useMemo(() => ({ cx, cy, radius, tilt: TILT }), [cx, cy, radius]);
  const festive = d.festive !== 'none';
  const ink = useMemo(() => {
    const deep = rgbOf(colors.greenDark);
    return { glow: glowA, head: dark ? '#ffffff' : colors.greenDark, dark, tone: festive && deep ? { glow: glowA, deep } : undefined };
  }, [glowA, dark, colors.greenDark, festive]);
  const base =useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  const gradient = useAnimatedStyle(() => ({ opacity: sky.value * (1 - exit.value) }));
  const stack = useAnimatedStyle(() => ({
    opacity: Math.min(logo.value, 1) * (1 - exit.value),
    transform: [{ scale: (0.72 + logo.value * 0.28) * (1 + Math.sin(click(spin.value) * Math.PI) * 0.014) * (1 + exit.value * 0.3) }],
  }));
  // The window slides left and the lettering right by the same amount: it stays put while being uncovered.
  const reveal = useAnimatedStyle(() => ({ transform: [{ translateX: -hidden.value }] }));
  const lettering = useAnimatedStyle(() => ({ transform: [{ translateX: hidden.value }] }));
  const light = useAnimatedStyle(() => ({ transform: [{ translateX: -full * 0.4 + sweep.value * full * 1.4 }], opacity: sweep.value < 1 ? 1 : 0 }));
  const halo = useAnimatedStyle(() => ({ opacity: (0.6 + Math.sin(angle.value * 3) * 0.12) * sky.value * (1 - exit.value), transform: [{ scale: 1 + Math.sin(angle.value * 3) * 0.04 + exit.value * 1.6 }] }));
  const shock = useAnimatedStyle(() => ({ opacity: burst.value > 0 ? (1 - burst.value) * 0.35 : 0, transform: [{ scale: 0.4 + burst.value * 1.5 }] }));

  if (done) return null;
  const orbit = { cx, cy, radius, spin };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root]} accessibilityLabel="Fonzkart">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, base]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundImage: d.launchGradient }, gradient]} />

      <CircuitBoard board={board} width={screen} height={tall} ring={ring} ink={ink} clock={angle} sky={sky} exit={exit} loop={SKY_SECONDS} />
      {winter ? <WinterLaunch width={screen} height={tall} dark={dark} clock={angle} sky={sky} exit={exit} loop={SKY_SECONDS} /> : null}
      {d.festive === 'newyear' ? <NewYearLaunch width={screen} height={tall} dark={dark} sky={sky} exit={exit} /> : null}

      <Animated.View style={[styles.place, {
        left: cx - radius, top: cy - radius, width: radius * 2, height: radius * 2, borderRadius: radius,
        backgroundImage: `radial-gradient(circle, rgba(${glowA},0.42) 0%, rgba(${glowA},0.14) 42%, rgba(${glowA},0) 70%)`,
      }, halo]} />

      <Animated.View style={[styles.shock, { left: cx - 70, top: cy - 70, borderColor: colors.green }, shock]} />
      <Animated.View style={[styles.stack, { left: cx - full / 2, top: cy - (markHeight + height + WORD_HEIGHT + 24) / 2, width: full }, stack]}>
        <Image source={CART} style={{ height: markHeight, width: cartWidth }} resizeMode="contain" />
        <View style={{ height, width: full, overflow: 'hidden' }}>
          <Animated.View style={[{ height, width: full, overflow: 'hidden' }, reveal]}>
            <Animated.View style={lettering}>
              <Wordmark width={full} dark={scheme === 'dark'} snow={winter} />
              <Animated.View style={[styles.light, { height, width: full * 0.28 }, light]} />
            </Animated.View>
          </Animated.View>
        </View>
        <View style={styles.words}>
          {SERVICES.map((service, index) => <ServiceWord key={service.id} word={service.word} offset={(index / COUNT) * TAU} spin={spin} color={colors.greenDark} />)}
        </View>
        {greeting ? <Text style={[styles.greeting, { color: colors.green }]} numberOfLines={1}>{greeting}</Text> : null}
      </Animated.View>

      {started ? SERVICES.map((service, index) => (
        <OrbitTile key={service.id} glyph={service.id} index={index} orbit={orbit}
          flying={!!spots} spot={spots?.[index] ?? { x: cx, y: tall + TILE }} />
      )) : null}
    </View>
  );
}

/** The name of the service at the lit position, rising in as it arrives. */
function ServiceWord({ word, offset, spin, color }: { word: string; offset: number; spin: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => {
    const on = lit(spin.value, offset);
    return { opacity: on, transform: [{ translateY: (1 - on) * 7 }] };
  });
  return <Animated.Text style={[styles.word, { color }, style]} numberOfLines={1}>{word}</Animated.Text>;
}

/** One service: fades in on the dial, clicks round the logo, and once `flying`, leaves for `spot`. */
function OrbitTile({ glyph, index, orbit, flying, spot }: {
  glyph: ServiceGlyphName;
  index: number;
  orbit: Orbit;
  flying: boolean;
  spot: Spot;
}) {
  const colors = useColors();
  const d = useDesign();
  const { cx, cy, radius, spin } = orbit;
  const offset = (index / COUNT) * TAU;
  const spread = useSharedValue(0);
  const flight = useSharedValue(0);
  const ripple = useSharedValue(0);
  const targetX = spot.x - cx;
  const targetY = spot.y - cy;

  useEffect(() => {
    spread.value = withDelay(180 + index * 70, withTiming(1, { duration: 720, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
  }, [index, spread]);

  useEffect(() => {
    if (!flying) return;
    const delay = index * STAGGER;
    flight.value = withDelay(delay, withTiming(1, { duration: FLIGHT, easing: Easing.bezier(0.5, 0, 0.15, 1) }));
    ripple.value = withDelay(delay + FLIGHT - 60, withTiming(1, { duration: LANDED, easing: Easing.out(Easing.quad) }));
  }, [flying, index, flight, ripple]);

  const tile = useAnimatedStyle(() => {
    const s = spread.value;
    const on = lit(spin.value, offset);
    const at = place(FRONT + dial(spin.value) + offset - (1 - s) * 0.5, radius * (0.82 + s * 0.18 + on * 0.08));
    const near = (at.depth + 1) / 2;
    const f = flight.value;
    const age = since(spin.value, index);
    const pop = spin.value > 0 && age < 0.55 ? Math.sin((age / 0.55) * Math.PI) * 0.1 : 0;
    return {
      opacity: s * (0.5 + near * 0.22 + on * 0.28) * (1 - f) + f * (f > 0.93 ? (1 - f) / 0.07 : 1),
      transform: [
        { translateX: at.x * (1 - f) + targetX * f },
        { translateY: at.y * (1 - f) + targetY * f - Math.sin(f * Math.PI) * 54 },
        { scale: (0.74 + near * 0.2 + on * SPOTLIGHT + pop) * (1 - f) + LANDING_SCALE * f },
      ],
    };
  });
  const fill = useAnimatedStyle(() => ({ opacity: lit(spin.value, offset) * Math.max(0, 1 - flight.value * 4) }));
  const pulse = useAnimatedStyle(() => {
    const p = since(spin.value, index) / 0.95;
    const on = spin.value > 0 && p < 1 && flight.value === 0;
    return { opacity: on ? (1 - p) * 0.7 : 0, transform: [{ scale: 1 + p * 0.85 }] };
  });
  const wave = useAnimatedStyle(() => ({
    opacity: ripple.value > 0 ? (1 - ripple.value) * 0.85 : 0,
    transform: [{ translateX: targetX }, { translateY: targetY }, { scale: 0.3 + ripple.value * 1.15 }],
  }));

  return (
    <>
      <Animated.View style={[styles.wave, { left: cx - 32, top: cy - 32, borderColor: colors.green }, wave]} />
      {[0.05, 0.1, 0.16].map(lag => (
        <TrailStar key={lag} lag={lag} flight={flight} orbit={orbit} offset={offset} targetX={targetX} targetY={targetY} color={colors.green} />
      ))}
      {[[0.009, 0.04], [0.006, 0.065], [0.003, 0.09]].map(([lag, strength]) => (
        <Smear key={lag} lag={lag!} strength={strength!} offset={offset} orbit={orbit} spread={spread} flight={flight} color={colors.green} />
      ))}
      <Animated.View style={[styles.tile, { left: cx - TILE / 2, top: cy - TILE / 2 }, tile]}>
        <Animated.View style={[styles.aura, { backgroundImage: `radial-gradient(circle, rgba(${d.launchGlow[0]},0.55) 0%, rgba(${d.launchGlow[0]},0.16) 45%, rgba(${d.launchGlow[0]},0) 70%)` }, fill]} />
        <Animated.View style={[styles.pulse, { borderColor: colors.green }, pulse]} />
        <View style={[styles.disc, { backgroundColor: colors.surface, borderColor: colors.greenBorder }]}>
          <View style={[styles.gloss, { backgroundImage: d.scheme === 'dark' ? GLOSS_DARK : GLOSS_LIGHT }]} />
          <ServiceGlyph name={glyph} color={colors.green} size={28} />
        </View>
        <Animated.View style={[styles.disc, styles.litDisc, { backgroundImage: d.greenGradient }, fill]}>
          <View style={[styles.gloss, { backgroundImage: GLOSS_LIT }]} />
          <ServiceGlyph name={glyph} color={d.onGreen} size={28} />
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** Motion blur: a faint copy of the tile a moment behind it. It stretches away as the dial surges and closes up at each stop. */
function Smear({ lag, strength, offset, orbit, spread, flight, color }: {
  lag: number;
  strength: number;
  offset: number;
  orbit: Orbit;
  spread: SharedValue<number>;
  flight: SharedValue<number>;
  color: string;
}) {
  const { cx, cy, radius, spin } = orbit;
  const smear = useAnimatedStyle(() => {
    const s = spread.value;
    const at = place(FRONT + dial(spin.value + 1 - lag) + offset - (1 - s) * 0.5, radius * (0.82 + s * 0.18));
    return {
      opacity: strength * s * Math.max(0, 1 - flight.value * 6),
      transform: [{ translateX: at.x }, { translateY: at.y }, { scale: 0.78 + ((at.depth + 1) / 2) * 0.26 }],
    };
  });
  return <Animated.View style={[styles.smear, { left: cx - TILE / 2, top: cy - TILE / 2, backgroundColor: color }, smear]} />;
}

/** Stardust following a flying tile: the tile's own path, a moment behind. */
function TrailStar({ lag, flight, orbit, offset, targetX, targetY, color }: {
  lag: number;
  flight: SharedValue<number>;
  orbit: Orbit;
  offset: number;
  targetX: number;
  targetY: number;
  color: string;
}) {
  const { cx, cy, radius, spin } = orbit;
  const dust = useAnimatedStyle(() => {
    const f = Math.max(0, flight.value - lag);
    const at = place(FRONT + dial(spin.value) + offset, radius);
    return {
      opacity: f > 0 && f < 0.97 ? Math.sin(f * Math.PI) * (1 - lag * 3.5) : 0,
      transform: [
        { translateX: at.x * (1 - f) + targetX * f },
        { translateY: at.y * (1 - f) + targetY * f - Math.sin(f * Math.PI) * 54 },
        { scale: 1 - lag * 3 },
      ],
    };
  });
  return <Animated.View style={[styles.trail, { left: cx - 5, top: cy - 5, backgroundColor: color }, dust]} />;
}

const styles = StyleSheet.create({
  root: { zIndex: 100, overflow: 'hidden' },
  place: { position: 'absolute' },
  shock: { position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 1 },
  stack: { position: 'absolute', alignItems: 'center', gap: 12 },
  light: { position: 'absolute', top: 0, left: 0, backgroundImage: 'linear-gradient(100deg, transparent 0%, rgba(255,255,255,0.75) 50%, transparent 100%)' },
  tile: { position: 'absolute', width: TILE, height: TILE },
  disc: { position: 'absolute', top: 0, left: 0, width: TILE, height: TILE, borderRadius: TILE / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  litDisc: { borderColor: 'rgba(255,255,255,0.4)' },
  gloss: { position: 'absolute', top: 0, left: 0, right: 0, height: TILE * 0.55 },
  aura: { position: 'absolute', top: -TILE * 0.75, left: -TILE * 0.75, width: TILE * 2.5, height: TILE * 2.5, borderRadius: TILE * 1.25 },
  pulse: { position: 'absolute', top: 0, left: 0, width: TILE, height: TILE, borderRadius: TILE / 2, borderWidth: 1.5 },
  smear: { position: 'absolute', width: TILE, height: TILE, borderRadius: TILE / 2 },
  words: { height: WORD_HEIGHT, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  word: { position: 'absolute', fontSize: 15, lineHeight: WORD_HEIGHT, fontWeight: '800', letterSpacing: 3.5, textTransform: 'uppercase' },
  greeting: { fontSize: 15, lineHeight: 20, fontWeight: '800', letterSpacing: -0.2 },
  wave: { position: 'absolute', width: 64, height: 64, borderRadius: 32, borderWidth: 2 },
  trail: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },
});
