// The New Year theme's pictures, shared by the three apps: stars, fireworks, the city along the horizon with the year
// standing in it, and a string of little lights. Here they all stand still; the Customer app sets its fireworks and
// lights going (apps/customer/src/festive/NewYear.tsx). The shapes are worked out in @fonzkart/core (newYear.ts), which
// the website shares.
import { memo, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { CITY_HEIGHT, NUMERAL, burst, city, lightString, newYear, yearSign, type Burst } from '@fonzkart/core';

/** Room to leave under a header's own things for the city (and the year in it) to stand clear of them. */
export const CITY_ROOM = 74;

export type CityInk = { far: string; near: string; haze: string; hazeStrength: number };

/** The midnight sky and the city under it, in light and in dark mode. */
export const NIGHT: Record<'light' | 'dark', CityInk & { sky: string; top: string }> = {
  light: {
    top: '#0a0e30',
    sky: 'linear-gradient(180deg, #0a0e30 0%, #171b57 46%, #352f86 80%, #5a4596 100%)',
    far: '#2a2c74', near: '#0f1342', haze: '#ffcd82', hazeStrength: 0.34,
  },
  dark: {
    top: '#03040f',
    sky: 'linear-gradient(180deg, #03040f 0%, #090d2b 46%, #151846 80%, #262058 100%)',
    far: '#14173f', near: '#080b27', haze: '#ffc46e', hazeStrength: 0.26,
  },
};

function useWidth() {
  const [width, setWidth] = useState(0);
  return { width, onLayout: (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)) };
}

// ---- Stars ----

const dot = (x: number, y: number, r: number) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 -${r * 2} 0Z`;

/** A scatter of small stars over an area. */
export const Stars = memo(function Stars({ width, height, count = 28 }: { width: number; height: number; count?: number }) {
  const layers = useMemo(() => [0.3, 0.5, 0.75].map((opacity, layer) => ({
    opacity,
    path: Array.from({ length: count }, (_, i) => i).filter(i => i % 3 === layer)
      .map(i => dot(((i * 0.754877 + 0.13) % 1) * width, ((i * 0.569841 + 0.13) % 1) * height, 0.5 + layer * 0.15)).join(''),
  })), [width, height, count]);
  if (!width || !height) return null;
  return (
    <Svg width={width} height={height} style={styles.corner}>
      {layers.map(l => <Path key={l.opacity} d={l.path} fill="#ffffff" opacity={l.opacity} />)}
    </Svg>
  );
});

// ---- Fireworks ----

/** A spark's bright core, the colour of its trail, and of the glitter it leaves (white when left out). */
export type SparkInk = readonly [string, string, string?];
export const SPARKS = {
  gold: ['#ffe9b8', '#f3c766'], rose: ['#ffd9cf', '#f59a8b'], ice: ['#e3edff', '#8fb4ff'], violet: ['#ece0ff', '#b79bff'],
} as const satisfies Record<string, SparkInk>;

/** One layer of a firework `size` across: its trails, the sparks at their ends, or the glitter they leave. */
export const FireworkLayer = memo(function FireworkLayer({ art, layer, ink, size }: { art: Burst; layer: keyof Burst; ink: SparkInk; size: number }) {
  const id = `ny-trail-${ink[1].slice(1)}`;
  return (
    <Svg width={size} height={size} viewBox="-50 -50 100 100" style={styles.corner}>
      {layer === 'trails' ? (
        <>
          <Defs>
            <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={46}>
              <Stop offset={0.12} stopColor={ink[1]} stopOpacity={0} />
              <Stop offset={0.62} stopColor={ink[1]} stopOpacity={0.6} />
              <Stop offset={1} stopColor={ink[0]} stopOpacity={1} />
            </RadialGradient>
          </Defs>
          <Path d={art.trails} fill={`url(#${id})`} />
        </>
      ) : <Path d={art[layer]} fill={layer === 'sparks' ? ink[0] : ink[2] ?? '#ffffff'} />}
    </Svg>
  );
});

/** A firework at its widest, `size` across. */
export function StillFirework({ art, ink, size, style }: { art: Burst; ink: SparkInk; size: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[styles.place, { width: size, height: size }, style]}>
      <FireworkLayer art={art} layer="trails" ink={ink} size={size} />
      <FireworkLayer art={art} layer="sparks" ink={ink} size={size} />
    </View>
  );
}

// ---- The city and the year ----

const MARGIN = 4; // round the numerals, for the tube's thickness

/** The year as lit numerals, `height` tall, outlined so they read on anything. */
export const YearSign = memo(function YearSign({ year, height, outline }: { year: number; height: number; outline: string }) {
  const sign = useMemo(() => yearSign(year), [year]);
  const w = sign.width + MARGIN * 2;
  const h = NUMERAL.height + MARGIN * 2;
  return (
    <Svg width={(w * height) / NUMERAL.height} height={(h * height) / NUMERAL.height} viewBox={`0 0 ${w} ${h}`}>
      {([[outline, 7.5], ['#e9b85a', 5], ['#fff4d6', 1.7]] as const).map(([stroke, strokeWidth]) => (
        <G key={strokeWidth} stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {sign.digits.map(d => <Path key={d.x} d={d.path} transform={`translate(${d.x + MARGIN} ${MARGIN})`} />)}
        </G>
      ))}
    </Svg>
  );
});

const HAZE = 112;

/** Along the bottom of its parent: the glow over the city, the city, and (with `sign`, its height) the year standing in it, `right` px from the edge. */
export const Skyline = memo(function Skyline({ ink, sign = 32, right = 22 }: { ink: CityInk; sign?: number; right?: number }) {
  const { width, onLayout } = useWidth();
  const year = newYear();
  const signWidth = Math.round(((yearSign(year).width + MARGIN * 2) * sign) / NUMERAL.height);
  const from = width - right - signWidth;
  const art = useMemo(() => (width ? city(width, sign ? { from: from - 6, to: from + signWidth + 6 } : undefined) : null), [width, sign, from, signWidth]);
  const id = `ny-haze-${width}-${ink.near.slice(1)}`;
  return (
    <View pointerEvents="none" style={styles.skyline} onLayout={onLayout}>
      {art ? (
        <Svg width={width} height={HAZE} viewBox={`0 0 ${width} ${HAZE}`}>
          <Defs>
            <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={1} gradientTransform={`translate(${width / 2} ${HAZE}) scale(${width * 0.7} ${HAZE})`}>
              <Stop offset={0} stopColor={ink.haze} stopOpacity={ink.hazeStrength} />
              <Stop offset={0.72} stopColor={ink.haze} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={HAZE} fill={`url(#${id})`} />
          <G transform={`translate(0 ${HAZE - CITY_HEIGHT})`}>
            <Path d={art.far} fill={ink.far} />
            <Path d={art.lines} stroke={ink.near} strokeWidth={0.7} fill="none" />
            <Path d={art.near} fill={ink.near} />
            <Path d={art.windows[0]} fill="#ffd88a" opacity={0.75} />
            <Path d={art.windows[1]} fill="#ffe9bd" opacity={0.5} />
          </G>
        </Svg>
      ) : null}
      {sign ? <View style={[styles.sign, { right }]}><YearSign year={year} height={sign} outline={ink.near} /></View> : null}
    </View>
  );
});

// ---- A string of little lights ----

const LIGHTS = {
  dark: { wire: 'rgba(255,255,255,0.34)', cap: '#7c7f92', bulbs: ['#ffe2a0', '#fff1cf', '#ffc9b3'], halo: 0.5 },
  light: { wire: 'rgba(47,42,110,0.55)', cap: '#37327f', bulbs: ['#e9a92c', '#f4c14e', '#e8836b'], halo: 0.38 },
} as const;
const STRING_ROOM = 22;

const bulbPath = (x: number, y: number) => `M${x} ${y + 1.4}c1.9 0 2.3 1.6 2.1 2.9c-0.2 1.4 -1.1 2.7 -2.1 3.3c-1 -0.6 -1.9 -1.9 -2.1 -3.3c-0.2 -1.3 0.2 -2.9 2.1 -2.9z`;

/**
 * A string of little lights hung along the top edge of whatever it lies over, starting `inset` px in from each end.
 * `flat` is for something with its title close to the top: a flatter string that starts a little above the edge.
 * `Glow` wraps the two sets of lit bulbs, so an app can let them brighten and rest in turn; without it all stay lit.
 */
export const LightString = memo(function LightString({ inset, dark, flat, Glow }: {
  inset: number; dark: boolean; flat?: boolean; Glow?: ComponentType<{ set: 0 | 1; children: ReactNode }>;
}) {
  const { width, onLayout } = useWidth();
  const string = useMemo(() => lightString(width, inset, flat ? { sag: 3 } : undefined), [width, inset, flat]);
  const look = LIGHTS[dark ? 'dark' : 'light'];
  const frame = { width, height: STRING_ROOM, viewBox: `0 0 ${width} ${STRING_ROOM}`, style: styles.corner };
  const lit = (set?: 0 | 1) => (
    <Svg {...frame}>
      <Defs>
        {look.bulbs.map(color => (
          <RadialGradient key={color} id={`ny-halo-${color.slice(1)}`} cx="50%" cy="50%" r="50%">
            <Stop offset={0} stopColor={color} stopOpacity={look.halo} />
            <Stop offset={1} stopColor={color} stopOpacity={0} />
          </RadialGradient>
        ))}
      </Defs>
      {string.bulbs.map((b, i) => (set === undefined || i % 2 === set ? (
        <G key={b.x}>
          <Circle cx={b.x} cy={b.y + 4} r={8} fill={`url(#ny-halo-${look.bulbs[i % 3]!.slice(1)})`} />
          <Path d={bulbPath(b.x, b.y)} fill={look.bulbs[i % 3]} />
          <Circle cx={b.x - 0.6} cy={b.y + 3.4} r={0.55} fill="#ffffff" opacity={0.9} />
        </G>
      ) : null))}
    </Svg>
  );
  return (
    <View pointerEvents="none" style={[styles.string, flat && styles.stringAbove]} onLayout={onLayout}>
      {string.wire ? (
        <>
          <Svg {...frame}>
            <Path d={string.wire} stroke={look.wire} strokeWidth={1} fill="none" />
            {string.bulbs.map((b, i) => (
              <G key={b.x}>
                <Rect x={b.x - 0.9} y={b.y - 0.3} width={1.8} height={2} rx={0.5} fill={look.cap} />
                {Glow ? <Path d={bulbPath(b.x, b.y)} fill={look.bulbs[i % 3]} opacity={0.45} /> : null}
              </G>
            ))}
          </Svg>
          {Glow ? <><Glow set={0}>{lit(0)}</Glow><Glow set={1}>{lit(1)}</Glow></> : lit()}
        </>
      ) : null}
    </View>
  );
});

// ---- The whole night, standing still ----

// Where its fireworks stand: % across and down.
const STILL_SHOW = [
  { x: 61, y: 19, size: 96, strength: 0.6, ink: SPARKS.gold, art: burst(5) },
  { x: 38, y: 67, size: 54, strength: 0.45, ink: SPARKS.rose, art: burst(3) },
  { x: 95, y: 63, size: 50, strength: 0.4, ink: SPARKS.ice, art: burst(11) },
];

/** What a header stands on, filling its parent: the sky, stars, a few fireworks, the city with the year, and lights hung under its rounded edge. */
export const NewYearNight = memo(function NewYearNight({ dark, radius }: { dark: boolean; radius: number }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ink = NIGHT[dark ? 'dark' : 'light'];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}
      onLayout={e => setSize({ width: Math.round(e.nativeEvent.layout.width), height: Math.round(e.nativeEvent.layout.height) })}>
      <View style={[StyleSheet.absoluteFill, styles.night, { backgroundImage: ink.sky, borderBottomLeftRadius: radius, borderBottomRightRadius: radius }]}>
        <Stars width={size.width} height={Math.round(size.height * 0.7)} />
        {STILL_SHOW.map(f => (
          <StillFirework key={f.x} art={f.art} ink={f.ink} size={f.size}
            style={{ left: (size.width * f.x) / 100 - f.size / 2, top: (size.height * f.y) / 100 - f.size / 2, opacity: size.height ? f.strength : 0 }} />
        ))}
        <Skyline ink={ink} />
      </View>
      <View style={styles.under}><LightString inset={radius} dark={dark} /></View>
    </View>
  );
});

const styles = StyleSheet.create({
  place: { position: 'absolute' },
  corner: { position: 'absolute', left: 0, top: 0 },
  night: { overflow: 'hidden' },
  under: { position: 'absolute', left: 0, right: 0, bottom: -STRING_ROOM, height: STRING_ROOM },
  skyline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: HAZE },
  sign: { position: 'absolute', bottom: 2 },
  string: { position: 'absolute', left: 0, right: 0, top: 0, height: STRING_ROOM },
  stringAbove: { top: -3 },
});
