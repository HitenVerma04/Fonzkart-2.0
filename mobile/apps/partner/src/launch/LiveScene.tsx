// The launch intro's picture: the doodle wall of doodles.ts over the whole screen (every doodle at once), and over it
// the warehouse of scene.ts on a soft patch of paper with its moving pieces: parcels along the conveyor, the forklift
// at work and the two delivery partners (one riding out, one riding home). Each JS start draws one picture
// (launchVariant), and the app's screens build their quieter walls from the same seed. Only transforms and opacity
// animate, all on the native driver; nothing moves when the phone asks for reduced motion.
import { memo, useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { DoodleWall } from './DoodleWall';
import {
  INK, PAINT, PAPER, PARCEL_BOX, SPRITE, footprint, forkliftSprite, iso, parcelSprite, riderSprite, ridersOf, staticScene, variantFor,
  type Pt, type Rect, type Shape, type Variant,
} from './scene';

/** This start's picture: the time of day now and a fresh shuffle. */
export const launchVariant: Variant = variantFor(new Date());

const BELT = 1100; // a parcel's run along the conveyor
const LIFT = 1000; // the forklift, one way
const BELT_RUN: { from: [number, number, number]; to: [number, number, number] } = { from: [-10, -28, 7], to: [48, -28, 7] };
const PARCELS = [0, 1 / 3, 2 / 3];
const LIFT_RUN: { from: Pt; to: Pt } = { from: [18, -6], to: [44, -6] };
/** The middle of the warehouse in the picture, and where it sits on the screen (share of the height). */
const MIDDLE: Pt = [180, 290];
const MIDDLE_AT = 0.45;

export function Paths({ shapes }: { shapes: Shape[] }) {
  return (
    <>
      {shapes.map((s, i) => (
        <Path key={i} d={s.d} fill={s.paint === 'none' ? 'none' : PAINT[s.paint]}
          stroke={s.ink === 'none' ? 'none' : INK[s.ink]} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </>
  );
}

export const LiveScene = memo(function LiveScene({ width, height, duration, clear, sceneOpacity, sceneScale }: {
  width: number;
  height: number;
  /** Over this long the riders each cover their stretch of road once. */
  duration: number;
  /** More screen areas the doodle wall leaves empty (the wordmark card). */
  clear?: Rect[];
  /** The warehouse layer comes in on its own, after the wall. */
  sceneOpacity?: Animated.AnimatedInterpolation<number>;
  sceneScale?: Animated.AnimatedInterpolation<number>;
}) {
  const art = useMemo(() => ({
    scene: staticScene(launchVariant),
    riders: ridersOf(launchVariant).map(r => ({ ...r, shapes: riderSprite(r.heading) })),
    parcel: parcelSprite(),
    forklift: forkliftSprite(),
  }), []);

  const ride = useRef(new Animated.Value(0)).current;
  const belt = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;
    let running: Animated.CompositeAnimation[] = [];
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then(reduce => {
      if (cancelled || reduce) return;
      const native = { useNativeDriver: true };
      running = [
        Animated.timing(ride, { toValue: 1, duration, easing: Easing.linear, ...native }),
        Animated.loop(Animated.timing(belt, { toValue: 1, duration: BELT, easing: Easing.linear, ...native })),
        Animated.loop(Animated.sequence([
          Animated.timing(lift, { toValue: 1, duration: LIFT, easing: Easing.inOut(Easing.quad), ...native }),
          Animated.delay(120),
          Animated.timing(lift, { toValue: 0, duration: LIFT, easing: Easing.inOut(Easing.quad), ...native }),
          Animated.delay(120),
        ])),
      ];
      running.forEach(a => a.start());
    });
    return () => {
      cancelled = true;
      running.forEach(a => a.stop());
    };
  }, [belt, duration, lift, ride]);

  // The warehouse at the screen's width on a phone (never too big on a wide screen), a little above the middle.
  const k = Math.min(width / 360, height / 600);
  const ox = width / 2 - MIDDLE[0] * k;
  const oy = height * MIDDLE_AT - MIDDLE[1] * k;
  const screen = (p: Pt): Pt => [ox + p[0] * k, oy + p[1] * k];

  // The wall leaves the warehouse, the sun or moon, the roads and the wordmark free.
  const wallClear = useMemo(() => {
    const out: Rect[] = [...(clear ?? [])];
    const { rects, roads } = footprint(launchVariant);
    for (const r of rects) {
      const [x, y] = screen([r.x, r.y]);
      out.push({ x, y, w: r.w * k, h: r.h * k });
    }
    for (const road of roads) {
      const len = Math.hypot(road.to[0] - road.from[0], road.to[1] - road.from[1]);
      const half = (road.half + 6) * k;
      for (let d = 0; d <= len; d += 12) {
        const t = d / len;
        const [x, y] = screen([road.from[0] + (road.to[0] - road.from[0]) * t, road.from[1] + (road.to[1] - road.from[1]) * t]);
        if (x < -half || y < -half || x > width + half || y > height + half) break;
        out.push({ x: x - half, y: y - half, w: half * 2, h: half * 2 });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, clear]);

  /** A sprite placed with its ground point on picture point `p`. */
  const place = (p: Pt, box: { w: number; h: number; anchor: Pt }) => ({
    position: 'absolute' as const,
    left: ox + (p[0] - box.anchor[0]) * k,
    top: oy + (p[1] - box.anchor[1]) * k,
    width: box.w * k,
    height: box.h * k,
  });
  /** Moves from a to b as `t` goes 0 → 1. */
  const along = (a: Pt, b: Pt, t: Animated.AnimatedInterpolation<number>) => [
    { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, (b[0] - a[0]) * k] }) },
    { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, (b[1] - a[1]) * k] }) },
  ];
  const sprite = (shapes: Shape[], box: { w: number; h: number }) => (
    <Svg width={box.w * k} height={box.h * k} viewBox={`0 0 ${box.w} ${box.h}`}>
      <Paths shapes={shapes} />
    </Svg>
  );

  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: PAPER }} pointerEvents="none">
      <DoodleWall width={width} height={height} seed={launchVariant.seed} pick="all" strength={0.9} clear={wallClear} />

      <Animated.View style={{ position: 'absolute', left: 0, top: 0, width, height, opacity: sceneOpacity ?? 1, transform: sceneScale ? [{ scale: sceneScale }] : [] }}>
        <Svg width={width} height={height} viewBox={`${-ox / k} ${-oy / k} ${width / k} ${height / k}`}>
          {/* a soft patch of paper under the warehouse, fading into the wall */}
          <Defs>
            <RadialGradient id="fz-launch-halo" cx="182" cy="290" rx="178" ry="132" fx="182" fy="290" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={PAPER} stopOpacity="1" />
              <Stop offset="0.62" stopColor={PAPER} stopOpacity="0.96" />
              <Stop offset="1" stopColor={PAPER} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="182" cy="290" rx="178" ry="132" fill="url(#fz-launch-halo)" />
          <Paths shapes={art.scene} />
        </Svg>

        {PARCELS.map(phase => {
          const t = Animated.modulo(Animated.add(belt, phase), 1);
          const a = iso(...BELT_RUN.from), b = iso(...BELT_RUN.to);
          return (
            <Animated.View key={phase} style={[place(a, PARCEL_BOX), {
              opacity: t.interpolate({ inputRange: [0, 0.12, 0.88, 1], outputRange: [0, 1, 1, 0] }),
              transform: along(a, b, t.interpolate({ inputRange: [0, 1], outputRange: [0, 1] })),
            }]}>
              {sprite(art.parcel, PARCEL_BOX)}
            </Animated.View>
          );
        })}

        {(() => {
          const a = iso(...LIFT_RUN.from), b = iso(...LIFT_RUN.to);
          return (
            <Animated.View style={[place(a, SPRITE), { transform: along(a, b, lift.interpolate({ inputRange: [0, 1], outputRange: [0, 1] })) }]}>
              {sprite(art.forklift, SPRITE)}
            </Animated.View>
          );
        })()}

        {art.riders.map(r => {
          const a = iso(...r.from), b = iso(...r.to);
          // The rider going out starts at the door and gets most of the way; the one coming home is halfway and
          // reaches the door.
          const progress = ride.interpolate({ inputRange: [0, 1], outputRange: r.out ? [0.02, 0.72] : [0.5, 1.2] });
          return (
            <Animated.View key={r.heading} style={[place(a, SPRITE), {
              opacity: progress.interpolate({
                inputRange: r.out ? [0, 0.08, 1] : [0, 0.94, 1],
                outputRange: r.out ? [0, 1, 1] : [1, 1, 0],
                extrapolate: 'clamp',
              }),
              transform: along(a, b, progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' })),
            }]}>
              {sprite(r.shapes, SPRITE)}
            </Animated.View>
          );
        })}
      </Animated.View>
    </View>
  );
});
