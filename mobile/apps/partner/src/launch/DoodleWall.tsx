// A doodle wall (@fonzkart/core doodles.ts) on screen: five SVG paths, worked out once for the size, the seed and the areas to keep
// clear. Nothing on it moves.
import { memo, useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { doodleWall } from '@fonzkart/core';
import type { Rect } from './scene';

const GREEN = '#16a34a';

export const DoodleWall = memo(function DoodleWall({ width, height, seed, pick, strength = 1, density = 1, clear, color = GREEN }: {
  width: number;
  height: number;
  seed: number;
  /** 'all' for every doodle (the launch intro); a number for that many (the app's screens). */
  pick: 'all' | number;
  /** How strongly it shows: 1 for the intro, low for a background behind cards and text. */
  strength?: number;
  /** How many sparkles and waves fill the gaps (1 = the intro's). */
  density?: number;
  clear?: Rect[];
  /** The doodles' colour (a lighter green in dark mode). */
  color?: string;
}) {
  const clearKey = (clear ?? []).map(r => `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`).join(';');
  const wall = useMemo(
    () => (width > 0 && height > 0 ? doodleWall({ width, height, seed, pick, density, clear }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, height, seed, pick, density, clearKey],
  );
  if (!wall) return null;
  // a finer pen when the doodles are small (the intro shows every one of them)
  const pen = 1.35 * Math.min(1, Math.max(0.78, wall.scale));
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} pointerEvents="none">
      <Svg width={width} height={height}>
        {wall.waves ? <Path d={wall.waves} fill="none" stroke={color} strokeOpacity={0.16 * strength} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" /> : null}
        {wall.tint ? <Path d={wall.tint} fill={color} fillOpacity={0.1 * strength} /> : null}
        {wall.solid ? <Path d={wall.solid} fill={color} fillOpacity={Math.min(1, 0.7 * strength)} /> : null}
        {wall.line ? <Path d={wall.line} fill="none" stroke={color} strokeOpacity={Math.min(1, 0.6 * strength)} strokeWidth={pen} strokeLinecap="round" strokeLinejoin="round" /> : null}
        {wall.spark ? <Path d={wall.spark} fill="none" stroke={color} strokeOpacity={0.45 * strength} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" /> : null}
      </Svg>
    </View>
  );
});
