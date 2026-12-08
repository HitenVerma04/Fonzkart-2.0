// Services that are not open to customers yet. Their tab still shows its real page, but behind a sheet of translucent
// glass: the page can be seen through it and does nothing, and only the "Coming soon" card on top can be used.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { makeStyles, useColors } from '@fonzkart/ui';
import { useLoop } from '../categoryArt/motion';
import { Appear, Button, Glass, Icon, radii, type, useDesign, useTabBarSpace, type IconName } from '../design';

/**
 * Shown as "Coming soon" whatever the admin switches say, so the stock and prices can be set up before opening.
 * To open one, set it to false and ship an app update.
 */
export const COMING_SOON: Record<'buy' | 'repair', boolean> = { buy: true, repair: true };

/** Lay over a tab's page (after it, in the same parent). Wrap the page itself in <Behind soon>. */
export function ComingSoonOverlay({ icon, title, message }: { icon: IconName; title: string; message: string }) {
  const colors = useColors();
  const d = useDesign();
  const styles = useStyles();
  const router = useRouter();
  const bottom = useTabBarSpace();
  const t = useLoop(3);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * t.value }] }));
  return (
    <View style={[StyleSheet.absoluteFill, styles.glass, { backgroundColor: d.glass.fill, paddingBottom: bottom }]} accessibilityViewIsModal>
      <Appear index={0} style={styles.cardWrap}>
        <Glass strong radius={radii.xl} shadow="lg" style={styles.card}>
          <Animated.View style={[styles.badge, { boxShadow: d.shadow.green }, float]}>
            <Icon name={icon} color={colors.green} size={40} filled />
          </Animated.View>
          <View style={styles.pill}><Text style={[styles.soon, { color: d.onGreen }]} maxFontSizeMultiplier={1.3}>Coming soon</Text></View>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.button}>
            <Button title="Sell a device" icon="sell" onPress={() => router.navigate('/')} />
          </View>
        </Glass>
      </Appear>
    </View>
  );
}

/** The real page under the glass: seen, but it doesn't scroll, take taps or reach screen readers. */
export function Behind({ soon, children }: { soon: boolean; children: ReactNode }) {
  return (
    <View style={{ flex: 1 }} pointerEvents={soon ? 'none' : 'auto'}
      importantForAccessibility={soon ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={soon}>
      {children}
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  glass: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  cardWrap: { width: '100%', maxWidth: 360 },
  card: { alignItems: 'center', paddingHorizontal: 22, paddingTop: 28, paddingBottom: 22, gap: 8 },
  badge: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: colors.greenTint, borderWidth: 1, borderColor: colors.greenBorder,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  pill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: radii.pill, backgroundColor: colors.green },
  soon: { ...type.tiny, textTransform: 'uppercase' },
  title: { ...type.title, color: colors.navy, textAlign: 'center', marginTop: 4 },
  message: { ...type.body, color: colors.muted, textAlign: 'center' },
  button: { marginTop: 12, alignSelf: 'stretch' },
}));
