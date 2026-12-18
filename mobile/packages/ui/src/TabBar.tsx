// A floating bottom bar that splits a home screen into a few pages (up to four). Each app gives it its own look:
// `tone` "light" (a white bar, the Partner app) or "dark" (a navy bar, the Admin app), and its accent colour. With no
// tone the bar follows the app's light or dark mode.
import type { ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSlidingPill } from './SlidingPill';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from './theme';
import { useColors, useTheme } from './ThemeContext';

export type TabItem<T extends string> = {
  id: T;
  label: string;
  /** Draws the tab's icon in `color`. */
  icon: (color: string, active: boolean) => ReactNode;
  /** A red count on the icon (things waiting). */
  badge?: number;
};

/** The space a screen leaves at the bottom so its last card is not under the bar. */
export const TAB_BAR_SPACE = 96;

export function TabBar<T extends string>({ items, value, onChange, accent, accentSoft, tone }: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** The active tab's icon and label. */
  accent: string;
  /** The pill behind the active tab. */
  accentSoft: string;
  tone?: 'light' | 'dark';
}) {
  const insets = useSafeAreaInsets();
  // The highlight slides to the chosen tab.
  const pill = useSlidingPill(Math.max(0, items.findIndex(item => item.id === value)));
  const { scheme } = useTheme();
  const palette = useColors();
  const dark = (tone ?? scheme) === 'dark';
  // No tone given: the bar follows the app's palette (its own dark surface, not the Admin navy).
  const themed = !tone && dark ? { backgroundColor: palette.surface, borderColor: palette.border } : null;
  const idle = dark ? 'rgba(255,255,255,0.62)' : colors.muted;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={[styles.bar, dark ? styles.barDark : styles.barLight, themed]} accessibilityRole="tablist">
        <Animated.View pointerEvents="none" style={[pill.pillStyle, { backgroundColor: accentSoft, borderRadius: radius.lg + 2 }]} />
        {items.map((item, i) => {
          const active = item.id === value;
          const color = active ? accent : idle;
          return (
            <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" onLayout={pill.onLayout(i)}
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.badge ? `${item.label}, ${item.badge} waiting` : item.label}
              style={({ pressed }) => [styles.tab, pressed && !active && styles.pressed]}>
              <View>
                {item.icon(color, active)}
                {item.badge ? (
                  <View style={[styles.badge, dark && styles.badgeDark, themed && { borderColor: palette.surface }]}>
                    <Text style={styles.badgeText}>{item.badge > 99 ? '99+' : item.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, { color }, active && styles.labelActive]} numberOfLines={1}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: spacing.lg },
  bar: {
    flexDirection: 'row', gap: spacing.xs, padding: 6, borderRadius: radius.lg + 8, width: '100%', maxWidth: 520,
    shadowColor: '#0f172a', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  barLight: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: 'rgba(15,23,42,0.08)' },
  barDark: { backgroundColor: '#111827', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 8, borderRadius: radius.lg + 2 },
  pressed: { opacity: 0.7 },
  label: { fontSize: font.tiny + 1, fontWeight: '700' },
  labelActive: { fontWeight: '800' },
  badge: {
    position: 'absolute', top: -5, right: -12, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9,
    backgroundColor: '#dc2626', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#ffffff',
  },
  badgeDark: { borderColor: '#111827' },
  badgeText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },
});
