// A theme's finishing touch along the top edge of a card or a bar: fresh snow in Winter, a string of little lights at
// New Year. With any other theme, or none, it is the card alone.
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { LightString } from '@fonzkart/ui';
import { radii, useDesign } from '../design';
import { Glow } from './NewYear';
import { SnowCapped } from './Winter';

/**
 * `seed` shapes the snow and places its `glints` (0 to 2); with none, the lights stay lit instead of glowing in turn.
 * `flat` is for a card or bar with something close to its top edge: the lights then hang less far down. `style` goes on
 * the wrapper, for a card whose width its parent sets.
 */
export function CardTrim({ radius = radii.lg, seed = 1, glints = 2, flat, style, children }: {
  radius?: number; seed?: number; glints?: 0 | 1 | 2; flat?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const d = useDesign();
  if (d.festive === 'winter') return <SnowCapped radius={radius} seed={seed} glints={glints} style={style}>{children}</SnowCapped>;
  if (d.festive !== 'newyear') return <>{children}</>;
  return (
    <View style={style}>
      {children}
      <LightString inset={radius * 0.62} dark={d.scheme === 'dark'} flat={flat} Glow={glints ? Glow : undefined} />
    </View>
  );
}
