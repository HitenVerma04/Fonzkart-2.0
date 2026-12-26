// The profile sheet, opened from the round button next to Inbox: who is signed in, light or dark mode, the alert
// sound for new orders, the inbox, and signing out.
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, radius, spacing, makeStyles, useColors, useTheme, type ThemePreference } from '@fonzkart/ui';
import { ALERT_SOUNDS, useAlertSound } from './alertSound';
import { SoundPicker } from './SoundPicker';

const APPEARANCE: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'Phone setting' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function ProfileSheet({ visible, name, detail, role, unread, onInbox, onSignOut, onClose }: {
  visible: boolean;
  name: string;
  detail?: string | null;
  role: string;
  unread: number;
  onInbox: () => void;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { preference, setPreference } = useTheme();
  const { sound } = useAlertSound();
  const [picker, setPicker] = useState(false);
  const rows = [
    { label: 'Alert sound', note: ALERT_SOUNDS.find(s => s.id === sound)?.label ?? 'Honk', onPress: () => { onClose(); setPicker(true); } },
    { label: 'Inbox', note: unread ? `${unread} new` : 'All read', onPress: () => { onClose(); onInbox(); } },
  ];
  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.grip} />
          <View style={styles.who}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
              <Text style={styles.detail} numberOfLines={1}>{[role, detail].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          <Text style={styles.label}>Appearance</Text>
          <View style={styles.segments} accessibilityRole="radiogroup">
            {APPEARANCE.map(a => {
              const on = a.id === preference;
              return (
                <Pressable key={a.id} onPress={() => setPreference(a.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  style={[styles.segment, on && { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.segmentText, on && { color: colors.text, fontWeight: '800' }]}>{a.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.card}>
            {rows.map((row, i) => (
              <View key={row.label}>
                {i > 0 ? <View style={styles.line} /> : null}
                <Pressable onPress={row.onPress} accessibilityRole="button" accessibilityLabel={`${row.label}. ${row.note}`}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowLabel}>{row.label}</Text>
                    <Text style={styles.rowNote}>{row.note}</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <Pressable onPress={() => { onClose(); onSignOut(); }} accessibilityRole="button"
            style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </View>
      </Modal>
      <SoundPicker visible={picker} onClose={() => setPicker(false)} />
    </>
  );
}

const useStyles = makeStyles(colors => ({
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.backdrop },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, paddingHorizontal: spacing.lg + 4, paddingTop: spacing.sm, gap: spacing.sm + 2,
    maxWidth: 720, width: '100%', alignSelf: 'center',
  },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.track, marginBottom: spacing.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 20, fontWeight: '800', color: colors.greenDark },
  name: { fontSize: font.heading, fontWeight: '800', color: colors.navy },
  detail: { fontSize: font.small, color: colors.muted },
  label: { fontSize: font.small, fontWeight: '700', color: colors.muted },
  segments: { flexDirection: 'row', backgroundColor: colors.placeholder, borderRadius: radius.pill, padding: 3, gap: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: 'transparent' },
  segmentText: { fontSize: font.small, fontWeight: '600', color: colors.muted },
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', marginTop: spacing.xs },
  line: { height: 1, backgroundColor: colors.border, marginLeft: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  pressed: { backgroundColor: colors.greenSoft },
  rowLabel: { fontSize: font.body, fontWeight: '700', color: colors.text },
  rowNote: { fontSize: font.small, color: colors.muted },
  chevron: { fontSize: 22, color: colors.muted },
  signOut: { alignItems: 'center', paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.error.border, backgroundColor: colors.error.background },
  signOutText: { fontSize: font.body, fontWeight: '800', color: colors.danger },
}));
