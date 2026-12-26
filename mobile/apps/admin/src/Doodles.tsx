// The dashboard's background: a few faint, still doodles (@fonzkart/core doodles.ts), the same family as the Partner
// app's, but fewer and quieter. Nothing moves.
import { memo, useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { doodleWall } from '@fonzkart/core';
import { useTheme } from '@fonzkart/ui';

export const Doodles = memo(function Doodles({ seed }: { seed: number }) {
  const { width, height } = useWindowDimensions();
  const { scheme } = useTheme();
  const wall = useMemo(() => (width > 0 && height > 0 ? doodleWall({ width, height, seed, pick: 26, density: 0.4 }) : null), [width, height, seed]);
  if (!wall) return null;
  const dark = scheme === 'dark';
  const color = dark ? '#7ee2a8' : '#16a34a';
  const k = dark ? 0.34 : 0.3;
  const pen = 1.3 * Math.min(1, Math.max(0.78, wall.scale));
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} pointerEvents="none">
      <Svg width={width} height={height}>
        {wall.tint ? <Path d={wall.tint} fill={color} fillOpacity={0.1 * k} /> : null}
        {wall.solid ? <Path d={wall.solid} fill={color} fillOpacity={0.7 * k} /> : null}
        {wall.line ? <Path d={wall.line} fill="none" stroke={color} strokeOpacity={0.6 * k} strokeWidth={pen} strokeLinecap="round" strokeLinejoin="round" /> : null}
        {wall.spark ? <Path d={wall.spark} fill="none" stroke={color} strokeOpacity={0.45 * k} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" /> : null}
      </Svg>
    </View>
  );
});
