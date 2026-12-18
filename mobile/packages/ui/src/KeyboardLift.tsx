// Keeps what is being typed above the keyboard, in every app.
//
// Android: since edge-to-edge (Expo SDK 54 and later) the app is no longer shrunk for the keyboard; the keyboard simply
// covers the bottom of the screen, and the field being typed in with it. Around an app's screens, KeyboardLift shrinks
// them to the space above the keyboard instead, and Android's scroll views then scroll the focused field into view
// (a scroll view that gets shorter keeps its focused child on screen). Pop-ups are windows of their own, so a
// pop-up's contents use a KeyboardLift of their own (`popup`).
//
// iPhone: the scroll views move the focused field above the keyboard themselves (automaticallyAdjustKeyboardInsets on
// each of them), so around the screens KeyboardLift does nothing there; in a pop-up it lifts the dialog.
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, type StyleProp, type ViewStyle } from 'react-native';

export function KeyboardLift({ children, style, popup = false }: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Inside a Modal (a dialog or a sheet): lifts on iPhone too. */
  popup?: boolean;
}) {
  return (
    <KeyboardAvoidingView behavior="padding" enabled={popup || Platform.OS === 'android'} style={[{ flex: 1 }, style]}>
      {children}
    </KeyboardAvoidingView>
  );
}
