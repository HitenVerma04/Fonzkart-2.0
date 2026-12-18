// The partner's alert sound for new orders and pickups: the honk or one of five others, chosen in the profile and kept
// on this phone. The in-app alarm (PickupAlarm) plays it, and the phone's alerts use the matching Android channel
// ("orders" for the honk, "orders-<id>" for the others), which the backend picks from the choice sent with the push
// token (backend push/PushService.SOUNDS).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';

export type AlertSoundId = 'honk' | 'chime' | 'bell' | 'siren' | 'beeps' | 'pulse';

export const ALERT_SOUNDS: { id: AlertSoundId; label: string; note: string; file: number }[] = [
  { id: 'honk', label: 'Honk', note: 'Loud and short', file: require('../assets/sounds/honk.wav') },
  { id: 'chime', label: 'Chime', note: 'Three rising notes', file: require('../assets/sounds/chime.wav') },
  { id: 'bell', label: 'Bell', note: 'A ringing bell', file: require('../assets/sounds/bell.wav') },
  { id: 'siren', label: 'Siren', note: 'Rising and falling', file: require('../assets/sounds/siren.wav') },
  { id: 'beeps', label: 'Beeps', note: 'Quick bright beeps', file: require('../assets/sounds/beeps.wav') },
  { id: 'pulse', label: 'Pulse', note: 'A deep two-tone pulse', file: require('../assets/sounds/pulse.wav') },
];

const KEY = 'fz-partner-alert-sound';
const isSound = (v: string | null): v is AlertSoundId => ALERT_SOUNDS.some(s => s.id === v);

type Value = { sound: AlertSoundId; file: number; setSound: (id: AlertSoundId) => void };
const HONK_FILE: number = require('../assets/sounds/honk.wav');
const Ctx = createContext<Value>({ sound: 'honk', file: HONK_FILE, setSound: () => undefined });

export function AlertSoundProvider({ children }: { children: ReactNode }) {
  const [sound, setState] = useState<AlertSoundId>('honk');
  useEffect(() => {
    SecureStore.getItemAsync(KEY).then(v => { if (isSound(v)) setState(v); }).catch(() => undefined);
  }, []);
  const setSound = useCallback((id: AlertSoundId) => {
    setState(id);
    SecureStore.setItemAsync(KEY, id).catch(() => undefined);
  }, []);
  const value = useMemo(() => ({ sound, file: ALERT_SOUNDS.find(s => s.id === sound)!.file, setSound }), [sound, setSound]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAlertSound = () => useContext(Ctx);
