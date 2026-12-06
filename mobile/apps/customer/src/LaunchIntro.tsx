// The launch animation, played once per app start over the first screen. On the themed sky (drifting aurora lights and
// stardust), the things people sell with us (phone, laptop, console, TV, watch, tablet, earbuds, camera, desktop) pop up
// scattered across the screen, then hop one after another into the empty Fonzkart cart, which dips as each lands.
// Meanwhile the name builds itself under the cart in a film-studio style: the F-phone and each letter of ONZKA₹T zoom
// in from large, turning in from the side, and as each settles it sheds streaks of green light that fall away. "Fonz"
// is ink and "kart" green, as on the website. A light sweeps across the name; once the app has loaded, the full cart
// winds back and launches off to the right, and the sky fades to the home screen.
//
// Smoothness rules, as this is the app's first impression: only transforms and opacity animate (never sizes or
// shadows); one clock drives the opening, so every piece is a pure function of time; the letters are static drawings
// inside moving views; the home screen's drawings wait (launchCovering); and nothing starts until the first screen has
// been mounted.
import { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import * as SplashScreen from 'expo-splash-screen';
import { useIsFetching } from '@tanstack/react-query';
import { useColors, useTheme } from '@fonzkart/ui';
import { festiveGreeting, Icon, type IconName, useDesign } from './design';
import { launchCovering } from './launchTargets';
import { INK, KART_GREEN, LETTERS, letterViewBox, PHONE_BOX, WORDMARK_SIZE, type Letter } from './launch/letters';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const CART = require('../../../brand/fonzkart_cart_empty.png');
const PHONE = require('../../../brand/fonzkart_f_icon.png');
// The cart picture's box in its drawing's units (mobile/brand/print/make_print_logo.py), and where each device comes to
// rest in the basket: five along the bottom, then four on top of them, a little uneven like a real load.
const VIEW = { x: 351, y: 8, w: 706, h: 570 };
const SLOTS: [number, number][] = [
  [585, 355], [671, 349], [757, 356], [843, 349], [925, 353],
  [628, 282], [714, 274], [800, 281], [886, 275],
];
// The devices, in the order they jump, with where each waits (share of the screen across and down).
const DEVICES: [IconName, number, number][] = [
  ['auto', 0.16, 0.12], ['laptop', 0.84, 0.1], ['gamepad', 0.5, 0.075], ['tv', 0.11, 0.35], ['watch', 0.89, 0.37],
  ['tablet', 0.14, 0.79], ['headphones', 0.86, 0.8], ['camera', 0.33, 0.9], ['monitor', 0.67, 0.91],
];
const DISC = 0.145; // a device's disc in the basket, as a share of the cart's width
const WAITING_SCALE = 1.35; // how much larger the discs are while scattered

// Timings of the opening, in milliseconds on one clock.
const SKY_IN = 450;
const POP_AT = 80; // the first device appears
const POP_STAGGER = 45;
const POP = 320;
const CART_AT = 200; // the cart rolls in
const CART_IN = 450;
const HOP_AT = 800; // the first device jumps
const HOP_STAGGER = 115;
const HOP = 430;
const LETTERS_AT = 500; // the F-phone zooms in
const LETTER_STAGGER = 85;
const LETTER = 700;
const SWEEP_AT = 1880;
const SWEEP = 480;
const OPENING = 2400; // the whole opening; the cart launches after it, once the app has loaded
// After the opening.
const WIND = 170; // the cart pulls back
const GO = 450; // and shoots off
const EXIT_DELAY = 300;
const EXIT = 480; // the sky and the name fade
const MAX_WAIT = 6000; // the cart never waits longer than this from the start, however slow the network
const RIBBONS = [0.22, 0.5, 0.78]; // where the streaks of light leave each letter, across its width
const RIBBON_COLORS = ['#22c55e', '#a3e635', '#159c4f'];
const GLOSS = 'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 100%)';

const clamp = (x: number) => {
  'worklet';
  return Math.min(1, Math.max(0, x));
};
const outCubic = (t: number) => {
  'worklet';
  return 1 - (1 - t) ** 3;
};
const outQuart = (t: number) => {
  'worklet';
  return 1 - (1 - t) ** 4;
};
const inCubic = (t: number) => {
  'worklet';
  return t * t * t;
};
const inOutQuad = (t: number) => {
  'worklet';
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
};
const backOut = (t: number) => {
  'worklet';
  return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
};

/** Same numbers on every launch, so the sky is designed rather than random. */
function scatter(seed: number) {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

type Clocks = { clock: SharedValue<number>; launch: SharedValue<number>; exit: SharedValue<number> };

export function LaunchIntro() {
  const colors = useColors();
  const d = useDesign();
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const greeting = festiveGreeting(d.festive);
  const { width: screen, height: tall } = useWindowDimensions();
  const fetching = useIsFetching();
  const [started, setStarted] = useState(false);
  const [opened, setOpened] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [launched, setLaunched] = useState(false);
  const [done, setDone] = useState(false);

  // Sizes follow the screen.
  const cartWidth = Math.min(screen * 0.64, 290);
  const cartHeight = (cartWidth * VIEW.h) / VIEW.w;
  const cx = screen / 2;
  const cy = tall * 0.4;
  const nameWidth = Math.min(screen * 0.8, 330);
  const nameHeight = (nameWidth * WORDMARK_SIZE.height) / WORDMARK_SIZE.width;
  const nameTop = cy + cartHeight / 2 + 34;

  const clock = useSharedValue(0);
  const launch = useSharedValue(0);
  const exit = useSharedValue(0);
  const angle = useSharedValue(-Math.PI / 2); // the sky's slow drift
  const skyIn = useSharedValue(0); // the aurora and stars fading in
  const clocks = { clock, launch, exit };
  const skyFade = { sky: skyIn, exit };

  // Wait two frames, so the first screen has been mounted and nothing competes with the opening.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        SplashScreen.hide();
        if (reduce) {
          launchCovering.value = false;
          setDone(true);
          return;
        }
        setStarted(true);
        clock.value = withTiming(OPENING, { duration: OPENING, easing: Easing.linear });
        skyIn.value = withTiming(1, { duration: SKY_IN, easing: Easing.out(Easing.quad) });
        angle.value = withRepeat(withTiming(angle.value + Math.PI * 2, { duration: 14000, easing: Easing.linear }), -1, false);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimation(angle);
    };
  }, [reduce, clock, angle, skyIn]);

  useEffect(() => {
    if (!started) return undefined;
    const open = setTimeout(() => setOpened(true), OPENING);
    const max = setTimeout(() => setGaveUp(true), MAX_WAIT);
    const last = setTimeout(() => { // whatever happens, the app is never left behind this
      launchCovering.value = false;
      setDone(true);
    }, MAX_WAIT + 3000);
    return () => {
      clearTimeout(open);
      clearTimeout(max);
      clearTimeout(last);
    };
  }, [started]);

  // Opened and loaded: the cart launches, then the sky fades.
  useEffect(() => {
    if (launched || !opened || !(fetching === 0 || gaveUp)) return undefined;
    setLaunched(true);
    launch.value = withTiming(1, { duration: WIND + GO, easing: Easing.linear });
    exit.value = withDelay(EXIT_DELAY, withTiming(1, { duration: EXIT, easing: Easing.inOut(Easing.quad) }));
    const uncover = setTimeout(() => {
      launchCovering.value = false;
    }, EXIT_DELAY);
    const end = setTimeout(() => setDone(true), EXIT_DELAY + EXIT + 40);
    return () => {
      clearTimeout(uncover);
      clearTimeout(end);
    };
  }, [launched, opened, fetching, gaveUp, launch, exit]);

  const [glowA, glowB] = d.launchGlow;
  const base = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  const sky = useAnimatedStyle(() => ({ opacity: clamp(clock.value / SKY_IN) * (1 - exit.value) }));
  const halo = useAnimatedStyle(() => ({
    opacity: clamp(clock.value / SKY_IN) * (0.55 + Math.sin(angle.value * 3) * 0.1) * (1 - exit.value),
    transform: [{ scale: 1 + Math.sin(angle.value * 3) * 0.04 }],
  }));

  if (done) return null;
  const s = cartWidth / VIEW.w;
  const disc = Math.round(cartWidth * DISC);
  const ink = scheme === 'dark' ? INK.dark : INK.light;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root]} accessibilityLabel="Fonzkart">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, base]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundImage: d.launchGradient }, sky]} />
      <Aurora angle={angle} sky={skyFade} size={screen * 1.35} x={screen * 0.12} y={tall * 0.2} reach={screen * 0.16} phase={0} color={glowA} />
      <Aurora angle={angle} sky={skyFade} size={screen * 1.2} x={screen * 0.88} y={tall * 0.74} reach={screen * 0.18} phase={2.2} color={glowB} />
      {[0, 1, 2].map(layer => <Stardust key={layer} layer={layer} width={screen} height={tall} angle={angle} sky={skyFade} color={d.scheme === 'dark' ? '#ffffff' : colors.green} />)}
      <Animated.View style={[styles.place, {
        left: cx - cartWidth, top: cy - cartWidth, width: cartWidth * 2, height: cartWidth * 2, borderRadius: cartWidth,
        backgroundImage: `radial-gradient(circle, rgba(${glowA},0.4) 0%, rgba(${glowA},0.12) 42%, rgba(${glowA},0) 70%)`,
      }, halo]} />

      {started ? (
        <>
          {[0, 1, 2].map(n => (
            <Streak key={n} index={n} clocks={clocks} left={cx} top={cy - cartHeight * 0.28 + n * cartHeight * 0.22} cartWidth={cartWidth} screen={screen} color={colors.green} />
          ))}
          <Rig clocks={clocks} left={cx} top={cy} cartWidth={cartWidth} cartHeight={cartHeight} screen={screen}>
            <CartPicture clock={clock} width={cartWidth} height={cartHeight} />
            {DEVICES.map(([icon, fx, fy], i) => {
              const [sx, sy] = SLOTS[i]!;
              return (
                <Device key={icon} icon={icon} index={i} clock={clock} size={disc} cartWidth={cartWidth}
                  from={{ x: fx * screen - cx, y: fy * tall - cy }}
                  to={{ x: (sx - VIEW.x - VIEW.w / 2) * s, y: (sy - VIEW.y - VIEW.h / 2) * s }}
                  color={colors.green} onGreen={d.onGreen} gradient={d.greenGradient} />
              );
            })}
          </Rig>
          <Name clocks={clocks} left={cx - nameWidth / 2} top={nameTop} width={nameWidth} height={nameHeight} ink={ink} />
          {greeting ? <Animated.Text style={[styles.greeting, { top: nameTop + nameHeight + 14, color: colors.green }, base]} numberOfLines={1}>{greeting}</Animated.Text> : null}
        </>
      ) : null}
    </View>
  );
}

/** The sky's fade: in with the opening, out with the exit. */
type SkyFade = { sky: SharedValue<number>; exit: SharedValue<number> };

/** Everything that travels with the cart: it dips as devices land, winds back and launches. */
function Rig({ clocks, left, top, cartWidth, cartHeight, screen, children }: {
  clocks: Clocks;
  left: number;
  top: number;
  cartWidth: number;
  cartHeight: number;
  screen: number;
  children: React.ReactNode;
}) {
  const { clock, launch } = clocks;
  const rig = useAnimatedStyle(() => {
    const t = clock.value;
    let dip = 0;
    for (let i = 0; i < SLOTS.length; i += 1) {
      const k = (t - (HOP_AT + i * HOP_STAGGER + HOP)) / 220;
      if (k > 0 && k < 1) dip += Math.sin(k * Math.PI) * (1 - k) * 0.05;
    }
    const ms = launch.value * (WIND + GO);
    const wind = outCubic(clamp(ms / WIND));
    const go = inCubic(clamp((ms - WIND) / GO));
    return {
      transform: [
        { translateX: -wind * (1 - go) * cartWidth * 0.08 + go * (screen / 2 + cartWidth * 1.3) },
        { translateY: dip * cartHeight },
        { rotate: `${-wind * (1 - go) * 4 + go * 3}deg` },
      ],
    };
  });
  return <Animated.View style={[styles.rig, { left, top }, rig]}>{children}</Animated.View>;
}

/** The empty cart rolling in from the left. */
function CartPicture({ clock, width, height }: { clock: SharedValue<number>; width: number; height: number }) {
  const style = useAnimatedStyle(() => {
    const k = outCubic(clamp((clock.value - CART_AT) / CART_IN));
    return { opacity: k, transform: [{ translateX: -(1 - k) * width * 0.6 }, { scale: 0.9 + k * 0.1 }] };
  });
  return <Animated.Image source={CART} style={[styles.place, { left: -width / 2, top: -height / 2, width, height }, style]} resizeMode="contain" />;
}

/** One device: pops up where it waits, bobs, then hops into its place in the basket and rides along. */
function Device({ icon, index, clock, size, cartWidth, from, to, color, onGreen, gradient }: {
  icon: IconName;
  index: number;
  clock: SharedValue<number>;
  size: number;
  cartWidth: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  color: string;
  onGreen: string;
  gradient: string;
}) {
  const side = index % 2 ? 1 : -1;
  const disc = useAnimatedStyle(() => {
    const t = clock.value;
    const pop = backOut(clamp((t - (POP_AT + index * POP_STAGGER)) / POP));
    const start = HOP_AT + index * HOP_STAGGER;
    const h = clamp((t - start) / HOP);
    const e = inOutQuad(h);
    const bob = Math.sin(t / 260 + index * 1.7) * 5 * (1 - e);
    const landed = clamp((t - start - HOP) / 180);
    const squash = landed > 0 && landed < 1 ? Math.sin(landed * Math.PI) * 0.14 : 0;
    const scale = Math.max(0, pop) * (WAITING_SCALE - (WAITING_SCALE - 1) * e);
    return {
      opacity: clamp(pop * 1.5),
      transform: [
        { translateX: from.x + (to.x - from.x) * e },
        { translateY: from.y + (to.y - from.y) * e - Math.sin(h * Math.PI) * cartWidth * 0.42 + bob },
        { rotate: `${side * (1 - e) * 22 + side * Math.sin(h * Math.PI) * 30}deg` },
        { scaleX: scale * (1 + squash) },
        { scaleY: scale * (1 - squash) },
      ],
    };
  });
  const ripple = useAnimatedStyle(() => {
    const r = clamp((clock.value - (HOP_AT + index * HOP_STAGGER + HOP - 40)) / 340);
    return {
      opacity: r > 0 && r < 1 ? (1 - r) * 0.7 : 0,
      transform: [{ translateX: to.x }, { translateY: to.y }, { scale: 0.5 + outCubic(r) * 1.1 }],
    };
  });
  return (
    <>
      <Animated.View style={[styles.ripple, { left: -size * 0.6, top: -size * 0.6, width: size * 1.2, height: size * 1.2, borderRadius: size * 0.6, borderColor: color }, ripple]} />
      <Animated.View style={[styles.disc, { left: -size / 2, top: -size / 2, width: size, height: size, borderRadius: size / 2, backgroundImage: gradient }, disc]}>
        <View style={[styles.gloss, { height: size * 0.55 }]} />
        <Icon name={icon} color={onGreen} size={size * 0.56} strokeWidth={1.8} />
      </Animated.View>
    </>
  );
}

/** Light trailing the cart as it launches. */
function Streak({ index, clocks, left, top, cartWidth, screen, color }: {
  index: number;
  clocks: Clocks;
  left: number;
  top: number;
  cartWidth: number;
  screen: number;
  color: string;
}) {
  const { launch } = clocks;
  const style = useAnimatedStyle(() => {
    const ms = launch.value * (WIND + GO) - WIND - index * 40;
    const k = clamp(ms / (GO * 0.9));
    const go = inCubic(clamp((launch.value * (WIND + GO) - WIND) / GO));
    const x = go * (screen / 2 + cartWidth * 1.3);
    return {
      opacity: k > 0 && k < 1 ? Math.sin(k * Math.PI) * 0.8 : 0,
      transform: [{ translateX: x - cartWidth * 0.55 - cartWidth * 0.6 - k * cartWidth * 0.4 }, { scaleX: 0.4 + k * 1.2 }],
    };
  });
  return (
    <Animated.View style={[styles.streak, {
      left, top, width: cartWidth * 0.6, backgroundImage: `linear-gradient(90deg, transparent, ${color})`,
    }, style]} />
  );
}

/** The name: the F-phone and each letter zoom in from large in turn, then a light sweeps across. */
function Name({ clocks, left, top, width, height, ink }: {
  clocks: Clocks;
  left: number;
  top: number;
  width: number;
  height: number;
  ink: string;
}) {
  const { clock, exit } = clocks;
  const k = width / WORDMARK_SIZE.width;
  const whole = useAnimatedStyle(() => ({ opacity: 1 - exit.value, transform: [{ scale: 1 + exit.value * 0.06 }] }));
  const sweep = useAnimatedStyle(() => {
    const p = inOutQuad(clamp((clock.value - SWEEP_AT) / SWEEP));
    return { opacity: p > 0 && p < 1 ? 1 : 0, transform: [{ translateX: -width * 0.4 + p * width * 1.4 }, { skewX: '-18deg' }] };
  });
  return (
    <Animated.View style={[styles.place, { left, top, width, height }, whole]}>
      <Glyph index={0} clock={clock} k={k} box={[PHONE_BOX.x, PHONE_BOX.y, PHONE_BOX.width, PHONE_BOX.height]}>
        <Image source={PHONE} style={{ width: PHONE_BOX.width * k, height: PHONE_BOX.height * k }} resizeMode="contain" />
      </Glyph>
      {LETTERS.map((letter, i) => (
        <Glyph key={letter.id} index={i + 1} clock={clock} k={k} box={letter.box}>
          <LetterShape letter={letter} k={k} color={letter.kart ? KART_GREEN : ink} />
        </Glyph>
      ))}
      <View style={[StyleSheet.absoluteFill, styles.clip]}>
        <Animated.View style={[styles.sweep, { height, width: width * 0.22 }, sweep]} />
      </View>
    </Animated.View>
  );
}

function LetterShape({ letter, k, color }: { letter: Letter; k: number; color: string }) {
  const [, , w, h] = letter.box;
  return (
    <Svg width={w * k} height={h * k} viewBox={letterViewBox(letter)}>
      <Path d={letter.d} fill={color} fillRule="evenodd" />
    </Svg>
  );
}

/**
 * One character of the name, in the film-studio style: it zooms in from large and turns in from its side of the name
 * (the outer letters the most, like a curved title card), flashes as it lands, and sheds three streaks of light.
 */
function Glyph({ index, clock, k, box, children }: {
  index: number;
  clock: SharedValue<number>;
  k: number;
  box: [number, number, number, number];
  children: React.ReactNode;
}) {
  const [x, y, w, h] = box;
  const side = ((x + w / 2) / WORDMARK_SIZE.width - 0.5) * 2; // -1 at the left end, 1 at the right
  const start = LETTERS_AT + index * LETTER_STAGGER;
  const glyph = useAnimatedStyle(() => {
    const p = clamp((clock.value - start) / LETTER);
    const e = outQuart(p);
    return {
      opacity: clamp(p * 4),
      transform: [
        { perspective: 700 },
        { translateY: -(1 - e) * h * k * 0.35 },
        { rotateY: `${side * 55 * (1 - e)}deg` },
        { scale: 1 + 1.8 * (1 - e) },
      ],
    };
  });
  const flash = useAnimatedStyle(() => {
    const p = clamp((clock.value - start - LETTER * 0.35) / (LETTER * 0.5));
    return { opacity: p > 0 && p < 1 ? Math.sin(p * Math.PI) * 0.85 : 0, transform: [{ scale: 0.6 + p * 0.8 }] };
  });
  const size = Math.max(w, h) * k * 1.6;
  return (
    <View style={[styles.place, { left: x * k, top: y * k, width: w * k, height: h * k }]}>
      <Animated.View style={[styles.place, {
        left: (w * k - size) / 2, top: (h * k - size) / 2, width: size, height: size, borderRadius: size / 2,
        backgroundImage: 'radial-gradient(circle, rgba(34,197,94,0.55) 0%, rgba(34,197,94,0.18) 40%, rgba(34,197,94,0) 70%)',
      }, flash]} />
      {RIBBONS.map((at, n) => (
        <Ribbon key={at} n={n} at={at} clock={clock} start={start} width={w * k} height={h * k} />
      ))}
      <Animated.View style={glyph}>{children}</Animated.View>
    </View>
  );
}

/** A streak of light falling away from a letter as it lands. */
function Ribbon({ n, at, clock, start, width, height }: {
  n: number;
  at: number;
  clock: SharedValue<number>;
  start: number;
  width: number;
  height: number;
}) {
  const style = useAnimatedStyle(() => {
    const q = clamp((clock.value - start - LETTER * (0.32 + n * 0.06)) / (LETTER * 0.62));
    return {
      opacity: q > 0 && q < 1 ? Math.sin(q * Math.PI) * 0.75 : 0,
      transform: [{ translateY: outCubic(q) * height * 1.7 }, { scaleY: 1 + q * 2.2 }],
    };
  });
  const bar = Math.max(2, width * 0.11);
  return (
    <Animated.View style={[styles.place, {
      left: width * at - bar / 2, top: 0, width: bar, height, borderRadius: bar / 2,
      backgroundImage: `linear-gradient(180deg, ${RIBBON_COLORS[n]} 0%, rgba(34,197,94,0) 100%)`,
    }, style]} />
  );
}

/** A huge soft light drifting on a slow circle. */
function Aurora({ angle, sky, size, x, y, reach, phase, color }: {
  angle: SharedValue<number>;
  sky: SkyFade;
  size: number;
  x: number;
  y: number;
  reach: number;
  phase: number;
  color: string;
}) {
  const drift = useAnimatedStyle(() => ({
    opacity: sky.sky.value * (1 - sky.exit.value),
    transform: [{ translateX: Math.cos(angle.value + phase) * reach }, { translateY: Math.sin(angle.value + phase) * reach * 0.8 }, { scale: 1 + Math.sin(angle.value * 2 + phase) * 0.08 }],
  }));
  return (
    <Animated.View style={[styles.place, {
      left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2,
      backgroundImage: `radial-gradient(circle, rgba(${color},0.34) 0%, rgba(${color},0.1) 45%, rgba(${color},0) 70%)`,
    }, drift]} />
  );
}

/** One layer of stars: the whole layer twinkles and rises as a single view. */
function Stardust({ layer, width, height, angle, sky, color }: {
  layer: number;
  width: number;
  height: number;
  angle: SharedValue<number>;
  sky: SkyFade;
  color: string;
}) {
  const stars = useMemo(() => Array.from({ length: 10 }, (_, i) => {
    const seed = layer * 17 + i + 1;
    return { left: scatter(seed) * width, top: scatter(seed + 41) * height, size: 1.5 + scatter(seed + 83) * 2.5 };
  }), [layer, width, height]);
  const phase = layer * 2.1;
  const twinkle = useAnimatedStyle(() => ({
    opacity: (0.32 + (Math.sin(angle.value * 4 + phase) + 1) * 0.3) * sky.sky.value * (1 - sky.exit.value),
    transform: [{ translateY: Math.sin(angle.value + phase) * (10 + layer * 7) }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, twinkle]}>
      {stars.map(s => <View key={s.left} style={[styles.place, { left: s.left, top: s.top, width: s.size, height: s.size, borderRadius: s.size, backgroundColor: color }]} />)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 100, overflow: 'hidden' },
  place: { position: 'absolute' },
  rig: { position: 'absolute', width: 0, height: 0 },
  disc: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.75)' },
  gloss: { position: 'absolute', top: 0, left: 0, right: 0, backgroundImage: GLOSS },
  ripple: { position: 'absolute', borderWidth: 2 },
  streak: { position: 'absolute', height: 3, borderRadius: 2, transformOrigin: 'right' },
  clip: { overflow: 'hidden' },
  sweep: { position: 'absolute', top: 0, left: 0, backgroundImage: 'linear-gradient(100deg, transparent 0%, rgba(255,255,255,0.7) 50%, transparent 100%)' },
  greeting: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 15, lineHeight: 20, fontWeight: '800', letterSpacing: -0.2 },
});
