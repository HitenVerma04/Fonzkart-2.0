// The Winter theme's moving pictures. The home header becomes a winter night: a faint aurora over a starry sky, a full
// moon, a shooting star now and then, snow falling in depth (see "Snow in depth"), and along the bottom a snowy
// landscape of hills and pines with a cabin whose window glows and whose chimney smokes. Icicles hang under the
// header's edge and now and then let a drop fall. Snow falls in depth over the whole home page too, and the cards,
// the search bar and the tab bar wear a cap of fresh snow, like rooftops. The launch screen shares the snow and the
// aurora. Only transforms and opacity animate; everything pauses with the home screen's other drawings.
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { lerp, useLoop, useSpin } from '../categoryArt/motion';
import { radii, useDesign } from '../design';

const TAU = Math.PI * 2;

/** The same scatter on every start, so nothing jumps between renders. */
function random(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const f1 = (n: number) => n.toFixed(1);

// ---- Shared pieces ----

/** A four-point glint. */
function Sparkle({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 0c.8 7.200 4.800 11.200 12 12-7.200.8-11.200 4.800-12 12-.8-7.200-4.800-11.200-12-12C7.200 11.200 11.200 7.200 12 0z" fill={color} />
    </Svg>
  );
}

// The aurora: two curtains of light, each a row of thin rays rising from a wavy lower edge over a soft haze, brightest
// at the edge and fading upwards (green into violet), as the real thing hangs, with brighter folds along it. Drawn
// once; the curtains drift and breathe, and the front one shimmers as two sets of folds cross-fade.
type Ray = { x: number; y: number; length: number; width: number; opacity: number };
type Edge = { seed: number; base: number; wave: [number, number, number, number]; reach: [number, number] };

function curtain({ seed, base, wave, reach }: Edge, fold: [number, number], haze = false): Ray[] {
  const next = random(seed);
  const rays: Ray[] = [];
  for (let x = -8; x < 408; x += haze ? 5 : 2.6 + next() * 2.2) {
    const u = x / 400;
    const y = base + wave[0] * Math.sin(TAU * u * wave[1] + seed) + wave[2] * Math.sin(TAU * u * wave[3] + seed * 2);
    const swell = 0.5 + 0.5 * Math.sin(TAU * u * 1.7 + seed * 3);
    const bright = 0.5 + 0.5 * Math.sin(TAU * u * fold[0] + fold[1]);
    if (haze) rays.push({ x, y: y + 2, length: (reach[0] + reach[1] * swell) * 1.1, width: 7, opacity: 0.08 + 0.14 * bright });
    else rays.push({ x, y, length: reach[0] + reach[1] * swell + next() * 10, width: 0.6 + next() * 1.4, opacity: (0.15 + 0.6 * bright) * (0.6 + 0.4 * next()) });
  }
  return rays;
}

const GREEN: Edge = { seed: 3, base: 80, wave: [9, 1.3, 4, 3.2], reach: [26, 30] };
const VIOLET: Edge = { seed: 7, base: 56, wave: [8, 1.1, 3, 2.6], reach: [18, 22] };
const ART = {
  green: curtain(GREEN, [4.3, 0]),
  greenShimmer: curtain(GREEN, [3.1, 2.2]),
  greenHaze: curtain(GREEN, [4.3, 0], true),
  violet: curtain(VIOLET, [3.6, 1]),
  violetHaze: curtain(VIOLET, [3.6, 1], true),
};
const GRADIENTS = {
  green: [[0, '#5eead4', 0.85], [0.1, '#34d399', 0.55], [0.45, '#22d3ee', 0.22], [0.8, '#a78bfa', 0.08], [1, '#a78bfa', 0]],
  violet: [[0, '#c4b5fd', 0.75], [0.15, '#a78bfa', 0.4], [0.6, '#f0abfc', 0.14], [1, '#f0abfc', 0]],
} as const;

const CurtainArt = memo(function CurtainArt({ rays, tint, id, height }: { rays: Ray[]; tint: 'green' | 'violet'; id: string; height: number }) {
  const fill = `aurora-${tint}-${id}`;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height={height} viewBox="0 0 400 110" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={fill} x1="0" y1="1" x2="0" y2="0">
          {GRADIENTS[tint].map(([at, color, alpha]) => <Stop key={at} offset={at} stopColor={color} stopOpacity={alpha} />)}
        </LinearGradient>
      </Defs>
      {rays.map(r => <Rect key={r.x} x={r.x} y={r.y - r.length} width={r.width} height={r.length} fill={`url(#${fill})`} opacity={r.opacity} />)}
    </Svg>
  );
});

/** How strongly the aurora shows behind the header and the launch: a faint glow, not a light show. */
export const AURORA_STRENGTH = 0.3;

/**
 * The aurora. `drive` runs 0 → 1 and starts again; every motion makes whole cycles per run, so the loop never jumps.
 * `id` keeps the gradients apart when two auroras are on screen at once (web). The curtains hold hundreds of rays, so
 * each is kept as a ready-drawn texture while it only moves and fades.
 */
export function Aurora({ drive, id, height, style }: { drive: SharedValue<number>; id: string; height: number; style?: StyleProp<ViewStyle> }) {
  const back = useAnimatedStyle(() => {
    const a = TAU * drive.value;
    return {
      opacity: 0.7 + 0.3 * Math.sin(a * 2 + 1),
      transform: [{ translateX: Math.sin(a + 2) * 16 }, { scaleY: 1 + Math.sin(a * 3) * 0.12 }],
    };
  });
  const front = useAnimatedStyle(() => {
    const a = TAU * drive.value;
    return {
      opacity: 0.8 + 0.2 * Math.sin(a * 3),
      transform: [{ translateX: Math.sin(a) * 22 }, { scaleY: 1 + Math.sin(a * 2 + 0.6) * 0.14 }],
    };
  });
  const shimmer = useAnimatedStyle(() => ({ opacity: 0.5 + 0.5 * Math.sin(TAU * drive.value * 5) }));
  return (
    <View pointerEvents="none" style={[styles.aurora, { height }, style]}>
      <Animated.View style={[styles.curtain, back]} renderToHardwareTextureAndroid shouldRasterizeIOS>
        <CurtainArt rays={ART.violetHaze} tint="violet" id={`${id}-vh`} height={height} />
        <CurtainArt rays={ART.violet} tint="violet" id={`${id}-v`} height={height} />
      </Animated.View>
      <Animated.View style={[styles.curtain, front]} renderToHardwareTextureAndroid shouldRasterizeIOS>
        <CurtainArt rays={ART.greenHaze} tint="green" id={`${id}-gh`} height={height} />
        <CurtainArt rays={ART.green} tint="green" id={`${id}-g`} height={height} />
        <Animated.View style={[StyleSheet.absoluteFill, shimmer]} renderToHardwareTextureAndroid shouldRasterizeIOS>
          <CurtainArt rays={ART.greenShimmer} tint="green" id={`${id}-gs`} height={height} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// ---- The header ----

const STARS = [
  [4, 10, 1.4], [9, 34, 1], [15, 18, 1.6], [21, 46, 1], [27, 8, 1.2], [33, 28, 1], [39, 14, 1.5], [45, 40, 1], [51, 6, 1.2],
  [56, 24, 1], [63, 44, 1.3], [69, 12, 1], [74, 30, 1.5], [80, 6, 1], [86, 22, 1.2], [91, 38, 1], [96, 14, 1.4], [99, 30, 1],
] as const;

// ---- Snow in depth ----
// Quiet snow that stays in the background: plain soft dots with nothing to study, falling the way snow does, unhurried,
// on a light breeze, each flake swaying gently and unevenly. The depth is in how the flakes move rather than in how
// they are drawn: far ones are tiny, faint and slow and barely sway; nearer ones are larger, brighter and quicker,
// sway wider and are softly out of focus, so the snow fills a volume of air. One clock (0 → 1, `seconds` a turn)
// drives a whole field; nearer layers make more trips per turn, so the loop never jumps.

export type Speck = {
  left: number; // % across where it starts (it drifts right with the breeze)
  depth: number; // 0 far away … 1 close to the lens
  size: number;
  trips: number; // falls per turn of the clock
  phase: number;
  sway: number; // px either side
  waves: number; // sways per fall (one every few seconds, whatever its speed)
  wobble: number; // phase of a second, slower sway, so no two flakes move alike
  breeze: number; // px sideways per px fallen
};

const LAYERS = [[0, 0.33], [0.33, 0.7], [0.7, 1]] as const;
/** Nearer than this, a flake is softly out of focus. */
const SOFT = LAYERS[2][0];

/**
 * A fixed scatter (the same on every start): `counts` flakes far, in the middle and near, spread evenly across and
 * shuffled. `seconds`: one turn of the clock that will drive it. `trips`: falls per turn for each layer.
 */
export function snowField(seed: number, counts: [number, number, number], seconds: number, trips: [number, number, number] = [1, 2, 3]): Speck[] {
  const next = random(seed);
  const total = counts[0] + counts[1] + counts[2];
  // from a little left of the screen, as the breeze carries every flake rightwards
  const lefts = Array.from({ length: total }, (_, i) => -8 + ((i + 0.15 + next() * 0.7) / total) * 106);
  for (let i = lefts.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const swap = lefts[i] ?? 0;
    lefts[i] = lefts[j] ?? 0;
    lefts[j] = swap;
  }
  const field: Speck[] = [];
  let k = 0;
  ([0, 1, 2] as const).forEach(layer => {
    const [lo, hi] = LAYERS[layer];
    for (let i = 0; i < counts[layer]; i++) {
      const depth = lo + next() * (hi - lo);
      const fallSeconds = seconds / trips[layer];
      field.push({
        left: lefts[k++] ?? 50, depth, size: 1.2 + depth ** 1.5 * 3.4, trips: trips[layer], phase: next(),
        sway: 1.5 + depth * 7, waves: fallSeconds / (3.2 + next() * 2.4), wobble: next(), breeze: 0.04 + depth * 0.05,
      });
    }
  });
  return field;
}

/** A field of snow, or the part of it between two depths (so the far snow can fall behind the hills). */
export function SnowInDepth({ field, clock, fall, pale = false, from = 0, to = 1.01 }: {
  field: Speck[]; clock: SharedValue<number>; fall: number; pale?: boolean; from?: number; to?: number;
}) {
  return <>{field.map((s, i) => (s.depth < from || s.depth >= to ? null : <Snowflake key={i} speck={s} clock={clock} fall={fall} pale={pale} />))}</>;
}

// Night: white. Pale (the light page and launch): a soft ice blue, or white snow would vanish into the white.
const INK = { night: '255,255,255', pale: '96,165,214' };

function Snowflake({ speck, clock, fall, pale }: { speck: Speck; clock: SharedValue<number>; fall: number; pale: boolean }) {
  const { left, depth, trips, phase, sway, waves, wobble, breeze } = speck;
  const ink = INK[pale ? 'pale' : 'night'];
  const soft = depth >= SOFT;
  // an out-of-focus flake is drawn larger with a feathered edge, so its bright core stays the same size
  const size = soft ? speck.size * 1.7 : speck.size;
  const strength = pale ? 0.42 + depth * 0.4 : 0.3 + depth * 0.55;
  const look: ViewStyle = soft
    ? { backgroundImage: `radial-gradient(circle, rgba(${ink},1) 0%, rgba(${ink},0.85) 32%, rgba(${ink},0) 70%)` }
    : { backgroundColor: `rgb(${ink})` };
  const style = useAnimatedStyle(() => {
    const t = (clock.value * trips + phase) % 1;
    const y = lerp(-size * 3, fall, t);
    const swing = 0.75 * Math.sin((t * waves + phase) * TAU) + 0.25 * Math.sin((t * waves * 0.43 + wobble) * TAU);
    return {
      opacity: strength * Math.min(1, t / 0.05, (1 - t) / 0.07),
      transform: [{ translateY: y }, { translateX: y * breeze + swing * sway }],
    };
  });
  return <Animated.View style={[styles.speck, { left: `${left}%`, width: size, height: size, borderRadius: size / 2 }, look, style]} />;
}

// Snow in the header: the far layer falls behind the hills, the rest in front.
const HEADER_SECONDS = 20;
const HEADER_SNOW = snowField(21, [16, 9, 4], HEADER_SECONDS);

function Glint({ seconds, delay = 0, style, children }: { seconds: number; delay?: number; style: StyleProp<ViewStyle>; children: ReactNode }) {
  const t = useLoop(seconds, delay, 'motion');
  const glow = useAnimatedStyle(() => ({ opacity: lerp(0.15, 1, t.value), transform: [{ scale: lerp(0.6, 1.1, t.value) }, { rotate: `${t.value * 45}deg` }] }));
  return <Animated.View style={[styles.place, style, glow]}>{children}</Animated.View>;
}

function Moon({ top }: { top: number }) {
  const t = useLoop(6, 0, 'motion');
  const halo = useAnimatedStyle(() => ({ opacity: lerp(0.65, 1, t.value), transform: [{ scale: lerp(0.94, 1.08, t.value) }] }));
  return (
    <View style={[styles.place, styles.moonSpot, { top: top + 4 }]}>
      <Animated.View style={[styles.halo, halo]} />
      <Svg width={30} height={30} viewBox="0 0 30 30" style={styles.moon}>
        <Defs>
          <LinearGradient id="winter-moon" x1="0.2" y1="0" x2="0.8" y2="1">
            <Stop offset="0" stopColor="#ffffff" />
            <Stop offset="1" stopColor="#dbeafe" />
          </LinearGradient>
        </Defs>
        <Circle cx={15} cy={15} r={13} fill="url(#winter-moon)" />
        <Circle cx={10.5} cy={11} r={2.6} fill="rgba(148,163,184,0.28)" />
        <Circle cx={18.5} cy={17.5} r={3.6} fill="rgba(148,163,184,0.22)" />
        <Circle cx={12} cy={20} r={1.6} fill="rgba(148,163,184,0.26)" />
        <Circle cx={20} cy={9.5} r={1.2} fill="rgba(148,163,184,0.24)" />
      </Svg>
    </View>
  );
}

/** A streak across the sky for a moment, once every `seconds`. */
function ShootingStar({ top }: { top: number }) {
  const t = useSpin(7.5);
  const style = useAnimatedStyle(() => {
    const p = t.value / 0.14; // the streak takes the first seventh of each round; the sky is clear the rest
    const on = p < 1;
    return {
      opacity: on ? Math.sin(p * Math.PI) : 0,
      transform: [{ translateX: on ? lerp(0, 150, p) : 0 }, { translateY: on ? lerp(0, 46, p) : 0 }, { rotate: '17deg' }],
    };
  });
  return <Animated.View style={[styles.streak, { top: top + 4 }, style]} />;
}

/** A pine: three snow-laden tiers on a short trunk, `size` tall. */
function Pine({ size, ink }: { size: number; ink: string }) {
  return (
    <Svg width={size * 0.66} height={size} viewBox="0 0 26 40">
      <Rect x={11.5} y={33} width={3} height={7} fill={ink} />
      <Path d="M13 0 21 12h-3.500l6 10h-4l6 11.500H.5L6.500 22h-4l6-10H5z" fill={ink} />
      <Path d="M13 0l4.200 6.300c-1.400-.8-2.400.4-4.200-.6-1.800 1-2.800-.2-4.200.6z" fill="#ffffff" />
      <Path d="M8.800 12h8.400l2.800 4.600c-2-1-3.400.6-5.200-.4-1.800 1.100-3.600-.4-5.400.5-1.300-.6-2.400.3-3.700-.4z" fill="rgba(255,255,255,0.92)" />
      <Path d="M6.500 22h13l3.700 6.200c-2.400-1.100-4.200.7-6.600-.4-2.200 1.200-4.400-.5-6.800.5-1.800-.8-3.200.4-5.100-.3z" fill="rgba(255,255,255,0.88)" />
    </Svg>
  );
}

/** The cabin: a snowy roof, a chimney and a warm window. */
function Cabin({ ink }: { ink: string }) {
  const t = useLoop(2.4, 0, 'motion');
  const flicker = useAnimatedStyle(() => ({ opacity: lerp(0.82, 1, t.value) }));
  return (
    <View style={styles.cabin}>
      <Svg width={44} height={34} viewBox="0 0 44 34">
        <Rect x={29} y={3} width={5} height={10} fill={ink} />
        <Rect x={28.2} y={1.6} width={6.6} height={2.6} rx={1.3} fill="#ffffff" />
        <Path d="M4 16 22 3l18 13v18H4z" fill={ink} />
        <Path d="M1 17.500 22 2l21 15.500-1.600 2L22 5.800 2.600 19.500z" fill="#ffffff" />
        <Path d="M2.600 19.500 22 5.800l19.400 13.700c-2.800-.6-4.800 1.400-7.400.4C31 21 28.800 18.600 26 19.600 23.400 20.700 21 18.300 18 19.500c-3 1.200-5-.8-8 .2-2.600.9-4.600-.8-7.400-.2z" fill="rgba(255,255,255,0.85)" />
      </Svg>
      <Animated.View style={[styles.window, flicker]} />
      <Animated.View style={[styles.door, flicker]} />
    </View>
  );
}

/** Smoke from the chimney: three puffs rising, swelling and thinning out in turn. */
function Smoke() {
  const t = useSpin(5);
  return (
    <>
      {[0, 1 / 3, 2 / 3].map(phase => <Puff key={phase} clock={t} phase={phase} />)}
    </>
  );
}

function Puff({ clock, phase }: { clock: SharedValue<number>; phase: number }) {
  const style = useAnimatedStyle(() => {
    const p = (clock.value + phase) % 1;
    return {
      opacity: Math.min(1, p / 0.15) * (1 - p) * 0.75,
      transform: [{ translateX: Math.sin(p * Math.PI * 1.4) * 7 + p * 6 }, { translateY: -p * 34 }, { scale: 0.5 + p * 1.3 }],
    };
  });
  return <Animated.View style={[styles.puff, style]} />;
}

/** The landscape along the bottom of the header: moonlit hills, pines, the cabin and fresh snow. */
function Landscape({ dark }: { dark: boolean }) {
  const hill = dark ? '#0c2442' : '#164874';
  const pine = dark ? '#06162b' : '#0b2d50';
  return (
    <View style={styles.land}>
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 400 64" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="winter-ground" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" />
            <Stop offset="1" stopColor={dark ? '#b9d8ee' : '#d4eaf8'} />
          </LinearGradient>
        </Defs>
        <Path d="M0 64V30C26 22 44 26 66 18S108 8 132 20 170 34 196 24 238 6 268 14 312 30 338 20 380 12 400 18V64Z" fill={hill} />
        <Path d="M0 30C26 22 44 26 66 18S108 8 132 20 170 34 196 24 238 6 268 14 312 30 338 20 380 12 400 18" stroke="rgba(186,230,253,0.35)" strokeWidth={1} fill="none" />
        <Path d="M0 64V46C24 40 52 44 84 41S140 36 176 42 236 48 270 42 330 36 362 40 392 43 400 42V64Z" fill="url(#winter-ground)" />
        <Path d="M0 64V54C40 51 74 55 120 53S196 50 240 54 330 57 372 53 396 52 400 53V64Z" fill="rgba(125,211,252,0.18)" />
      </Svg>
      {/* far pines, small and faint */}
      {([[38, 13], [41.5, 10], [56, 12], [60, 9]] as const).map(([left, size]) => (
        <View key={left} style={[styles.place, { left: `${left}%`, bottom: 21, opacity: 0.75 }]}><Pine size={size} ink={hill} /></View>
      ))}
      {/* the woods on the left */}
      {([[1, 36, 13], [7, 28, 15], [12.5, 22, 16], [17, 16, 18]] as const).map(([left, size, bottom]) => (
        <View key={left} style={[styles.place, { left: `${left}%`, bottom }]}><Pine size={size} ink={pine} /></View>
      ))}
      {/* the cabin among pines on the right */}
      <View style={[styles.place, styles.home]}>
        <View style={styles.smoke}><Smoke /></View>
        <Cabin ink={pine} />
      </View>
      {([[25, 26, 15], [5, 38, 12], [1, 24, 14]] as const).map(([right, size, bottom]) => (
        <View key={right} style={[styles.place, { right: `${right}%`, bottom }]}><Pine size={size} ink={pine} /></View>
      ))}
    </View>
  );
}

/** The whole header scene, drawn behind the header's contents. */
export function WinterHeader({ top }: { top: number }) {
  const dark = useDesign().scheme === 'dark';
  const sky = useSpin(26);
  const snow = useSpin(HEADER_SECONDS);
  const fall = 300;
  return (
    <>
      {STARS.map(([left, y, size]) => (
        <View key={left} style={[styles.star, { left: `${left}%`, top: top + y - 6, width: size, height: size, borderRadius: size, opacity: 0.35 + (size - 1) * 0.9 }]} />
      ))}
      {/* the aurora only as a faint glow, so the moon and the snow lead */}
      <Aurora drive={sky} id="home" height={116} style={{ top: top - 28, opacity: AURORA_STRENGTH }} />
      <ShootingStar top={top} />
      <Moon top={top} />
      <Glint seconds={2.2} style={{ left: '50%', top: top + 30 }}><Sparkle size={9} color="#e0f2fe" /></Glint>
      <Glint seconds={2.9} delay={0.7} style={{ left: '73%', top: top - 2 }}><Sparkle size={7} color="#ffffff" /></Glint>
      <SnowInDepth field={HEADER_SNOW} clock={snow} fall={fall} to={LAYERS[0][1]} />
      <Landscape dark={dark} />
      <SnowInDepth field={HEADER_SNOW} clock={snow} fall={fall} from={LAYERS[0][1]} />
    </>
  );
}

// ---- Icicles under the header's edge ----

type Icicle = { x: number; length: number; width: number };

function icicles(width: number): Icicle[] {
  const next = random(11);
  const list: Icicle[] = [];
  for (let x = 4; x < width - 4; x += 7 + next() * 9) {
    const long = next() < 0.22;
    list.push({ x, length: long ? 13 + next() * 6 : 4 + next() * 7, width: long ? 5 + next() * 2 : 3 + next() * 2.5 });
  }
  return list;
}

/** Icicles along the straight part of the header's bottom edge; two of the longest drip now and then. */
export function WinterIcicles() {
  const [width, setWidth] = useState(0);
  const list = useMemo(() => icicles(width), [width]);
  const drips = useMemo(() => [...list].sort((a, b) => b.length - a.length).slice(0, 2), [list]);
  const first = useSpin(3.8);
  const second = useSpin(5.3);
  return (
    <View pointerEvents="none" style={styles.icicles} onLayout={e => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {width > 0 ? (
        <Svg width={width} height={ICICLE_ROOM} viewBox={`0 0 ${width} ${ICICLE_ROOM}`}>
          <Defs>
            <LinearGradient id="winter-ice" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#ffffff" stopOpacity={0.98} />
              <Stop offset="0.55" stopColor="#bae6fd" stopOpacity={0.9} />
              <Stop offset="1" stopColor="#7dd3fc" stopOpacity={0.55} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={2.2} rx={1.1} fill="#ffffff" opacity={0.9} />
          {list.map(i => (
            <G key={i.x}>
              <Path d={`M${f1(i.x - i.width / 2)} 1Q${f1(i.x - i.width / 4)} ${f1(i.length * 0.55)} ${f1(i.x)} ${f1(i.length)}Q${f1(i.x + i.width / 4)} ${f1(i.length * 0.55)} ${f1(i.x + i.width / 2)} 1Z`} fill="url(#winter-ice)" />
              <Line x1={i.x - i.width * 0.18} y1={2} x2={i.x - 0.2} y2={i.length * 0.7} stroke="rgba(255,255,255,0.9)" strokeWidth={0.7} strokeLinecap="round" />
            </G>
          ))}
        </Svg>
      ) : null}
      {drips.map((d, i) => <Drip key={d.x} x={d.x} from={d.length} clock={i ? second : first} />)}
    </View>
  );
}

const ICICLE_ROOM = 20;

function Drip({ x, from, clock }: { x: number; from: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const p = clock.value;
    if (p < 0.6) return { opacity: p / 0.6, transform: [{ translateY: from - 2 }, { scale: 0.3 + (p / 0.6) * 0.7 }] };
    const q = (p - 0.6) / 0.25;
    if (q > 1) return { opacity: 0, transform: [{ translateY: from }, { scale: 1 }] };
    return { opacity: 1 - q, transform: [{ translateY: from - 2 + q * q * 30 }, { scale: 1 }] };
  });
  return <Animated.View style={[styles.drip, { left: x - 1.6 }, style]} />;
}

// ---- Snow over the whole home page ----

const PAGE_SECONDS = 44;
const PAGE_SNOW = snowField(33, [10, 6, 3], PAGE_SECONDS);

/** Snow falling in depth over the home page, in front of the cards (it never takes a touch). */
export function WinterSnowfall() {
  const { height } = useWindowDimensions();
  const pale = useDesign().scheme !== 'dark';
  const clock = useSpin(PAGE_SECONDS);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <SnowInDepth field={PAGE_SNOW} clock={clock} fall={height + 20} pale={pale} />
    </View>
  );
}

// ---- A cap of fresh snow on a card ----

const CAP_ROOM = 9; // how far the snow rises above the card's top edge

function capPath(width: number, radius: number, seed: number): string {
  const next = random(seed);
  const bumps = Array.from({ length: Math.max(3, Math.round(width / 70)) }, () => ({ at: 0.08 + next() * 0.84, size: 2 + next() * 5, wide: 4 + next() * 7 }));
  const start = radius * 0.3;
  const end = width - radius * 0.3;
  const corner = (x: number) => {
    const d = x < radius ? radius - x : x > width - radius ? x - (width - radius) : 0;
    return radius - Math.sqrt(Math.max(0, radius * radius - d * d));
  };
  const lumps = (x: number) => 3.2 + 1.6 * Math.sin(x * 0.05 + seed) + 1.1 * Math.sin(x * 0.13 + seed * 2);
  const taper = (x: number) => Math.min(1, (x - start) / 22, (end - x) / 22);
  const hang = (x: number) => bumps.reduce((sum, b) => sum + b.size * Math.exp(-(((x - b.at * width) / b.wide) ** 2)), 0);
  const topEdge: string[] = [];
  const underside: string[] = [];
  for (let x = start; x <= end + 0.01; x += 4) {
    const t = Math.max(0, taper(x));
    const edge = CAP_ROOM + corner(x);
    topEdge.push(`${f1(x)} ${f1(edge - lumps(x) * t - 0.6)}`);
    underside.unshift(`${f1(x)} ${f1(edge + (1.4 + hang(x)) * t)}`);
  }
  return `M${topEdge.join('L')}L${underside.join('L')}Z`;
}

/**
 * Wraps a card (or a bar): while Winter is on, fresh snow sits along its top edge like on a roof, with `glints`
 * (0 to 2) glinting on it. `style` goes on the wrapper, for a card whose width its parent sets.
 */
export function SnowCapped({ radius = radii.lg, seed = 1, glints = 2, style, children }: {
  radius?: number; seed?: number; glints?: 0 | 1 | 2; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const d = useDesign();
  const winter = d.festive === 'winter';
  // on the light page white snow on white cards would vanish: an ice-blue edge along its top and a deeper shadow
  const pale = d.scheme !== 'dark';
  const [size, setSize] = useState({ width: 0, height: 0 });
  const path = useMemo(() => (size.width ? capPath(size.width, radius, seed) : ''), [size.width, radius, seed]);
  if (!winter) return <>{children}</>;
  const id = `winter-cap-${seed}-${pale ? 'pale' : 'night'}`;
  return (
    <View style={style} onLayout={e => setSize({ width: Math.round(e.nativeEvent.layout.width), height: e.nativeEvent.layout.height })}>
      {children}
      {path && size.height > 0 ? (
        <View pointerEvents="none" style={[styles.cap, { top: -CAP_ROOM }]}>
          <Svg width={size.width} height={CAP_ROOM + radius} viewBox={`0 0 ${size.width} ${CAP_ROOM + radius}`}>
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={pale ? '#f2f9fe' : '#ffffff'} />
                <Stop offset="1" stopColor={pale ? '#a6d2f0' : '#d8ecf9'} />
              </LinearGradient>
            </Defs>
            <Path d={path} fill={pale ? 'rgba(3,105,161,0.42)' : 'rgba(12,74,110,0.3)'} transform="translate(0 1.6)" />
            {pale ? <Path d={path} fill="rgba(3,105,161,0.3)" transform="translate(0 -0.9)" /> : null}
            <Path d={path} fill={`url(#${id})`} />
          </Svg>
          {glints > 0 ? <Glint seconds={2.6} delay={seed * 0.4} style={{ left: size.width * (0.2 + (seed % 3) * 0.22), top: 0 }}><Sparkle size={8} color="#ffffff" /></Glint> : null}
          {glints > 1 ? <Glint seconds={3.3} delay={seed * 0.3 + 1} style={{ left: size.width * (0.72 - (seed % 2) * 0.16), top: 1 }}><Sparkle size={6} color="#e0f2fe" /></Glint> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute' },
  aurora: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  curtain: { position: 'absolute', left: '-8%', width: '116%', top: 0, bottom: 0, transformOrigin: 'bottom' },
  star: { position: 'absolute', backgroundColor: '#ffffff' },
  streak: {
    position: 'absolute', left: '8%', width: 70, height: 1.6, borderRadius: 1,
    backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(224,242,254,0.6) 70%, #ffffff 100%)',
  },
  moonSpot: { left: '58%', width: 30, height: 30 },
  moon: { position: 'absolute', left: 0, top: 0 },
  halo: {
    position: 'absolute', left: -25, top: -25, width: 80, height: 80, borderRadius: 40,
    backgroundImage: 'radial-gradient(circle, rgba(224,242,254,0.45) 0%, rgba(186,230,253,0.16) 40%, rgba(186,230,253,0) 70%)',
  },
  speck: { position: 'absolute', top: 0 },
  land: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 64 },
  home: { right: '11%', bottom: 15, width: 44, height: 34 },
  cabin: { width: 44, height: 34 },
  window: {
    position: 'absolute', left: 9, top: 21, width: 7, height: 6, borderRadius: 1, backgroundColor: '#fcd34d',
    boxShadow: '0px 0px 8px rgba(251,191,36,0.95)',
  },
  door: { position: 'absolute', left: 25, top: 22, width: 6, height: 12, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: 'rgba(251,191,36,0.55)' },
  smoke: { position: 'absolute', left: 28, top: -4, width: 8, height: 8 },
  puff: { position: 'absolute', left: 0, top: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(226,232,240,0.7)' },
  icicles: { position: 'absolute', left: radii.xl, right: radii.xl, bottom: -ICICLE_ROOM + 1, height: ICICLE_ROOM },
  drip: {
    position: 'absolute', top: 0, width: 3.2, height: 4.2, borderRadius: 2,
    backgroundColor: '#bae6fd', boxShadow: '0px 0px 3px rgba(125,211,252,0.9)',
  },
  cap: { position: 'absolute', left: 0, right: 0 },
});
