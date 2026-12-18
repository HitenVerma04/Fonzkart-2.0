import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { createQueryClient } from '@fonzkart/api';
import { useMemo } from 'react';
import { KeyboardLift, ThemeProvider, screenOptionsFor, useColors, useTheme, useRefreshOnAppFocus } from '@fonzkart/ui';
import { themeStorage } from '../src/themeStorage';
import { partnerPalettes } from '../src/darkPalette';
import { PartnerNotifications } from '../src/notifications';
import { PickupAlarm } from '../src/PickupAlarm';
import { LaunchIntro } from '../src/LaunchIntro';
import { PartnerSessionProvider } from '../src/session';
import { AlertSoundProvider } from '../src/alertSound';

const queryClient = createQueryClient();

export default function RootLayout() {
  useRefreshOnAppFocus();
  return (
    <ThemeProvider storage={themeStorage} palettes={partnerPalettes}>
      <App />
    </ThemeProvider>
  );
}

function App() {
  const { scheme } = useTheme();
  const colors = useColors();
  const screenOptions = useMemo(() => screenOptionsFor(colors), [colors]);
  return (
    <QueryClientProvider client={queryClient}>
      <PartnerSessionProvider>
       <AlertSoundProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <KeyboardLift>
          <Stack screenOptions={screenOptions}>
            <Stack.Screen name="index" options={{ headerShown: false, title: 'Fonzkart Partner' }} />
            <Stack.Screen name="apply" options={{ title: 'Become a partner' }} />
            <Stack.Screen name="rider/index" options={{ title: 'My pickups', headerShown: false }} />
            <Stack.Screen name="rider/[id]" options={{ title: 'Pickup' }} />
            <Stack.Screen name="rider/check/[id]" options={{ title: 'Device check' }} />
            <Stack.Screen name="rider/inbox" options={{ title: 'Notifications' }} />
            <Stack.Screen name="partner/index" options={{ title: 'Orders', headerShown: false }} />
            <Stack.Screen name="partner/order/[id]" options={{ title: 'Order' }} />
            <Stack.Screen name="partner/team" options={{ title: 'My executives' }} />
            <Stack.Screen name="partner/areas" options={{ title: 'Service areas' }} />
            <Stack.Screen name="partner/categories" options={{ title: 'Device categories' }} />
            <Stack.Screen name="partner/inbox" options={{ title: 'Notifications' }} />
            <Stack.Screen name="partner/wallet" options={{ title: 'Wallet' }} />
          </Stack>
        </KeyboardLift>
        <PartnerNotifications />
        <PickupAlarm />
        <LaunchIntro />
       </AlertSoundProvider>
      </PartnerSessionProvider>
    </QueryClientProvider>
  );
}
