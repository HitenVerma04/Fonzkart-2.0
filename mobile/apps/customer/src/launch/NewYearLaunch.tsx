// The launch while the New Year theme is on: fireworks over the dial, a little gold paper drifting down in depth, and
// along the bottom the city rising with the year standing over it. The dial leads, so the fireworks are kept dimmer than
// on the home page. Only transforms and opacity move. The light launch is a golden dawn rather than midnight: there the
// city and the fireworks are drawn in deep indigo, rose and gold, or they would vanish into the pale sky.
import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { CITY_HEIGHT, burst, newYear } from '@fonzkart/core';
import { NIGHT, SPARKS, Skyline, Stars, YearSign, type CityInk, type SparkInk } from '@fonzkart/ui';
import { useSpin } from '../categoryArt/motion';
import { Fireworks, PaperInDepth, type Firework } from '../festive/NewYear';
import { snowField } from '../festive/Winter';

const DAWN: CityInk = { far: '#cbbfe0', near: '#2b2868', haze: '#f0a93c', hazeStrength: 0.4 };
const INDIGO: SparkInk = ['#3b35a8', '#8f88e8', '#3b35a8'];
const GOLD: SparkInk = ['#a8690a', '#dc9f22', '#a8690a'];
const ROSE: SparkInk = ['#c04a37', '#ee9584', '#c04a37'];

const show = (inks: [SparkInk, SparkInk, SparkInk]): Firework[] => [
  { at: 1.6, x: 24, y: 104, radius: 50, strength: 0.75, ink: inks[0], art: burst(5) },
  { at: 2.9, x: 78, y: 82, radius: 60, strength: 0.75, ink: inks[1], art: burst(31, 'willow'), still: true },
  { at: 4.1, x: 45, y: 74, radius: 36, strength: 0.55, ink: inks[2], art: burst(3) },
  { at: 5.2, x: 88, y: 152, radius: 32, strength: 0.6, ink: inks[0], art: burst(11) },
];
const SHOWS = { dark: show([SPARKS.gold, SPARKS.gold, SPARKS.rose]), light: show([INDIGO, GOLD, ROSE]) };

const PAPER_SECONDS = 36;
const PAPER = snowField(19, [9, 6, 3], PAPER_SECONDS);
const SCALE = 1.3; // the city is drawn a little larger than in the header

export const NewYearLaunch = memo(function NewYearLaunch({ width, height, dark, sky, exit }: {
  width: number;
  height: number;
  dark: boolean;
  sky: SharedValue<number>;
  exit: SharedValue<number>;
}) {
  const up = useSharedValue(0);
  useEffect(() => {
    up.value = withDelay(250, withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) }));
  }, [up]);
  const paper = useSpin(PAPER_SECONDS);
  const ground = CITY_HEIGHT * SCALE;
  const sign = Math.round(height * 0.06);

  const fade = useAnimatedStyle(() => ({ opacity: sky.value * (1 - exit.value) }));
  const rise = useAnimatedStyle(() => ({ opacity: up.value * (1 - exit.value), transform: [{ translateY: (1 - up.value) * ground }] }));

  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade]}>
        {dark ? <Stars width={width} height={Math.round(height * 0.8)} count={48} /> : null}
        <Fireworks show={dark ? SHOWS.dark : SHOWS.light} />
        <PaperInDepth field={PAPER} clock={paper} fall={height + 24} dark={dark} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, rise]}>
        <View style={[styles.city, { width: width / SCALE }]}><Skyline ink={dark ? NIGHT.dark : DAWN} sign={0} /></View>
        <View style={[styles.year, { bottom: ground - 12 }]}><YearSign year={newYear()} height={sign} outline={dark ? NIGHT.dark.near : DAWN.near} /></View>
      </Animated.View>
    </>
  );
});

const styles = StyleSheet.create({
  city: { position: 'absolute', left: 0, bottom: 0, height: 112, transform: [{ scale: SCALE }], transformOrigin: 'left bottom' },
  year: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
