// Draws the launch's circuit board (./circuit.ts) and runs its data pulses. The board is a stylised green circuit
// board: a green tint with a fine dot grid, and every trace, socket and the dial's ring engraved into it as a groove (a
// dark channel, its upper lip in shadow and its lower lip catching the light). The board is one still drawing, drawn
// dimmed (DIM) so it stays behind the dial, the logo and the service icons.
//
// Only the pulses move: each is one small view sliding along its trace (transform only), timed by the sky's clock, a
// bright head and a fading tail thinner than the groove, so the light runs inside it. They come in pairs on the same
// trace, one each way. A faint flash marks a pulse reaching a socket.
import { Fragment, memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Path, Pattern, Rect } from 'react-native-svg';
import type { Board, Flow, Pt, Trace } from './circuit';

const DIM = 0.6; // the board's opacity at full strength: a backdrop, never competing with the dial
const GLOW = 0.85; // the pulses' opacity at full strength
const TAU = Math.PI * 2;
const SPEED = 190; // pixels a second
const GROOVE = 4.6; // the channel's width; the lips add a little either side
const LOOK = { tail: 46, line: 2, headW: 7, headH: 2.6, glow: 16 };
const SPAN = 112; // a pulse's box: the head in the middle, the tail behind it
const BOX = 24;
const SPARK = 0.38; // seconds a flash lasts

type Clock = {
  /** The sky's clock: -PI/2 to 3PI/2 once every `loop` seconds. */
  clock: SharedValue<number>;
  sky: SharedValue<number>;
  exit: SharedValue<number>;
  loop: number;
};
type Ring = { cx: number; cy: number; radius: number; tilt: number };
/**
 * `glow` is an "r,g,b" colour; `head` the bright core of each pulse. `tone` tints the board for a festive theme
 * (its accent and a deep shade of it, as "r,g,b"); without it the board is Fonzkart green.
 */
export type CircuitInk = { glow: string; head: string; dark: boolean; tone?: { glow: string; deep: string } };

/** The board's colours: the tint, its dot grid, and a groove's channel, shadowed lip and lit lip. */
function palette(dark: boolean, tone?: CircuitInk['tone']) {
  if (tone) {
    const { glow: g, deep: d } = tone;
    return dark
      ? { mask: `rgba(${g},0.12)`, grid: `rgba(${g},0.17)`, channel: 'rgba(0,0,0,0.5)', shade: 'rgba(0,0,0,0.62)', lit: `rgba(${g},0.34)`, part: 'rgba(0,0,0,0.3)' }
      : { mask: `rgba(${g},0.1)`, grid: `rgba(${d},0.2)`, channel: `rgba(${d},0.2)`, shade: `rgba(${d},0.36)`, lit: 'rgba(255,255,255,0.95)', part: `rgba(${d},0.07)` };
  }
  return dark
    ? { mask: 'rgba(22,163,74,0.16)', grid: 'rgba(74,222,128,0.17)', channel: 'rgba(0,0,0,0.5)', shade: 'rgba(0,0,0,0.62)', lit: 'rgba(110,231,160,0.36)', part: 'rgba(0,0,0,0.3)' }
    : { mask: 'rgba(22,163,74,0.09)', grid: 'rgba(21,128,61,0.2)', channel: 'rgba(20,83,45,0.2)', shade: 'rgba(20,83,45,0.36)', lit: 'rgba(255,255,255,0.95)', part: 'rgba(22,101,52,0.07)' };
}

export const CircuitBoard = memo(function CircuitBoard({ board, width, height, ring, ink, clock, sky, exit, loop }: Clock & {
  board: Board;
  width: number;
  height: number;
  ring: Ring;
  ink: CircuitInk;
}) {
  const { glow, dark } = ink;
  const c = palette(dark, ink.tone);
  const { u } = board;
  const fade = useAnimatedStyle(() => ({ opacity: sky.value * (1 - exit.value) * DIM }));
  const shine = useAnimatedStyle(() => ({ opacity: sky.value * (1 - exit.value) * GLOW }));
  const time = { clock, loop };
  const { cx, cy, radius, tilt } = ring;
  const traces = board.traces.map(t => path(t.pts)).join('');

  /** Draws a shape three times, as a groove: the lit lip below, the shadowed lip above, the channel on top. */
  const engrave = (shape: (stroke: string, width: number) => ReactNode, w = GROOVE) => (
    <>
      <G transform="translate(0.7, 1.1)">{shape(c.lit, w + 2.2)}</G>
      <G transform="translate(-0.5, -0.8)">{shape(c.shade, w + 2.2)}</G>
      {shape(c.channel, w)}
    </>
  );

  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade]}>
        <Svg width={width} height={height}>
          <Defs>
            <Pattern id="fzLaunchGrid" width={14 * u} height={14 * u} patternUnits="userSpaceOnUse">
              <Circle cx={1.2} cy={1.2} r={0.8} fill={c.grid} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill={c.mask} />
          <Rect x={0} y={0} width={width} height={height} fill="url(#fzLaunchGrid)" />

          {/* The dial's ring, engraved, with a scale of ticks just outside it. */}
          {engrave((stroke, w) => <Ellipse cx={cx} cy={cy} rx={radius} ry={radius * tilt} fill="none" stroke={stroke} strokeWidth={w} />)}
          <Ellipse cx={cx} cy={cy} rx={radius + 11 * u} ry={(radius + 11 * u) * tilt} fill="none" stroke={c.shade} strokeWidth={4} strokeDasharray="1.2 7" />

          {engrave((stroke, w) => <Path d={traces} fill="none" stroke={stroke} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" />)}
          {board.traces.filter(t => t.pad).map((t, i) => (
            <Fragment key={i}>{engrave((stroke, w) => <Circle cx={t.pts[0]!.x} cy={t.pts[0]!.y} r={3.6} fill="none" stroke={stroke} strokeWidth={w * 0.6} />)}</Fragment>
          ))}
          {board.sockets.map((s, i) => (
            <Fragment key={i}>
              <Circle cx={s.x} cy={s.y} r={s.r} fill={c.part} />
              {engrave((stroke, w) => <Circle cx={s.x} cy={s.y} r={s.r} fill="none" stroke={stroke} strokeWidth={w * 0.7} />)}
              <Circle cx={s.x} cy={s.y} r={s.r + 5} fill="none" stroke={c.shade} strokeWidth={1} strokeDasharray="2 4" />
            </Fragment>
          ))}
          {board.chips.map((chip, i) => <ChipMark key={i} {...chip} u={u} c={c} />)}
          {board.vias.map((v, i) => (
            <Fragment key={i}>{engrave((stroke, w) => <Circle cx={v.x} cy={v.y} r={3.2} fill="none" stroke={stroke} strokeWidth={w * 0.55} />)}</Fragment>
          ))}
        </Svg>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shine]}>
        {board.flows.map((f, i) => {
          const trace = board.traces[f.trace]!;
          return (
            <Fragment key={i}>
              <Pulse trace={trace} flow={f} ink={ink} {...time} />
              {f.inbound && trace.socket ? <Spark at={trace.pts[0]!} trace={trace} flow={f} glow={glow} {...time} /> : null}
            </Fragment>
          );
        })}
      </Animated.View>
    </>
  );
});

function path(pts: Pt[]) {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
}

/** A chip: a raised body with a row of pins along its two long sides and a dot marking pin 1. */
function ChipMark({ x, y, w, h, u, c }: { x: number; y: number; w: number; h: number; u: number; c: ReturnType<typeof palette> }) {
  const pins = Math.max(2, Math.floor(w / (8 * u)));
  const step = w / (pins + 1);
  const long = 4.5 * u;
  return (
    <>
      <Rect x={x - w / 2 + 0.7} y={y - h / 2 + 1.1} width={w} height={h} rx={3} fill={c.lit} />
      <Rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={3} fill={c.channel} stroke={c.shade} strokeWidth={1} />
      <Circle cx={x - w / 2 + 5 * u} cy={y - h / 2 + 5 * u} r={1.6} fill={c.lit} />
      {Array.from({ length: pins * 2 }, (_, i) => (
        <Rect key={i} x={x - w / 2 + step * ((i % pins) + 1) - 1.2} y={i < pins ? y - h / 2 - long : y + h / 2} width={2.4} height={long} fill={c.shade} />
      ))}
    </>
  );
}

/** A trip's timing: its length, the time between its runs, and the share of that time spent moving. */
function timing(trace: Trace, flow: Flow, loop: number) {
  const total = trace.cum[trace.cum.length - 1]!;
  const period = loop / flow.trips;
  return { total, period, move: Math.min(0.9, total / SPEED / period) };
}

/** One data pulse: a bright head with a fading tail, running along its trace's groove. */
function Pulse({ trace, flow, ink, clock, loop }: { trace: Trace; flow: Flow; ink: CircuitInk; clock: SharedValue<number>; loop: number }) {
  const xs = trace.pts.map(p => p.x);
  const ys = trace.pts.map(p => p.y);
  const cum = trace.cum;
  const { total, period, move } = timing(trace, flow, loop);
  const { inbound, start } = flow;
  const style = useAnimatedStyle(() => {
    const now = ((clock.value + Math.PI / 2) / TAU) * loop;
    let local = ((now - start) / period) % 1;
    if (local < 0) local += 1;
    const p = local / move;
    if (p >= 1 || total < 1) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0rad' }] };
    const d = (inbound ? 1 - p : p) * total;
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1]! < d) i++;
    const k = (d - cum[i]!) / Math.max(1e-3, cum[i + 1]! - cum[i]!);
    const x = xs[i]! + (xs[i + 1]! - xs[i]!) * k;
    const y = ys[i]! + (ys[i + 1]! - ys[i]!) * k;
    const dir = Math.atan2(ys[i + 1]! - ys[i]!, xs[i + 1]! - xs[i]!) + (inbound ? Math.PI : 0);
    return {
      opacity: Math.min(1, p / 0.08, (1 - p) / 0.08),
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${dir}rad` }],
    };
  });
  const { glow, head } = ink;
  return (
    <Animated.View renderToHardwareTextureAndroid style={[styles.box, style]}>
      <View style={[styles.place, {
        left: SPAN / 2 - LOOK.glow / 2, top: BOX / 2 - LOOK.glow / 2, width: LOOK.glow, height: LOOK.glow, borderRadius: LOOK.glow / 2,
        backgroundImage: `radial-gradient(circle, rgba(${glow},0.6) 0%, rgba(${glow},0.16) 45%, rgba(${glow},0) 70%)`,
      }]} />
      <View style={[styles.place, {
        left: SPAN / 2 - LOOK.tail, top: BOX / 2 - LOOK.line / 2, width: LOOK.tail, height: LOOK.line, borderRadius: LOOK.line / 2,
        backgroundImage: `linear-gradient(90deg, rgba(${glow},0) 0%, rgba(${glow},0.9) 100%)`,
      }]} />
      <View style={[styles.place, {
        left: SPAN / 2 - LOOK.headW / 2, top: BOX / 2 - LOOK.headH / 2, width: LOOK.headW, height: LOOK.headH, borderRadius: LOOK.headH / 2,
        backgroundColor: head,
      }]} />
    </Animated.View>
  );
}

/** A faint flash at the socket as a pulse arrives. */
function Spark({ at, trace, flow, glow, clock, loop }: { at: Pt; trace: Trace; flow: Flow; glow: string; clock: SharedValue<number>; loop: number }) {
  const { period, move } = timing(trace, flow, loop);
  const span = SPARK / period;
  const { start } = flow;
  const style = useAnimatedStyle(() => {
    const now = ((clock.value + Math.PI / 2) / TAU) * loop;
    let local = ((now - start) / period) % 1;
    if (local < 0) local += 1;
    const s = (local - move) / span;
    const on = s >= 0 && s < 1;
    return { opacity: on ? (1 - s) * 0.7 : 0, transform: [{ scale: on ? 0.35 + s * 1.3 : 0.35 }] };
  });
  return (
    <Animated.View style={[styles.spark, { left: at.x - 8, top: at.y - 8, borderColor: `rgb(${glow})`, backgroundImage: `radial-gradient(circle, rgba(${glow},0.5) 0%, rgba(${glow},0) 70%)` }, style]} />
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute' },
  box: { position: 'absolute', left: -SPAN / 2, top: -BOX / 2, width: SPAN, height: BOX },
  spark: { position: 'absolute', width: 16, height: 16, borderRadius: 8, borderWidth: 1.2 },
});
