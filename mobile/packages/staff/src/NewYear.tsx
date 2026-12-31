// New Year in the staff apps (Partner and Admin): while that theme is on, the top of the home pages is midnight over
// the city, standing still, as these are working screens (the picture is NewYearNight in @fonzkart/ui). The rest of each
// app stays as it is. It is the same switch as for the Customer app and the website: Festive theme in the Admin app.
import { useCallback } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFestiveTheme } from '@fonzkart/api';
import { useTheme } from '@fonzkart/ui';

export const useIsNewYear = () => useFestiveTheme().data?.theme === 'newyear';

/**
 * For a page with a dark header in light mode too: white clock and icons at the top of the phone while the page is in
 * front, on a strip of the header's `color` that stays there as the page scrolls under it.
 */
export function DarkTop({ color }: { color: string }) {
  const { scheme } = useTheme();
  const { top } = useSafeAreaInsets();
  useFocusEffect(useCallback(() => {
    setStatusBarStyle('light');
    return () => setStatusBarStyle(scheme === 'dark' ? 'light' : 'dark');
  }, [scheme]));
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top, backgroundColor: color }} />;
}
