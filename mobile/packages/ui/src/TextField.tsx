import { useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { makeStyles, useColors } from './ThemeContext';
import { font, radius, spacing } from './theme';

/**
 * A labelled text box. `error` (from the @fonzkart/core checks: phoneProblem, emailProblem, …) is shown in red under
 * the box once the person leaves the field, or at once with `showError` (set it after a submit with mistakes), so
 * nobody is told off for a number they are still typing. A field that was wrong and is now right turns green.
 * A password (`secureTextEntry`) gets a Show / Hide button, so people can check what they typed.
 */
export function TextField({ label, prefix, hint, error, showError, onBlur, onChangeText, ...input }: TextInputProps & {
  label: string;
  prefix?: string;
  hint?: string;
  /** What is wrong with the value, or null/undefined when it is fine. */
  error?: string | null;
  /** Show the error even before the field was left (after the person pressed the button). */
  showError?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const [left, setLeft] = useState(false);
  const [wasWrong, setWasWrong] = useState(false);
  // A form that empties its boxes after it was sent starts afresh: no "Enter your name" next to "Sent". A box emptied by
  // hand keeps its message (`typed` is then empty too).
  const [typed, setTyped] = useState(input.value);
  const [last, setLast] = useState(input.value);
  if (last !== input.value) {
    setLast(input.value);
    if (!input.value && typed) {
      setLeft(false);
      setWasWrong(false);
    }
  }
  const visibleError = error && (left || showError) ? error : null;
  if (visibleError && !wasWrong) setWasWrong(true);
  const fixed = wasWrong && !error && !!input.value;
  const secret = !!input.secureTextEntry;
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, visibleError ? styles.boxError : fixed ? styles.boxOk : null]}>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
          accessibilityHint={visibleError ?? undefined}
          aria-invalid={!!visibleError}
          {...(secret ? { autoCapitalize: 'none' as const, autoCorrect: false, spellCheck: false } : null)}
          {...input}
          onChangeText={text => { setTyped(text); onChangeText?.(text); }}
          secureTextEntry={secret && !shown}
          onBlur={e => {
            setLeft(true);
            onBlur?.(e);
          }}
          style={[styles.input, input.style]}
        />
        {fixed ? <Text style={styles.ok} accessibilityLabel="Looks good">✓</Text> : null}
        {secret ? (
          <Pressable onPress={() => setShown(s => !s)} hitSlop={10} accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'} style={styles.reveal}>
            <Text style={styles.revealText}>{shown ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : null}
      </View>
      {visibleError ? (
        <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">⚠ {visibleError}</Text>
      ) : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  field: { gap: spacing.xs },
  label: { fontSize: font.small, fontWeight: '600', color: colors.textSoft },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  boxError: { borderColor: colors.danger, borderWidth: 1.5 },
  boxOk: { borderColor: colors.green },
  prefix: { fontSize: font.body, color: colors.muted, marginRight: spacing.sm },
  input: { flex: 1, fontSize: font.body, color: colors.text, paddingVertical: spacing.sm },
  ok: { fontSize: font.body, fontWeight: '800', color: colors.green, marginLeft: spacing.sm },
  reveal: { marginLeft: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.xs },
  revealText: { fontSize: font.small, fontWeight: '700', color: colors.greenDark },
  hint: { fontSize: font.tiny, color: colors.muted },
  error: { fontSize: font.small, fontWeight: '600', color: colors.danger },
}));
