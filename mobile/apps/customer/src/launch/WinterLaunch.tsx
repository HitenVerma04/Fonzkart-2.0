// The launch while the Winter theme is on: a faint aurora over the top of the board, frost growing in from the four
// corners, quiet snow falling in depth (far flakes tiny, faint and slow, near ones larger, quicker and softly out of
// focus: see "Snow in depth" in ../festive/Winter.tsx) and a bank of snow rising along the bottom. The aurora keeps the
// board's clock; the snow has its own, slower one, so it falls at the same unhurried pace as on the home page. Only
// transforms and opacity move. On the light launch the snow is a soft ice blue and the frost is drawn in blue, or white
// would vanish into the pale sky.
import { memo, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { useSpin } from '../categoryArt/motion';
import { Aurora, AURORA_STRENGTH, snowField, SnowInDepth } from '../festive/Winter';

const TAU = Math.PI * 2;
const FROST = 150;
const BANK = 64;
// far, middle and near flakes; near ones fall three times per turn of the snow's clock
const SNOW_SECONDS = 36;
const SNOW = snowField(7, [18, 10, 4], SNOW_SECONDS);

function random(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Frost in a corner: fronds reaching out from it, each branching twice, like ice ferns on a window. */
function frostPath(): string {
  const next = random(5);
  const lines: string[] = [];
  const grow = (x: number, y: number, angle: number, length: number, depth: number) => {
    const steps = Math.max(2, Math.round(length / 9));
    const step = length / steps;
    let px = x;
    let py = y;
    let a = angle;
    for (let i = 1; i <= steps; i++) {
      a += (next() - 0.5) * 0.22;
      const nx = px + Math.cos(a) * step;
      const ny = py + Math.sin(a) * step;
      lines.push(`M${px.toFixed(1)} ${py.toFixed(1)}L${nx.toFixed(1)} ${ny.toFixed(1)}`);
      if (depth > 0 && i < steps) {
        const reach = length * (0.5 - (i / steps) * 0.38) * (0.7 + next() * 0.4);
        grow(nx, ny, a + 1.05, reach, depth - 1);
        grow(nx, ny, a - 1.05, reach * (0.75 + next() * 0.3), depth - 1);
      }
      px = nx;
      py = ny;
    }
  };
  for (const angle of [0.08, 0.42, 0.78, 1.12, 1.48]) grow(0, 0, angle, 70 + next() * 70, 2);
  return lines.join('');
}

const FROST_PATH = frostPath();

export const WinterLaunch = memo(function WinterLaunch({ width, height, dark, clock, sky, exit }: {
  width: number;
  height: number;
  dark: boolean;
  clock: SharedValue<number>;
  sky: SharedValue<number>;
  exit: SharedValue<number>;
  /** Seconds per turn of the board's clock. */
  loop: number;
}) {
  const frost = useSharedValue(0);
  const bank = useSharedValue(0);
  useEffect(() => {
    frost.value = withDelay(150, withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) }));
    bank.value = withDelay(300, withTiming(1, { duration: 1700, easing: Easing.out(Easing.quad) }));
  }, [frost, bank]);
  // The board's clock as a fraction of its turn, for the aurora.
  const drive = useDerivedValue(() => ((((clock.value + Math.PI / 2) / TAU) % 1) + 1) % 1);
  const snow = useSpin(SNOW_SECONDS);

  const fade = useAnimatedStyle(() => ({ opacity: sky.value * (1 - exit.value) }));
  const lights = useAnimatedStyle(() => ({ opacity: sky.value * (1 - exit.value) * AURORA_STRENGTH * (dark ? 1 : 0.8) }));
  const corners = useAnimatedStyle(() => ({ opacity: frost.value * (1 - exit.value), transform: [{ scale: 0.35 + frost.value * 0.65 }] }));
  const rise = useAnimatedStyle(() => ({ opacity: 1 - exit.value, transform: [{ translateY: (1 - bank.value) * BANK }] }));
  const frostInk = dark ? 'rgba(224,242,254,0.34)' : 'rgba(3,105,161,0.3)';

  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.sky, { height: height * 0.32 }, lights]}>
        <Aurora drive={drive} id="launch" height={height * 0.32} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade]}>
        <SnowInDepth field={SNOW} clock={snow} fall={height + 24} pale={!dark} />
      </Animated.View>
      {(['tl', 'tr', 'bl', 'br'] as const).map(corner => (
        <Animated.View key={corner} pointerEvents="none" style={[styles.corner, CORNER[corner], corners]} renderToHardwareTextureAndroid shouldRasterizeIOS>
          <Svg width={FROST} height={FROST} viewBox={`0 0 ${FROST} ${FROST}`}>
            <G transform={FLIP[corner]}>
              <Path d={FROST_PATH} stroke={frostInk} strokeWidth={1} strokeLinecap="round" fill="none" />
            </G>
          </Svg>
        </Animated.View>
      ))}
      <Animated.View pointerEvents="none" style={[styles.bank, rise]} renderToHardwareTextureAndroid shouldRasterizeIOS>
        <Svg width={width} height={BANK} viewBox={`0 0 400 ${BANK}`} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="launch-bank" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#ffffff" />
              <Stop offset="1" stopColor={dark ? '#b6d6ec' : '#d6ecfa'} />
            </LinearGradient>
          </Defs>
          <Path d="M0 64V30C30 20 62 28 96 22S158 10 196 20 262 34 300 24 368 12 400 18V64Z" fill={dark ? 'rgba(186,230,253,0.35)' : 'rgba(255,255,255,0.7)'} />
          <Path d="M0 64V40C34 33 70 40 110 36S180 28 222 36 300 44 338 37 386 32 400 34V64Z" fill="url(#launch-bank)" />
          <Path d="M0 40C34 33 70 40 110 36S180 28 222 36 300 44 338 37 386 32 400 34" stroke={dark ? 'rgba(255,255,255,0.9)' : 'rgba(3,105,161,0.25)'} strokeWidth={1.2} fill="none" />
        </Svg>
      </Animated.View>
    </>
  );
});

const CORNER = {
  tl: { left: 0, top: 0, transformOrigin: 'left top' },
  tr: { right: 0, top: 0, transformOrigin: 'right top' },
  bl: { left: 0, bottom: 0, transformOrigin: 'left bottom' },
  br: { right: 0, bottom: 0, transformOrigin: 'right bottom' },
} as const;

const FLIP = {
  tl: '',
  tr: `translate(${FROST} 0) scale(-1 1)`,
  bl: `translate(0 ${FROST}) scale(1 -1)`,
  br: `translate(${FROST} ${FROST}) scale(-1 -1)`,
} as const;

const styles = StyleSheet.create({
  sky: { position: 'absolute', left: 0, right: 0, top: 0 },
  corner: { position: 'absolute', width: FROST, height: FROST },
  bank: { position: 'absolute', left: 0, right: 0, bottom: 0, height: BANK },
});
