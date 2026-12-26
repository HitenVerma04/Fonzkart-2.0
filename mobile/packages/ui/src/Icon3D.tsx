// The animated 3D icons (filmed by scripts/scene3d at the top of the repository) and the cards built around them, shared by the three apps:
// a small label, a bold title and one line of text under a moving 3D object. A phone set to reduce motion shows the
// first frame, still. The loops also hold still while the app is in the background.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, AppState, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { ORDER_STATUS, isFailed, normalizeStatus } from '@fonzkart/core';
import { makeStyles, useTheme } from './ThemeContext';
import { font, radius, spacing } from './theme';

const SOURCES = {
  phone: require('../assets/icons3d/phone.webp'),
  parcel: require('../assets/icons3d/parcel.webp'),
  scooter: require('../assets/icons3d/scooter.webp'),
  wallet: require('../assets/icons3d/wallet.webp'),
  control: require('../assets/icons3d/control.webp'),
  shop: require('../assets/icons3d/shop.webp'),
  pin: require('../assets/icons3d/pin.webp'),
  gears: require('../assets/icons3d/gears.webp'),
  shield: require('../assets/icons3d/shield.webp'),
  prices: require('../assets/icons3d/prices.webp'),
  mail: require('../assets/icons3d/mail.webp'),
  hub: require('../assets/icons3d/hub.webp'),
  cart: require('../assets/icons3d/cart.webp'),
  people: require('../assets/icons3d/people.webp'),
  calendar: require('../assets/icons3d/calendar.webp'),
  bell: require('../assets/icons3d/bell.webp'),
  invoice: require('../assets/icons3d/invoice.webp'),
  inspect: require('../assets/icons3d/inspect.webp'),
  repair: require('../assets/icons3d/repair.webp'),
} as const;
export type Icon3DName = keyof typeof SOURCES;

/** False while the phone asks for less motion or the app is not in front. */
function useMotionAllowed(): boolean {
  const [reduced, setReduced] = useState(false);
  const [front, setFront] = useState(true);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(on => { if (alive) setReduced(on); }).catch(() => undefined);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const app = AppState.addEventListener('change', s => setFront(s === 'active'));
    return () => {
      alive = false;
      motion.remove();
      app.remove();
    };
  }, []);
  return !reduced && front;
}

/** One 3D icon. Decoration only: the text beside it says what it means. `still` shows its first frame. */
export function Icon3D({ name, size = 72, still = false, style }: {
  name: Icon3DName;
  size?: number;
  still?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const image = useRef<Image>(null);
  const playing = useMotionAllowed() && !still;
  const first = useRef(true);
  useEffect(() => {
    // The first run is `autoplay`'s job: the picture may not be loaded yet.
    if (first.current) {
      first.current = false;
      if (playing) return;
    }
    const change = playing ? image.current?.startAnimating() : image.current?.stopAnimating();
    change?.catch(() => undefined);
  }, [playing]);
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image ref={image} source={SOURCES[name]} autoplay={playing} contentFit="contain" cachePolicy="memory" style={{ width: size, height: size }} />
    </View>
  );
}

/** Which icon stands for an order's stage. */
export function stageIcon(rawStatus: string): Icon3DName {
  if (rawStatus === 'pending_details') return 'calendar';
  const status = normalizeStatus(rawStatus);
  if (isFailed(status)) return 'parcel';
  if (status === ORDER_STATUS.PRICE_REVIEW) return 'inspect';
  if (status === ORDER_STATUS.ASSIGNED) return 'scooter';
  if (status === ORDER_STATUS.PICKED_UP) return 'parcel';
  if (status === ORDER_STATUS.COMPLETED) return 'wallet';
  return 'phone';
}

/** A card with a 3D icon on top, a small label, a bold title and a line of text. Two or three fit side by side. */
export function IconCard({ icon, label, title, note, badge, onPress, style }: {
  icon: Icon3DName;
  label: string;
  title: string;
  note?: string;
  /** A count that waits on someone, in the corner. */
  badge?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const { scheme } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[label, title, note].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.card, scheme === 'dark' && styles.cardDark, pressed && styles.pressed, style]}>
      <Icon3D name={icon} size={92} style={styles.cardIcon} />
      {badge ? <Text style={styles.badge}>{badge > 99 ? '99+' : badge}</Text> : null}
      <Text style={styles.label} numberOfLines={1}>{label}</Text>
      <Text style={styles.title} numberOfLines={2}>{title}</Text>
      {note ? <Text style={styles.note} numberOfLines={2}>{note}</Text> : null}
    </Pressable>
  );
}

/** Lays IconCards out side by side, two to a row on a phone, more on a tablet. */
export function IconCardGrid({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.grid}>{children}</View>;
}

/** A wide card: the text on the left, a larger 3D icon on the right (the top of a list or an order). */
export function IconBanner({ icon, label, title, note, style, children }: {
  icon: Icon3DName;
  label?: string;
  title: string;
  note?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const styles = useStyles();
  const { scheme } = useTheme();
  return (
    <View style={[styles.card, scheme === 'dark' && styles.cardDark, styles.banner, style]}>
      <View style={styles.bannerText}>
        {label ? <Text style={styles.label}>{label}</Text> : null}
        <Text style={styles.bannerTitle}>{title}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {children}
      </View>
      <Icon3D name={icon} size={116} style={styles.bannerIcon} />
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  // A soft glass edge: a bright rim on top and left, a tint of green below.
  card: {
    flexGrow: 1, flexBasis: '44%', minWidth: 140, padding: spacing.lg, paddingTop: spacing.md, borderRadius: 22, borderWidth: 1,
    borderColor: colors.greenBorder, backgroundColor: colors.surface, overflow: 'hidden',
    backgroundImage: 'linear-gradient(150deg, #ffffff 0%, #f6fbf7 45%, #e6f5ea 100%)',
    boxShadow: 'inset 1px 1px 0 rgba(255,255,255,0.95), 0 8px 20px rgba(13,42,34,0.09)',
  },
  cardDark: {
    borderColor: 'rgba(126,226,168,0.20)',
    backgroundImage: 'linear-gradient(150deg, rgba(255,255,255,0.09) 0%, rgba(126,226,168,0.05) 50%, rgba(126,226,168,0.11) 100%)',
    boxShadow: 'inset 1px 1px 0 rgba(255,255,255,0.10), 0 8px 20px rgba(0,0,0,0.30)',
  },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  cardIcon: { marginLeft: -8, marginTop: -4 },
  badge: {
    position: 'absolute', top: spacing.md, right: spacing.md, minWidth: 24, textAlign: 'center', fontSize: font.small, fontWeight: '800',
    color: colors.white, backgroundColor: colors.danger, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden',
  },
  label: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase', color: colors.greenDark },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.2, color: colors.text, marginTop: 2 },
  note: { fontSize: font.small, lineHeight: 18, color: colors.textSoft, marginTop: 3 },
  banner: { flexDirection: 'row', alignItems: 'center', flexGrow: 0, flexBasis: 'auto', gap: spacing.sm, paddingVertical: spacing.md, paddingRight: spacing.sm },
  bannerText: { flex: 1 },
  bannerTitle: { fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3, color: colors.text, marginTop: 2 },
  bannerIcon: { marginVertical: -8 },
}));
