import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider, createQueryClient } from '@fonzkart/api';
import { useMemo } from 'react';
import { KeyboardLift, ThemeProvider, screenOptionsFor, staffPalettes, useColors, useRefreshOnAppFocus, useTheme } from '@fonzkart/ui';
import { themeStorage } from '../src/themeStorage';
import { AlertSoundProvider } from '../src/alertSound';
import { AdminNotifications } from '../src/notifications';
import { LaunchIntro } from '../src/LaunchIntro';
import { tokenStorage } from '../src/tokenStorage';

const queryClient = createQueryClient();

export default function RootLayout() {
  useRefreshOnAppFocus();
  return (
    <ThemeProvider storage={themeStorage} palettes={staffPalettes}>
      <AlertSoundProvider>
        <App />
      </AlertSoundProvider>
    </ThemeProvider>
  );
}

function App() {
  const { scheme } = useTheme();
  const colors = useColors();
  const screenOptions = useMemo(() => screenOptionsFor(colors), [colors]);
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider storage={tokenStorage}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <KeyboardLift>
          <Stack screenOptions={screenOptions}>
            <Stack.Screen name="index" options={{ headerShown: false, title: 'Fonzkart Admin' }} />
            <Stack.Screen name="orders/index" options={{ title: 'Orders' }} />
            <Stack.Screen name="orders/[id]" options={{ title: 'Order' }} />
            <Stack.Screen name="partners" options={{ title: 'Partners' }} />
            <Stack.Screen name="partner-applications" options={{ title: 'Partner applications' }} />
            <Stack.Screen name="pincode-requests" options={{ title: 'Pincode requests' }} />
            <Stack.Screen name="category-requests" options={{ title: 'Category requests' }} />
            <Stack.Screen name="wallets" options={{ title: 'Partner wallets' }} />
            <Stack.Screen name="leads" options={{ title: 'Leads' }} />
            <Stack.Screen name="wallet/[id]" options={{ title: 'Wallet' }} />
            <Stack.Screen name="riders" options={{ title: 'Field executives' }} />
            <Stack.Screen name="cities" options={{ title: 'Cities' }} />
            <Stack.Screen name="zonal-heads" options={{ title: 'Zonal heads' }} />
            <Stack.Screen name="users" options={{ title: 'Users & roles' }} />
            <Stack.Screen name="rm" options={{ title: 'RM dashboard' }} />
            <Stack.Screen name="pricing" options={{ title: 'Pricing rules' }} />
            <Stack.Screen name="pricing-engine" options={{ title: 'Pricing engine' }} />
            <Stack.Screen name="inbox" options={{ title: 'Notifications' }} />
            <Stack.Screen name="catalog/index" options={{ title: 'Catalog' }} />
            <Stack.Screen name="catalog/brand/[id]" options={{ title: 'Models' }} />
            <Stack.Screen name="catalog/model/[id]" options={{ title: 'Variants' }} />
            <Stack.Screen name="homepage" options={{ title: 'Landing page' }} />
            <Stack.Screen name="carousel" options={{ title: 'Edit carousel view' }} />
            <Stack.Screen name="festive-theme" options={{ title: 'Festive theme' }} />
            <Stack.Screen name="screen-guards" options={{ title: 'Screen guard store' }} />
            <Stack.Screen name="shop-orders" options={{ title: 'Shop orders' }} />
            <Stack.Screen name="refurbished" options={{ title: 'Refurbished devices' }} />
            <Stack.Screen name="buy-orders" options={{ title: 'Device orders' }} />
            <Stack.Screen name="repair-prices" options={{ title: 'Repair prices' }} />
            <Stack.Screen name="repair-bookings" options={{ title: 'Repair bookings' }} />
            <Stack.Screen name="email/index" options={{ title: 'Email' }} />
            <Stack.Screen name="email/[id]" options={{ title: 'Message' }} />
            <Stack.Screen name="email/compose" options={{ title: 'New email' }} />
          </Stack>
        </KeyboardLift>
        <AdminNotifications />
        <LaunchIntro />
      </SessionProvider>
    </QueryClientProvider>
  );
}
