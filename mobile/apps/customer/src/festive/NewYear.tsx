// The New Year theme's moving pictures. The home header becomes midnight on New Year's Eve: fireworks near and far open
// slowly over the city, where the year stands in lights. Little lights hang under the header's edge and along the cards
// (./CardTrim), two sets of them brightening in turn, and a little gold paper drifts down over the page, in depth like
// the Winter theme's snow. The launch screen shares all of it. The drawings are in @fonzkart/ui (NewYear.tsx), as the
// Partner and Admin apps show the same night standing still. Only transforms and opacity animate; everything pauses with
// the home screen's other drawings, and with reduced motion two fireworks simply stand in the sky.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated';
import { burst, type Burst } from '@fonzkart/core';
import { FireworkLayer, LightString, NIGHT, SPARKS, Skyline, Stars, StillFirework, type SparkInk } from '@fonzkart/ui';
import { lerp, useLoop, useSpin } from '../categoryArt/motion';
import { radii, useDesign } from '../design';
import { snowField, type Speck } from './Winter';

const TAU = Math.PI * 2;

// ---- Fireworks ----
// One clock drives a whole show: every firework keeps the same round and opens at its own moment. It climbs, opens
// quickly and coasts; its trails go first, then its sparks sink and glitter out; the rest of the round its piece of sky
// is dark. The far ones are small and faint, the near ones large and bright.

const ROUND = 20; // seconds
const CLIMB = 1.48; // seconds from the ground to where it opens

export type Firework = {
  /** When it opens, in seconds from the start of the round. */
  at: number;
  /** Where: % across, and px down from the show's top. */
  x: number;
  y: number;
  radius: number;
  strength: number;
  ink: SparkInk;
  art: Burst;
  /** One of the two that are shown, standing still, with reduced motion. */
  still?: boolean;
};

const SHOW: Firework[] = [
  { at: 1, x: 22, y: 17, radius: 34, strength: 0.6, ink: SPARKS.rose, art: burst(3) },
  { at: 3.6, x: 62, y: 25, radius: 62, strength: 1, ink: SPARKS.gold, art: burst(5), still: true },
  { at: 6.2, x: 90, y: 73, radius: 30, strength: 0.55, ink: SPARKS.ice, art: burst(11) },
  { at: 9.2, x: 34, y: 51, radius: 54, strength: 0.85, ink: SPARKS.violet, art: burst(23) },
  { at: 12.4, x: 47, y: 159, radius: 24, strength: 0.6, ink: SPARKS.gold, art: burst(17) },
  { at: 14.6, x: 80, y: 11, radius: 58, strength: 1, ink: SPARKS.gold, art: burst(31, 'willow'), still: true },
];

/** How much of the round has gone since the moment `at`. */
function since(clock: number, at: number) {
  'worklet';
  return (((clock - at / ROUND) % 1) + 1) % 1;
}

export function Fireworks({ show, top = 0 }: { show: Firework[]; top?: number }) {
  const clock = useSpin(ROUND);
  const still = useReducedMotion();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {show.map(f => {
        const spot = { left: `${f.x}%`, top: top + f.y - f.radius, marginLeft: -f.radius, opacity: f.strength } as const;
        if (still) return f.still ? <StillFirework key={f.at} art={f.art} ink={f.ink} size={f.radius * 2} style={spot} /> : null;
        return (
          <View key={f.at} style={[styles.place, spot, { width: f.radius * 2, height: f.radius * 2 }]}>
            <Shell art={f.art} ink={f.ink} at={f.at} radius={f.radius} clock={clock} />
          </View>
        );
      })}
    </View>
  );
}

function Shell({ art, ink, at, radius, clock }: { art: Burst; ink: SparkInk; at: number; radius: number; clock: SharedValue<number> }) {
  const size = radius * 2;
  const rocket = useAnimatedStyle(() => {
    const p = Math.min(1, (since(clock.value, at - CLIMB) * ROUND) / CLIMB);
    return { opacity: interpolate(p, [0, 0.1, 0.8, 1], [0, 0.8, 0.7, 0]), transform: [{ translateY: (1 - p) * (1 - p) * 64 }] };
  });
  const open = useAnimatedStyle(() => {
    const p = since(clock.value, at);
    if (p > 0.24) return { transform: [{ translateY: 0 }, { scale: 0.05 }] }; // dark until its next turn
    const grown = 1 - Math.pow(1 - Math.min(1, p / 0.14), 4);
    const sunk = Math.pow(Math.max(0, (p - 0.14) / 0.1), 2);
    return { transform: [{ translateY: sunk * size * 0.05 }, { scale: 0.05 + grown * 0.95 + sunk * 0.03 }] };
  });
  const trails = useAnimatedStyle(() => ({ opacity: interpolate(since(clock.value, at), [0, 0.006, 0.05, 0.13], [0, 1, 0.95, 0], Extrapolation.CLAMP) }));
  const sparks = useAnimatedStyle(() => ({ opacity: interpolate(since(clock.value, at), [0, 0.006, 0.09, 0.19], [0, 1, 1, 0], Extrapolation.CLAMP) }));
  const glitter = useAnimatedStyle(() => ({
    opacity: interpolate(since(clock.value, at), [0.07, 0.1, 0.12, 0.14, 0.16, 0.18, 0.23], [0, 0.9, 0.4, 1, 0.35, 0.8, 0], Extrapolation.CLAMP),
  }));
  return (
    <>
      <Animated.View style={[styles.rocket, { left: radius - 0.8, top: radius, backgroundImage: `linear-gradient(180deg, ${ink[0]} 0%, ${ink[0]}00 100%)` }, rocket]} />
      <Animated.View style={[StyleSheet.absoluteFill, open]}>
        <Animated.View style={[StyleSheet.absoluteFill, trails]}><FireworkLayer art={art} layer="trails" ink={ink} size={size} /></Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, sparks]}><FireworkLayer art={art} layer="sparks" ink={ink} size={size} /></Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, glitter]}><FireworkLayer art={art} layer="glitter" ink={ink} size={size} /></Animated.View>
      </Animated.View>
    </>
  );
}

// ---- The header ----

/** The whole header scene, drawn behind the header's contents. */
export function NewYearHeader({ top }: { top: number }) {
  const dark = useDesign().scheme === 'dark';
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View style={StyleSheet.absoluteFill} onLayout={e => setSize({ width: Math.round(e.nativeEvent.layout.width), height: Math.round(e.nativeEvent.layout.height) })}>
      <Stars width={size.width} height={Math.round(size.height * 0.7)} />
      <Fireworks show={SHOW} top={top} />
      <Skyline ink={dark ? NIGHT.dark : NIGHT.light} />
    </View>
  );
}

// ---- Little lights ----

/** One of a string's two sets of lights: while one brightens, the other rests. */
export function Glow({ set, children }: { set: 0 | 1; children: ReactNode }) {
  const t = useLoop(4.8, 0, 'motion');
  const style = useAnimatedStyle(() => ({ opacity: lerp(0.15, 1, set ? 1 - t.value : t.value) }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

/** The string of lights under the header's edge. */
export function HeaderLights() {
  const dark = useDesign().scheme === 'dark';
  return <View pointerEvents="none" style={styles.under}><LightString inset={radii.xl} dark={dark} Glow={Glow} /></View>;
}

// ---- Gold paper ----
// Bits of gold, rose and pale blue paper left over from midnight, few and slow, on the Winter snow's scatter: far ones
// tiny and faint, near ones larger and quicker. Each turns slowly and catches the light now and then.

const PAPER = { dark: ['#f3c766', '#f59a8b', '#fff1cf', '#b9c8ff'], light: ['#d99a1c', '#e0705c', '#e9a92c', '#6f68d8'] } as const;

export function PaperInDepth({ field, clock, fall, dark }: { field: Speck[]; clock: SharedValue<number>; fall: number; dark: boolean }) {
  const inks = PAPER[dark ? 'dark' : 'light'];
  return <>{field.map((s, i) => <Bit key={i} speck={s} ink={inks[i % inks.length]!} clock={clock} fall={fall} />)}</>;
}

function Bit({ speck, ink, clock, fall }: { speck: Speck; ink: string; clock: SharedValue<number>; fall: number }) {
  const { left, depth, trips, phase, sway, waves, wobble, breeze } = speck;
  const width = 2.6 + depth * 3.4;
  const strength = 0.35 + depth * 0.5;
  const style = useAnimatedStyle(() => {
    const t = (clock.value * trips + phase) % 1;
    const y = lerp(-12, fall, t);
    const light = 0.7 + 0.3 * Math.sin((t * waves * 1.3 + wobble) * TAU);
    return {
      opacity: strength * light * Math.min(1, t / 0.05, (1 - t) / 0.07),
      transform: [{ translateY: y }, { translateX: y * breeze + Math.sin((t * waves + phase) * TAU) * sway }, { rotate: `${(t * waves * 0.45 + wobble) * 360}deg` }],
    };
  });
  return <Animated.View style={[styles.bit, { left: `${left}%`, width, height: width * 0.55, backgroundColor: ink }, style]} />;
}

const PAGE_SECONDS = 48;
const PAGE_PAPER = snowField(58, [7, 5, 2], PAGE_SECONDS);

/** Paper drifting down over the home page, in front of the cards (it never takes a touch). */
export function NewYearPaper() {
  const { height } = useWindowDimensions();
  const dark = useDesign().scheme === 'dark';
  const clock = useSpin(PAGE_SECONDS);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <PaperInDepth field={PAGE_PAPER} clock={clock} fall={height + 20} dark={dark} />
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute' },
  rocket: { position: 'absolute', width: 1.6, height: 16, borderRadius: 1 },
  under: { position: 'absolute', left: 0, right: 0, bottom: -22, height: 22 },
  bit: { position: 'absolute', top: 0, borderRadius: 0.8 },
});
