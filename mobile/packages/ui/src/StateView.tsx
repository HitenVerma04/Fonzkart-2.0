import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Icon3D, type Icon3DName } from './Icon3D';
import { makeStyles, useColors } from './ThemeContext';
import { font, radius, spacing } from './theme';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.green} size="large" />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

export function ErrorState({ message = 'Could not reach Fonzkart. Check your internet connection.', onRetry }: {
  message?: string;
  onRetry?: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.center}>
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.text}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `icon`: the 3D object above the message (a parcel unless the screen has a better one). */
export function EmptyState({ message, icon = 'parcel' }: { message: string; icon?: Icon3DName }) {
  const styles = useStyles();
  return (
    <View style={styles.center}>
      <Icon3D name={icon} size={120} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm, minHeight: 200 },
  title: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  text: { fontSize: font.body, color: colors.muted, textAlign: 'center' },
  button: { marginTop: spacing.sm, backgroundColor: colors.green, borderRadius: radius.pill, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  pressed: { backgroundColor: colors.greenPressed },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: font.body },
}));
