// Choosing the alert sound: a sheet listing the sounds. Tapping one plays it and picks it; the check marks the choice.
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { font, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';
import { ALERT_SOUNDS, useAlertSound, type AlertSoundId } from '../alertSound';
import { Icon } from './icons';

export function SoundPicker({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { sound, file, setSound } = useAlertSound();
  const player = useAudioPlayer(file);

  useEffect(() => {
    if (!visible) player.pause();
  }, [visible, player]);

  const pick = (id: AlertSoundId) => {
    setSound(id);
    const chosen = ALERT_SOUNDS.find(s => s.id === id)!;
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    player.replace(chosen.file);
    player.loop = false;
    void player.seekTo(0);
    player.play();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.grip} />
        <Text style={styles.title}>Alert sound</Text>
        <Text style={styles.note}>Plays for new orders and pickups. Tap a sound to hear it.</Text>
        <View style={styles.list}>
          {ALERT_SOUNDS.map((s, i) => {
            const on = s.id === sound;
            return (
              <Pressable key={s.id} onPress={() => pick(s.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                accessibilityLabel={`${s.label}. ${s.note}`}
                style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, on && styles.rowOn, pressed && styles.rowPressed]}>
                <View style={[styles.play, on && styles.playOn]}>
                  <View style={[styles.triangle, on && styles.triangleOn]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{s.label}</Text>
                  <Text style={styles.sub}>{s.note}</Text>
                </View>
                {on ? <Icon name="check" size={22} color={colors.green} accent={colors.green} /> : null}
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [styles.done, pressed && { opacity: 0.85 }]}>
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(colors => ({
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.backdrop },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, paddingHorizontal: spacing.lg + 4, paddingTop: spacing.sm, gap: spacing.sm,
    maxWidth: 720, width: '100%', alignSelf: 'center',
  },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.track, marginBottom: spacing.sm },
  title: { fontSize: font.title, fontWeight: '800', color: colors.navy },
  note: { fontSize: font.small + 1, color: colors.muted, marginTop: -4 },
  list: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowOn: { backgroundColor: colors.greenSoft },
  rowPressed: { backgroundColor: colors.greenTint },
  play: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  playOn: { borderColor: colors.green, backgroundColor: colors.green },
  triangle: {
    marginLeft: 3, width: 0, height: 0, borderTopWidth: 6, borderBottomWidth: 6, borderLeftWidth: 10,
    borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: colors.textSoft,
  },
  triangleOn: { borderLeftColor: colors.white },
  label: { fontSize: font.body, fontWeight: '700', color: colors.text },
  sub: { fontSize: font.small, color: colors.muted },
  done: { marginTop: spacing.sm, backgroundColor: colors.green, borderRadius: radius.pill, paddingVertical: spacing.md, alignItems: 'center' },
  doneText: { color: colors.white, fontSize: font.body, fontWeight: '800' },
}));
