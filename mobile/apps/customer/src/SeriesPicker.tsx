// "Select series" on a brand's models screen: the brand's phone series (shown short: 15, 16, S, Note, Narzo, …
// worked out from the model names by groupSeries in @fonzkart/core) as a grid of tiles with the series names only.
// Tapping a series shows only its models; tapping it again (or "All") shows every model. The panel starts folded away
// under its header, which glows once when the screen opens so customers notice it without it shouting.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing, FadeInDown, FadeOut, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming,
} from 'react-native-reanimated';
import type { Series } from '@fonzkart/core';
import { makeStyles, useColors } from '@fonzkart/ui';
import { Icon, Tap, radii, type, useDesign } from './design';

/** Whether the series panel is open: folded away every time the screen opens, until the customer opens it. */
export function useSeriesPanel(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  return [open, setOpen];
}

export function SeriesPicker({ series, selected, onSelect, open, onToggle }: {
  series: Series[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  open: boolean;
  onToggle: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const d = useDesign();
  const current = series.find(s => s.key === selected);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(open ? '180deg' : '0deg', { duration: 200 }) }] }));
  const fill = d.scheme === 'dark' ? 'rgba(118,118,128,0.24)' : 'rgba(118,118,128,0.10)';

  // The one glow: the header's border and background warm to green and settle back (skipped with reduced motion).
  const reduce = useReducedMotion();
  const glow = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    glow.value = withDelay(700, withSequence(
      withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 1000, easing: Easing.inOut(Easing.quad) }),
    ));
  }, [glow, reduce]);
  const glowing = useAnimatedStyle(() => ({
    borderColor: interpolateColor(glow.value, [0, 1], [colors.border, colors.green]),
    backgroundColor: interpolateColor(glow.value, [0, 1], [colors.surface, d.scheme === 'dark' ? 'rgba(22,163,74,0.16)' : 'rgba(22,163,74,0.07)']),
  }));

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.headBox, glowing]}>
        <Tap onPress={onToggle} scaleTo={0.99} accessibilityRole="button" accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? 'Hide series' : 'Choose a series'} style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title}>Select series</Text>
            <Text style={styles.caption} numberOfLines={1}>
              {current ? `Showing ${current.label} series` : open ? 'Tap one to narrow the list' : 'Tap to pick a series instead of scrolling'}
            </Text>
          </View>
          <Text style={styles.toggle}>{open ? 'Hide' : 'Show'}</Text>
          <Animated.View style={chevron}><Icon name="chevronDown" color={colors.green} size={20} /></Animated.View>
        </Tap>
      </Animated.View>

      {!open && current ? (
        // Folded away with a series chosen: it stays visible and can be cleared.
        <Tap onPress={() => onSelect(null)} accessibilityRole="button" accessibilityLabel={`Clear ${current.label}`} style={[styles.active, { backgroundColor: colors.green }]}>
          <Text style={[styles.activeText, { color: d.onGreen }]}>{current.label}</Text>
          <Icon name="close" color={d.onGreen} size={14} strokeWidth={2.6} />
        </Tap>
      ) : null}

      {open ? (
        <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOut.duration(150)} style={styles.grid}>
          <Tile label="All models" selected={!selected} fill={fill} onPress={() => onSelect(null)} />
          {series.map(s => (
            <Tile key={s.key} label={s.label} selected={s.key === selected} fill={fill}
              onPress={() => onSelect(s.key === selected ? null : s.key)} />
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

function Tile({ label, selected, fill, onPress }: { label: string; selected: boolean; fill: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const d = useDesign();
  return (
    <Tap onPress={onPress} scaleTo={0.96} accessibilityRole="button" accessibilityState={{ selected }}
      accessibilityLabel={label === 'All models' ? 'All models' : `${label} series`}
      style={[styles.tile, { backgroundColor: selected ? colors.green : fill }]}>
      <Text style={[styles.tileLabel, selected && { color: d.onGreen }]} numberOfLines={2}>{label}</Text>
    </Tap>
  );
}

const useStyles = makeStyles(colors => ({
  wrap: { gap: 10, marginBottom: 6 },
  headBox: { borderWidth: 1, borderRadius: radii.md, borderColor: colors.border, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14 },
  headText: { flex: 1, gap: 1 },
  title: { ...type.body, fontSize: 17, fontWeight: '800', color: colors.text },
  caption: { ...type.small, color: colors.muted },
  toggle: { ...type.small, fontWeight: '700', color: colors.green },
  active: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, borderRadius: radii.pill, paddingHorizontal: 14, paddingVertical: 8 },
  activeText: { ...type.small, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexBasis: '31%', flexGrow: 0, minHeight: 52, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  tileLabel: { ...type.small, fontWeight: '600', color: colors.text, textAlign: 'center' },
}));
