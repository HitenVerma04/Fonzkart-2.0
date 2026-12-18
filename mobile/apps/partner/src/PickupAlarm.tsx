// The new-pickup alarm in the Partner app. A new pickup rings until the partner accepts it or pauses it (backend
// PickupAlarm: the honk is pushed again every half minute, for ten minutes at most). While the app is open, a
// full-screen alarm covers it with the honk looping, and only Accept and Pause stop it. The pushes carry the same two
// buttons (PICKUP_ALARM, set up below), so the partner can answer from the notification too.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { staffKeys, staffOrdersApi } from '@fonzkart/api';
import { usePartnerSession } from './session';
import { useAlertSound } from './alertSound';

/** The same id as backend PickupAlarm.CATEGORY. */
export const PICKUP_ALARM = 'pickup_alarm';


/** The Accept and Pause buttons on a ringing pickup's notification. */
export async function setUpAlarmButtons() {
  if (Platform.OS === 'web') return;
  await Notifications.setNotificationCategoryAsync(PICKUP_ALARM, [
    { identifier: 'accept', buttonTitle: 'Accept', options: { opensAppToForeground: true } },
    { identifier: 'pause', buttonTitle: 'Pause', options: { opensAppToForeground: true } },
  ]).catch(() => undefined);
}

/** Clears this order's notifications from the phone once it is answered. */
export async function clearAlarmNotifications(orderId: string) {
  if (Platform.OS === 'web') return;
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  await Promise.all(shown.filter(n => n.request.content.data?.orderId === orderId)
    .map(n => Notifications.dismissNotificationAsync(n.request.identifier).catch(() => undefined)));
}

function message(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.';
}

export function PickupAlarm() {
  const { session } = usePartnerSession();
  const isPartner = session.status === 'partner';
  const client = useQueryClient();
  const alarms = useQuery({
    queryKey: staffKeys.alarms,
    queryFn: ({ signal }) => staffOrdersApi.alarms(signal),
    enabled: isPartner,
    refetchInterval: isPartner ? 15_000 : false,
  });
  const current = isPartner ? alarms.data?.[0] : undefined;
  const { file } = useAlertSound(); // the partner's chosen alert sound
  const player = useAudioPlayer(file);
  const [busy, setBusy] = useState<'accept' | 'pause' | null>(null);
  const [error, setError] = useState('');
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  }, []);

  // The honk loops for as long as something rings.
  useEffect(() => {
    if (!current) {
      player.pause();
      return;
    }
    setError('');
    player.loop = true;
    void player.seekTo(0);
    player.play();
    const ring = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.out(Easing.cubic), useNativeDriver: true }));
    ring.start();
    return () => {
      ring.stop();
      pulse.setValue(0);
    };
  }, [current?.orderId, player, pulse]);

  if (!current) return null;

  const done = async (orderId: string) => {
    await clearAlarmNotifications(orderId);
    await client.invalidateQueries({ queryKey: staffKeys.alarms });
    await client.invalidateQueries({ queryKey: ['staff', 'orders'] });
  };

  const accept = async () => {
    setBusy('accept');
    setError('');
    try {
      await staffOrdersApi.accept(current.orderId);
      player.pause();
      await done(current.orderId);
      router.push({ pathname: '/partner/order/[id]', params: { id: current.orderId } });
    } catch (e) {
      setError(message(e));
      await client.invalidateQueries({ queryKey: staffKeys.alarms });
    } finally {
      setBusy(null);
    }
  };

  const pause = async () => {
    setBusy('pause');
    setError('');
    try {
      await staffOrdersApi.pauseAlarm(current.orderId);
      player.pause();
      await done(current.orderId);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  };

  const more = (alarms.data?.length ?? 1) - 1;
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={styles.screen}>
        <View style={styles.middle}>
          <View style={styles.bellWrap}>
            <Animated.View style={[styles.ring, {
              opacity: pulse.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.7] }) }],
            }]} />
            <View style={styles.bell}><Text style={styles.bellIcon}>🔔</Text></View>
          </View>
          <Text style={styles.kicker}>{current.title}</Text>
          <Text style={styles.body}>{current.body}</Text>
          {more > 0 ? <Text style={styles.more}>{more} more waiting after this one</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
        <View style={styles.buttons}>
          <Pressable onPress={() => void accept()} disabled={!!busy} accessibilityRole="button"
            style={({ pressed }) => [styles.accept, (pressed || busy === 'accept') && styles.pressed]}>
            <Text style={styles.acceptText}>{busy === 'accept' ? 'Accepting…' : 'Accept'}</Text>
          </Pressable>
          <Pressable onPress={() => void pause()} disabled={!!busy} accessibilityRole="button"
            style={({ pressed }) => [styles.pause, (pressed || busy === 'pause') && styles.pressed]}>
            <Text style={styles.pauseText}>{busy === 'pause' ? 'Pausing…' : 'Pause'}</Text>
          </Pressable>
          <Text style={styles.hint}>Pause stops the ringing on this phone. The pickup stays in your orders until another partner accepts it.</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#052e16', paddingHorizontal: 24, paddingTop: 72, paddingBottom: 40, justifyContent: 'space-between' },
  middle: { alignItems: 'center', gap: 12 },
  bellWrap: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  ring: { position: 'absolute', width: 160, height: 160, borderRadius: 80, borderWidth: 4, borderColor: '#4ade80' },
  bell: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' },
  bellIcon: { fontSize: 52 },
  kicker: { color: '#86efac', fontSize: 14, fontWeight: '800', letterSpacing: 2, textTransform: 'uppercase', textAlign: 'center' },
  body: { color: '#ffffff', fontSize: 22, fontWeight: '700', lineHeight: 30, textAlign: 'center' },
  more: { color: '#bbf7d0', fontSize: 14, textAlign: 'center' },
  error: { color: '#fecaca', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  buttons: { gap: 12 },
  accept: { backgroundColor: '#22c55e', borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  acceptText: { color: '#052e16', fontSize: 20, fontWeight: '900' },
  pause: { borderRadius: 18, paddingVertical: 16, alignItems: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' },
  pauseText: { color: '#ffffff', fontSize: 18, fontWeight: '800' },
  pressed: { opacity: 0.75 },
  hint: { color: 'rgba(255,255,255,0.65)', fontSize: 13, textAlign: 'center', marginTop: 4 },
});
