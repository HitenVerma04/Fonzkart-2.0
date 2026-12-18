// A small dialog asking for one line of text (a reason, a payment reference). React Native's Alert.prompt is
// iPhone-only, so the apps use this on both platforms.
import { useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Button } from './Button';
import { KeyboardLift } from './KeyboardLift';
import { TextField } from './TextField';
import { makeStyles } from './ThemeContext';
import { font, radius, spacing } from './theme';

export function TextPrompt({ visible, title, message, label, placeholder, initialText, confirmLabel, required, keyboardType, onSubmit, onClose }: {
  visible: boolean;
  title: string;
  /** The text the field opens with (it can be changed). */
  initialText?: string;
  message?: string;
  label: string;
  placeholder?: string;
  confirmLabel: string;
  required?: boolean;
  keyboardType?: 'default' | 'number-pad';
  onSubmit: (text: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [text, setText] = useState('');
  useEffect(() => {
    // Only when the dialog opens: what the person typed is never replaced while it is open.
    if (visible) setText(initialText ?? '');
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardLift popup style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <TextField label={label} value={text} onChangeText={setText} placeholder={placeholder} autoFocus keyboardType={keyboardType} />
          <View style={styles.actions}>
            <View style={styles.action}><Button title="Cancel" variant="secondary" onPress={onClose} /></View>
            <View style={styles.action}>
              <Button title={confirmLabel} disabled={required && !text.trim()} onPress={() => onSubmit(text.trim())} />
            </View>
          </View>
        </View>
      </KeyboardLift>
    </Modal>
  );
}

const useStyles = makeStyles(colors => ({
  backdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: spacing.lg },
  dialog: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { fontSize: font.heading, fontWeight: '800', color: colors.navy },
  message: { fontSize: font.small, color: colors.muted },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { flex: 1 },
}));
