// The home screen's background: a faint line drawing of a Fonzkart factory, behind everything. Devices arrive, are
// tested, repaired, packed and sent out, one station under the other. Scrolling the page travels through it, slower than
// the content, reaching the last station at the end of the page; scrolling back returns to the first.
//
// Between the stations, faint doodles (the same pen-line set as the Partner app's backgrounds: phones and gadgets,
// prices and payouts, repairs, pickups) drift a little, in three layers that each move on their own slow loop. Gears
// that touch mesh: their teeth interlock with a small gap and never cross.
//
// Kept light on purpose: the stations are still drawings, the only moving parts are a few small views (transforms and
// opacity), a station's parts run only while it is on screen, the doodles are three drawings moved as a whole, and
// scrolling moves the whole layer as one view on the UI thread.
import { memo, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { doodleLayers, type DoodleRect as Rect, type Wall } from '@fonzkart/core';
import { useColors } from '@fonzkart/ui';
import { ArtActivity, useSpin } from '../categoryArt/motion';

const WIDTH = 390; // the drawings' design size
const STATION = 320;
const STATIONS = 5;
const TOP = 170; // the first station starts just under the header
const BOTTOM = 120; // the last station stops clear of the tab bar
const INK = 0.17; // how strongly the lines show
const CYCLE = 14; // seconds for the clock to go round: every moving part repeats within it

type Part = { clock: SharedValue<number>; ink: string; k: number };

/**
 * A gear: its centre, its teeth and their circular pitch (gears that mesh share it), how many turns it makes per clock
 * cycle and where it starts (degrees). A tooth rises ADDENDUM × pitch above the pitch circle and its root sits
 * DEDENDUM × pitch below it, so the teeth of two meshing gears interlock without touching.
 */
type GearSpec = { cx: number; cy: number; teeth: number; pitch: number; turns: number; phase: number };
const ADDENDUM = 0.25;
const DEDENDUM = 0.4;
const BACKLASH = 0.1; // extra distance between meshing gears, in pitches: a clear gap between the teeth

const pitchRadius = (g: { teeth: number; pitch: number }) => (g.pitch * g.teeth) / (Math.PI * 2);
const outerRadius = (g: { teeth: number; pitch: number }) => pitchRadius(g) + ADDENDUM * g.pitch;

/**
 * The gear that meshes with `a`, with `teeth` teeth, placed at `angle` degrees from it: it turns the other way, as
 * much slower as it has more teeth, and starts with a gap where `a`'s tooth comes in (checked over a full cycle: the
 * outlines keep at least a pixel apart).
 */
function meshWith(a: GearSpec, teeth: number, angle: number): GearSpec {
  const distance = pitchRadius(a) + pitchRadius({ teeth, pitch: a.pitch }) + BACKLASH * a.pitch;
  const rad = (angle * Math.PI) / 180;
  const stepA = 360 / a.teeth, stepB = 360 / teeth;
  const fracA = ((((angle - a.phase) / stepA) % 1) + 1) % 1;
  return {
    cx: a.cx + Math.cos(rad) * distance,
    cy: a.cy + Math.sin(rad) * distance,
    teeth,
    pitch: a.pitch,
    turns: (-a.turns * a.teeth) / teeth,
    phase: angle + 180 - stepB * (0.5 - fracA),
  };
}

/** The outline of a gear, centred on (R, R) where R is its outer radius. */
function gearPath(g: GearSpec) {
  const R = outerRadius(g);
  const root = pitchRadius(g) - DEDENDUM * g.pitch;
  const points: string[] = [];
  const step = (Math.PI * 2) / g.teeth;
  for (let i = 0; i < g.teeth; i += 1) {
    const a = i * step;
    ([[a - step * 0.27, root], [a - step * 0.11, R], [a + step * 0.11, R], [a + step * 0.27, root]] as const).forEach(([t, r]) => {
      points.push(`${(R + Math.cos(t) * r).toFixed(1)} ${(R + Math.sin(t) * r).toFixed(1)}`);
    });
  }
  return `M${points.join('L')}Z`;
}

// The gearbox at the first station (12 and 6 teeth) and the workshop's big pair (16 and 10).
const GEARBOX: GearSpec = { cx: 292, cy: 126, teeth: 12, pitch: (Math.PI * 2 * 40) / 12, turns: 1, phase: 0 };
const GEARBOX_SMALL = meshWith(GEARBOX, 6, 33);
const WORKSHOP: GearSpec = { cx: 150, cy: 204, teeth: 16, pitch: (Math.PI * 2 * 66) / 16, turns: 1, phase: 0 };
const WORKSHOP_SMALL = meshWith(WORKSHOP, 10, -5);

/** Around a gear, for keeping the doodles off it. */
const around = (g: GearSpec): Rect => {
  const r = outerRadius(g) + 3;
  return { x: g.cx - r, y: g.cy - r, w: r * 2, h: r * 2 };
};

/** What each station draws (design units), so the doodles keep off it. */
const DRAWN: Rect[][] = [
  [{ x: 20, y: 196, w: 350, h: 100 }, { x: 34, y: 112, w: 84, h: 110 }, { x: 234, y: 64, w: 148, h: 144 }],
  [{ x: 20, y: 196, w: 350, h: 100 }, { x: 110, y: 90, w: 164, h: 146 }],
  [{ x: 18, y: 282, w: 354, h: 14 }, { x: 18, y: 46, w: 182, h: 74 }, { x: 278, y: 34, w: 96, h: 104 },
    { x: 204, y: 34, w: 52, h: 44 }, around(WORKSHOP), around(WORKSHOP_SMALL)],
  [{ x: 20, y: 196, w: 350, h: 100 }, { x: 136, y: 72, w: 114, h: 164 }, { x: 300, y: 128, w: 72, h: 96 }],
  [{ x: 18, y: 40, w: 356, h: 96 }, { x: 238, y: -6, w: 60, h: 70 }, { x: 18, y: 284, w: 354, h: 12 }, { x: 54, y: 200, w: 212, h: 90 }],
];

/** The doodles a buyer or seller would recognise: devices, prices and payouts, repairs, the pickup at the door. */
const CUSTOMER_DOODLES = [
  'quote', 'scanPay', 'secondLife', 'payout', 'inspect', 'doorstep', 'route',
  'phone', 'phoneCheck', 'crackedPhone', 'phoneBack', 'laptop', 'tablet', 'watch', 'earbuds', 'camera', 'battery',
  'plug', 'simCard', 'headset', 'wrench', 'magnifier', 'shield', 'lock', 'rupeeBubble', 'coins', 'wallet', 'piggyBank',
  'priceTag', 'cart', 'bag', 'handshake', 'thumbsUp', 'rating', 'chat', 'bell', 'recycle', 'leaf', 'sprout', 'cloud',
  'pin', 'house', 'scooter', 'parcel', 'calendar', 'clock', 'fTile',
];

/** A new layout of the doodles each time the app starts (the same while it runs). */
const DOODLE_SEED = Math.floor(Math.random() * 100000);

/** The doodle layers' slow loops: seconds per loop, and where each starts. */
const DRIFT = [{ seconds: 19, start: 0 }, { seconds: 23, start: 0.35 }, { seconds: 29, start: 0.7 }];

export const FactoryBackground = memo(function FactoryBackground({ scrollY, contentHeight }: { scrollY: SharedValue<number>; contentHeight: SharedValue<number> }) {
  const colors = useColors();
  const { width, height: viewport } = useWindowDimensions();
  const scene = Math.min(width, 640);
  const k = scene / WIDTH;
  const station = STATION * k;
  const total = TOP + station * STATIONS + BOTTOM;

  // The page's whole scroll range maps onto the whole factory.
  const shift = useDerivedValue(() => {
    const range = Math.max(1, contentHeight.value - viewport);
    const y = Math.min(Math.max(scrollY.value, 0), range);
    return (-y / range) * Math.max(0, total - viewport);
  });
  const travel = useAnimatedStyle(() => ({ transform: [{ translateY: shift.value }] }));

  const ink = `${colors.green}2b`;
  const left = (width - scene) / 2;
  const place = { size: scene, left, color: colors.green, ink, shift, viewport };

  // The doodles over the whole scene, off the stations' drawings, in three layers.
  const layers = useMemo(() => {
    const clear = DRAWN.flatMap((rects, index) => rects.map(r => ({
      x: left + r.x * k, y: TOP + index * station + r.y * k, w: r.w * k, h: r.h * k,
    })));
    return doodleLayers({
      width, height: total, seed: DOODLE_SEED, pick: CUSTOMER_DOODLES.length, only: CUSTOMER_DOODLES, clear,
      size: 0.78 * Math.min(1.25, Math.max(0.9, k)), density: 0.2, waves: false, layers: DRIFT.length,
    });
  }, [width, total, left, k, station]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.scene, { height: total }, travel]}>
        {layers.map((wall, i) => (
          <DoodleLayer key={i} wall={wall} width={width} height={total} color={colors.green} drift={DRIFT[i]!} />
        ))}

        {/* Collection: devices come down the chute onto the belt */}
        <Station {...place} index={0} d={`${BELT} M40 118h72l-18 62h-36z M60 180v38 M240 70h136v132H240z`}>
          {part => (
            <>
              <Gear part={part} gear={GEARBOX} color={colors.green} />
              <Gear part={part} gear={GEARBOX_SMALL} color={colors.green} />
              <Riders part={part} shape="phone" count={3} />
            </>
          )}
        </Station>

        {/* Testing: a scanner reads each device */}
        <Station {...place} index={1} d={`${BELT} M126 232V96h132v136 M116 96h152 M176 96v22h32V96`}>
          {part => (
            <>
              <Beam part={part} />
              <Riders part={part} shape="phone" count={3} offset={0.15} />
            </>
          )}
        </Station>

        {/* Repair: the workshop's big gears */}
        <Station {...place} index={2} d="M24 290H366 M22 52h118v62h54 M368 40v92h-84 M210 40h40v32h-40z">
          {part => (
            <>
              <Gear part={part} gear={WORKSHOP} color={colors.green} />
              <Gear part={part} gear={WORKSHOP_SMALL} color={colors.green} />
            </>
          )}
        </Station>

        {/* Packing: a press closes each box */}
        <Station {...place} index={3} d={`${BELT} M152 232V78h82v154 M142 78h102 M306 218v-46h60v46z M318 172v-38h40v38z`}>
          {part => (
            <>
              <Press part={part} />
              <Riders part={part} shape="box" count={3} offset={0.3} />
            </>
          )}
        </Station>

        {/* Dispatch: out to the customer */}
        <Station {...place} index={4} d="M24 130l50-38v38l50-38v38l50-38v38h60V54h26v76h156 M24 292H366 M60 272v-66h122v66 M182 228h52l26 24v20h-78">
          {part => (
            <>
              <Smoke part={part} x={250} y={46} />
              <Wheel part={part} x={84} y={260} color={colors.green} />
              <Wheel part={part} x={206} y={260} color={colors.green} />
            </>
          )}
        </Station>
      </Animated.View>
    </View>
  );
});

function Station({ index, d, size, left, color, ink, shift, viewport, children }: {
  index: number;
  d: string;
  size: number;
  left: number;
  color: string;
  ink: string;
  shift: SharedValue<number>;
  viewport: number;
  children: (part: Part) => ReactNode;
}) {
  const k = size / WIDTH;
  const height = k * STATION;
  const top = TOP + index * height;
  const factory = useContext(ArtActivity);
  const active = useSharedValue(true);
  useAnimatedReaction(() => factory.value && top + shift.value < viewport && top + height + shift.value > 0, (on, previous) => {
    if (on !== previous) active.value = on;
  });
  return (
    <View style={{ position: 'absolute', top, left, width: size, height }}>
      <Svg width={size} height={height} viewBox={`0 0 ${WIDTH} ${STATION}`}>
        <Path d={d} stroke={color} strokeOpacity={INK} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
      <ArtActivity.Provider value={active}>
        <MovingParts ink={ink} k={k}>{children}</MovingParts>
      </ArtActivity.Provider>
    </View>
  );
}

/** A station's moving parts, on a clock that stops when the station is off screen. */
function MovingParts({ ink, k, children }: { ink: string; k: number; children: (part: Part) => ReactNode }) {
  const clock = useSpin(CYCLE);
  return <>{children({ clock, ink, k })}</>;
}

const BELT = 'M24 232H366 M24 244H366 M60 244v48 M330 244v48 M44 292h32 M314 292h32';

function Gear({ part, gear, color }: { part: Part; gear: GearSpec; color: string }) {
  const { clock, k } = part;
  const { turns, phase } = gear;
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${phase + clock.value * 360 * turns}deg` }] }));
  const R = outerRadius(gear);
  const pad = 1; // room for the pen
  const size = (R + pad) * 2 * k;
  const d = useMemo(() => gearPath(gear), [gear]);
  return (
    <Animated.View style={[styles.place, { left: (gear.cx - R - pad) * k, top: (gear.cy - R - pad) * k, width: size, height: size }, spin]}>
      <Svg width={size} height={size} viewBox={`-${pad} -${pad} ${(R + pad) * 2} ${(R + pad) * 2}`}>
        <Path d={d} stroke={color} strokeOpacity={INK} strokeWidth={1.5} strokeLinejoin="round" fill="none" />
        <Circle cx={R} cy={R} r={pitchRadius(gear) * 0.3} stroke={color} strokeOpacity={INK} strokeWidth={1.5} fill="none" />
      </Svg>
    </Animated.View>
  );
}

/**
 * One layer of the doodles, drifting a few pixels round a slow loop of its own, so the three layers never move
 * together and nothing jumps out.
 */
const DoodleLayer = memo(function DoodleLayer({ wall, width, height, color, drift }: {
  wall: Wall; width: number; height: number; color: string; drift: { seconds: number; start: number };
}) {
  const clock = useSpin(drift.seconds);
  const float = useAnimatedStyle(() => {
    const a = (clock.value + drift.start) * Math.PI * 2;
    return { transform: [{ translateX: Math.sin(a) * 3 }, { translateY: Math.cos(a) * 4 }] };
  });
  const pen = 1.25 * Math.min(1, Math.max(0.8, wall.scale));
  return (
    <Animated.View style={[styles.place, { left: 0, top: 0, width, height }, float]}>
      <Svg width={width} height={height}>
        {wall.tint ? <Path d={wall.tint} fill={color} fillOpacity={0.05} /> : null}
        {wall.solid ? <Path d={wall.solid} fill={color} fillOpacity={0.2} /> : null}
        {wall.line ? <Path d={wall.line} fill="none" stroke={color} strokeOpacity={0.18} strokeWidth={pen} strokeLinecap="round" strokeLinejoin="round" /> : null}
        {wall.spark ? <Path d={wall.spark} fill="none" stroke={color} strokeOpacity={0.14} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" /> : null}
      </Svg>
    </Animated.View>
  );
});

/** Devices or boxes riding along a station's belt, appearing at one end and fading at the other. */
function Riders({ part, shape, count, offset = 0 }: { part: Part; shape: 'phone' | 'box'; count: number; offset?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => <Rider key={i} part={part} shape={shape} phase={offset + i / count} />)}
    </>
  );
}

function Rider({ part, shape, phase }: { part: Part; shape: 'phone' | 'box'; phase: number }) {
  const { clock, ink, k } = part;
  const w = (shape === 'phone' ? 15 : 26) * k;
  const h = (shape === 'phone' ? 28 : 22) * k;
  const ride = useAnimatedStyle(() => {
    const t = (clock.value * 2 + phase) % 1;
    return { opacity: Math.min(1, Math.sin(t * Math.PI) * 4), transform: [{ translateX: (30 + t * 310) * k }] };
  });
  return <Animated.View style={[styles.rider, { top: 232 * k - h, width: w, height: h, borderRadius: shape === 'phone' ? 3 : 2, borderColor: ink }, ride]} />;
}

function Beam({ part }: { part: Part }) {
  const { clock, ink, k } = part;
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: Math.sin(clock.value * Math.PI * 8) * 48 * k }] }));
  return <Animated.View style={[styles.place, { left: 192 * k, top: 118 * k, width: 1.5, height: 110 * k, backgroundColor: ink }, sweep]} />;
}

function Press({ part }: { part: Part }) {
  const { clock, ink, k } = part;
  const stamp = useAnimatedStyle(() => ({ transform: [{ translateY: (Math.sin(clock.value * Math.PI * 12) + 1) * 26 * k }] }));
  return (
    <Animated.View style={[styles.place, { left: 176 * k, top: 86 * k, width: 34 * k, alignItems: 'center' }, stamp]}>
      <View style={{ width: 1.5, height: 56 * k, backgroundColor: ink }} />
      <View style={{ width: 34 * k, height: 10 * k, borderRadius: 2, borderWidth: 1.5, borderColor: ink }} />
    </Animated.View>
  );
}

function Wheel({ part, x, y, color }: { part: Part; x: number; y: number; color: string }) {
  const { clock, k } = part;
  const roll = useAnimatedStyle(() => ({ transform: [{ rotate: `${clock.value * 360 * 3}deg` }] }));
  const size = 24 * k;
  return (
    <Animated.View style={[styles.place, { left: x * k, top: y * k, width: size, height: size }, roll]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Circle cx={12} cy={12} r={11} stroke={color} strokeOpacity={INK} strokeWidth={1.5} fill="none" />
        <Path d="M12 3v18M3 12h18" stroke={color} strokeOpacity={INK} strokeWidth={1.2} />
      </Svg>
    </Animated.View>
  );
}

function Smoke({ part, x, y }: { part: Part; x: number; y: number }) {
  return (
    <>
      {[0, 1 / 3, 2 / 3].map(phase => <Puff key={phase} part={part} x={x} y={y} phase={phase} />)}
    </>
  );
}

function Puff({ part, x, y, phase }: { part: Part; x: number; y: number; phase: number }) {
  const { clock, ink, k } = part;
  const rise = useAnimatedStyle(() => {
    const t = (clock.value * 3 + phase) % 1;
    return { opacity: Math.sin(t * Math.PI), transform: [{ translateY: -t * 44 * k }, { translateX: t * 16 * k }, { scale: 0.6 + t * 0.9 }] };
  });
  return <Animated.View style={[styles.place, { left: x * k, top: y * k, width: 14 * k, height: 14 * k, borderRadius: 7 * k, borderWidth: 1.5, borderColor: ink }, rise]} />;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  scene: { position: 'absolute', top: 0, left: 0, right: 0 },
  place: { position: 'absolute' },
  rider: { position: 'absolute', left: 0, borderWidth: 1.5 },
});
