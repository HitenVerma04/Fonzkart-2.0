// The Partner app's home screens, piece by piece: a still doodle background made for the screen from the launch
// intro's doodles, a header with the greeting, count tiles that pick a list, pickup cards, an empty state with a
// doodle and an account sheet. Same paper, ink and green as the intro; nothing moves once the app is open.
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G } from 'react-native-svg';
import { formatInr, statusLabel } from '@fonzkart/core';
import { StatusBadge, colors, font, radius, spacing } from '@fonzkart/ui';
import { DoodleWall } from '../launch/DoodleWall';
import { Paths, launchVariant } from '../launch/LiveScene';
import { INK, PAPER, Pen, riderSprite } from '../launch/scene';
import { Icon, deviceIcon, type IconName } from './icons';

/** The widest a home screen's content gets (tablets, the web). */
export const PAGE_MAX = 720;

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 22) return 'Good evening';
  return 'Working late';
}

/** "Mon 15 Dec". */
export function today(now = new Date()): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[now.getDay()]} ${now.getDate()} ${months[now.getMonth()]}`;
}

function RoundButton({ icon, label, badge, onPress }: { icon: IconName; label: string; badge?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} new` : label} hitSlop={6}
      style={({ pressed }) => [styles.round, pressed && styles.roundPressed]}>
      <Icon name={icon} size={22} />
      {badge ? (
        <View style={styles.badge}><Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text></View>
      ) : null}
    </Pressable>
  );
}

/**
 * A screen's background: a quiet, still wall of doodles laid out for this screen (fewer than the intro's, never a crop
 * of it). `salt` keeps two screens from getting the same layout.
 */
export function ScreenDoodles({ salt, count = 40, strength = 0.42 }: { salt: number; count?: number; strength?: number }) {
  const { width, height } = useWindowDimensions();
  return <DoodleWall width={width} height={height} seed={launchVariant.seed + salt} pick={count} strength={strength} density={0.6} />;
}

/** The top of a home screen: greeting, name, the inbox and account buttons, a summary line, then `children`. */
export function HomeHeader({ name, summary, unread, onInbox, onAccount, children }: {
  name: string;
  summary: string;
  unread: number;
  onInbox: () => void;
  onAccount: () => void;
  /** Shown under the summary (shortcuts, say). */
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>{greeting()}</Text>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
        </View>
        <RoundButton icon="bell" label="Notifications" badge={unread} onPress={onInbox} />
        <RoundButton icon="user" label="Account" onPress={onAccount} />
      </View>
      <Text style={styles.summary}>{summary}</Text>
      {children}
    </View>
  );
}

/** Count tiles that pick which list shows; in a row (`scroll` when there are more than fit). */
export function CountTiles<T extends string>({ items, value, onChange, scroll }: {
  items: { id: T; label: string; count: number; icon: IconName }[];
  value: T;
  onChange: (id: T) => void;
  scroll?: boolean;
}) {
  const tiles = items.map(item => {
    const on = item.id === value;
    return (
      <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
        accessibilityLabel={`${item.label}: ${item.count}`}
        style={({ pressed }) => [styles.tile, scroll ? styles.tileScroll : styles.tileFlex, on && styles.tileOn, pressed && !on && styles.tilePressed]}>
        <View style={styles.tileTop}>
          <Icon name={item.icon} size={20} color={on ? colors.greenDark : INK.ink} />
          <Text style={[styles.tileCount, on && styles.tileCountOn]}>{item.count}</Text>
        </View>
        <Text style={[styles.tileLabel, on && styles.tileLabelOn]} numberOfLines={1}>{item.label}</Text>
      </Pressable>
    );
  });
  return scroll ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tilesScroll} accessibilityRole="tablist"
      style={styles.tilesScrollOuter}>
      {tiles}
    </ScrollView>
  ) : (
    <View style={styles.tiles} accessibilityRole="tablist">{tiles}</View>
  );
}

/** Round shortcuts in a row (they wrap when they do not fit). */
export function LinkChips({ items }: { items: { icon: IconName; label: string; onPress: () => void }[] }) {
  return (
    <View style={styles.chips}>
      {items.map(item => (
        <Pressable key={item.label} onPress={item.onPress} accessibilityRole="button" accessibilityLabel={item.label}
          style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}>
          <Icon name={item.icon} size={16} />
          <Text style={styles.chipText} numberOfLines={1}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Two big tiles side by side for what needs doing now; one with work waiting says so. Picks the list. */
export function FocusTiles<T extends string>({ items, value, onChange }: {
  items: { id: T; label: string; hint: string; count: number; icon: IconName }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.focusRow} accessibilityRole="tablist">
      {items.map(item => {
        const on = item.id === value;
        const waiting = item.count > 0;
        return (
          <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            accessibilityLabel={`${item.label}: ${item.count}`}
            style={({ pressed }) => [styles.focus, on && styles.focusOn, pressed && !on && styles.tilePressed]}>
            <View style={styles.focusTop}>
              <View style={[styles.focusIcon, on && styles.focusIconOn]}><Icon name={item.icon} size={22} /></View>
              <Text style={[styles.focusCount, on && styles.tileCountOn]}>{item.count}</Text>
            </View>
            <View style={styles.focusLabelRow}>
              {waiting ? <View style={styles.waitingDot} /> : null}
              <Text style={[styles.focusLabel, on && styles.tileLabelOn]} numberOfLines={1}>{item.label}</Text>
            </View>
            <Text style={styles.focusHint} numberOfLines={2}>{waiting ? item.hint : 'Nothing waiting'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The other queues as one card of columns, a count over a short label; the chosen one is green. Picks the list. */
export function StageBar<T extends string>({ items, value, onChange }: {
  items: { id: T; label: string; count: number }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.stages} accessibilityRole="tablist">
      {items.map(item => {
        const on = item.id === value;
        return (
          <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            accessibilityLabel={`${item.label}: ${item.count}`}
            style={({ pressed }) => [styles.stage, on && styles.stageOn, pressed && !on && styles.tilePressed]}>
            <Text style={[styles.stageCount, on && styles.tileCountOn]}>{item.count}</Text>
            <Text style={[styles.stageLabel, on && styles.tileLabelOn]} numberOfLines={2}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A heading over a list, with a short note on the right. */
export function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {note ? <Text style={styles.sectionNote}>{note}</Text> : null}
    </View>
  );
}

/** An order in a list: the device, who and where, when, the price and where it stands. */
export function JobCard({ device, orderRef, customer, price, status, lines, flag, onPress }: {
  device: string;
  orderRef: string;
  customer?: string | null;
  price: number;
  status: string;
  /** Detail lines with their icons (the slot, the address, the executive). Empty ones are left out. */
  lines: { icon: IconName; text: string | null | undefined }[];
  /** A short green note at the top ("Open: tap to accept"). */
  flag?: string | null;
  onPress: () => void;
}) {
  const shown = lines.filter(l => l.text);
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`${device}, ${formatInr(price)}, ${statusLabel(status, 'staff')}${customer ? `, ${customer}` : ''}`}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      {flag ? <Text style={styles.flag}>{flag}</Text> : null}
      <View style={styles.cardTop}>
        <View style={styles.deviceIcon}><Icon name={deviceIcon(device)} size={26} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.device} numberOfLines={2}>{device}</Text>
          <Text style={styles.ref} numberOfLines={1}>{[orderRef, customer].filter(Boolean).join(' · ')}</Text>
        </View>
        <Icon name="chevron" size={18} color={INK.soft} />
      </View>
      {shown.length ? (
        <View style={styles.lines}>
          {shown.map((l, i) => (
            <View key={i} style={styles.line}>
              <Icon name={l.icon} size={16} color={INK.soft} />
              <Text style={styles.lineText} numberOfLines={2}>{l.text}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.cardBottom}>
        <StatusBadge status={status} audience="staff" />
        <Text style={styles.price}>{formatInr(price)}</Text>
      </View>
    </Pressable>
  );
}

/** The little doodle for an empty list: a delivery partner waiting by a parcel and a tree. */
function EmptyDoodle() {
  const pen = new Pen(915, [60, 56]);
  pen.shadowLean = [2, 1.5];
  // a tree behind, a parcel in front
  const foot = pen.at(-40, 10), top = pen.at(-40, 10, 15);
  pen.shadow(-39, 11, 7, 5, 14);
  pen.lines([foot, top], 'ink', 1.4);
  pen.blob([top[0], top[1] - 6], 9, 9.5, 'leaf', 'green', 1.4);
  pen.shadow(35, -9, 6, 6, 6);
  pen.block(30, -14, 0, 39, -5, 8, { top: 'leaf', left: 'leaf', right: 'leafDeep', ink: 'green' });
  pen.sparkle([104, 22], 4, 'faint');
  pen.sparkle([30, 20], 3, 'green', 1);
  return (
    <Svg width={150} height={110} viewBox="0 0 120 88">
      <Paths shapes={pen.shapes} />
      <G transform="translate(34 20)">
        <Paths shapes={riderSprite('x+')} />
      </G>
    </Svg>
  );
}

export function EmptyList({ title, message }: { title: string; message: string }) {
  return (
    <View style={styles.empty}>
      <EmptyDoodle />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  );
}

/** The account sheet: who is signed in, shortcuts, and signing out. */
export function AccountSheet({ visible, name, detail, role, links, onSignOut, onClose }: {
  visible: boolean;
  name: string;
  detail?: string | null;
  role: string;
  links: { icon: IconName; label: string; note?: string; onPress: () => void }[];
  onSignOut: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.grip} />
        <View style={styles.who}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.whoName} numberOfLines={1}>{name}</Text>
            <Text style={styles.whoDetail} numberOfLines={1}>{[role, detail].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        {links.map(link => (
          <Pressable key={link.label} onPress={() => { onClose(); link.onPress(); }} accessibilityRole="button"
            style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}>
            <Icon name={link.icon} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={styles.linkLabel}>{link.label}</Text>
              {link.note ? <Text style={styles.linkNote} numberOfLines={1}>{link.note}</Text> : null}
            </View>
            <Icon name="chevron" size={18} color={INK.soft} />
          </Pressable>
        ))}
        <Pressable onPress={() => { onClose(); onSignOut(); }} accessibilityRole="button"
          style={({ pressed }) => [styles.link, styles.signOut, pressed && styles.linkPressed]}>
          <Icon name="logout" size={22} accent={colors.danger} />
          <Text style={[styles.linkLabel, { color: colors.danger }]}>Sign out</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, paddingBottom: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kicker: { fontSize: font.small, fontWeight: '700', color: colors.greenDark, letterSpacing: 0.3 },
  name: { fontSize: 26, fontWeight: '800', color: colors.navy },
  summary: { fontSize: font.small, color: colors.muted, marginTop: -2 },
  round: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  roundPressed: { backgroundColor: colors.greenSoft, borderColor: colors.greenBorder },
  badge: {
    position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.background,
  },
  badgeText: { color: colors.white, fontSize: 10, fontWeight: '800' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md - 2, paddingVertical: 7,
    backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
  },
  chipPressed: { backgroundColor: colors.greenSoft, borderColor: colors.greenBorder },
  chipText: { fontSize: font.small - 0.5, fontWeight: '700', color: colors.text },

  focusRow: { flexDirection: 'row', gap: spacing.sm + 2 },
  focus: {
    flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, gap: 6,
  },
  focusOn: { backgroundColor: colors.greenSoft, borderColor: colors.green },
  focusTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  focusIcon: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: PAPER, borderWidth: 1, borderColor: '#e3eae6',
    alignItems: 'center', justifyContent: 'center',
  },
  focusIconOn: { backgroundColor: colors.surface, borderColor: colors.greenBorder },
  focusCount: { fontSize: 28, fontWeight: '800', color: colors.navy },
  focusLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  waitingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#f59e0b' },
  focusLabel: { flexShrink: 1, fontSize: font.body - 1, fontWeight: '800', color: colors.text },
  focusHint: { fontSize: font.tiny + 1, color: colors.muted, lineHeight: 16 },

  stages: {
    flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.border,
    padding: 4, gap: 2,
  },
  stage: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm + 2, paddingHorizontal: 2, borderRadius: radius.md, gap: 2 },
  stageOn: { backgroundColor: colors.greenSoft },
  stageCount: { fontSize: 19, fontWeight: '800', color: colors.navy },
  stageLabel: { fontSize: font.tiny, fontWeight: '700', color: colors.muted, textAlign: 'center' },

  tiles: { flexDirection: 'row', gap: spacing.sm },
  tilesScrollOuter: { marginHorizontal: -spacing.lg },
  tilesScroll: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  tile: {
    backgroundColor: colors.surface, borderRadius: radius.md + 2, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.sm + 2, gap: 6,
  },
  tileFlex: { flex: 1 },
  tileScroll: { width: 112 },
  tileOn: { backgroundColor: colors.greenSoft, borderColor: colors.green },
  tilePressed: { backgroundColor: colors.placeholder },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileCount: { fontSize: 20, fontWeight: '800', color: colors.navy },
  tileCountOn: { color: colors.greenDark },
  tileLabel: { fontSize: font.tiny + 0.5, fontWeight: '700', color: colors.muted },
  tileLabelOn: { color: colors.greenDark },

  section: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing.sm },
  sectionTitle: { fontSize: font.heading, fontWeight: '800', color: colors.navy },
  sectionNote: { fontSize: font.tiny + 1, color: colors.muted },

  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md + 2, gap: spacing.sm + 2,
  },
  cardPressed: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  flag: { fontSize: font.tiny + 1, fontWeight: '800', color: colors.greenDark, letterSpacing: 0.3 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  deviceIcon: {
    width: 46, height: 46, borderRadius: 14, backgroundColor: PAPER, borderWidth: 1, borderColor: '#e3eae6',
    alignItems: 'center', justifyContent: 'center',
  },
  device: { fontSize: font.body + 1, fontWeight: '800', color: colors.text },
  ref: { fontSize: font.small - 1, color: colors.muted },
  lines: { gap: 6, paddingTop: spacing.sm + 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  lineText: { flex: 1, fontSize: font.small, color: colors.textSoft, lineHeight: 18 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { fontSize: font.heading + 1, fontWeight: '800', color: colors.green },

  empty: { alignItems: 'center', paddingVertical: spacing.xl, paddingHorizontal: spacing.lg, gap: spacing.xs },
  emptyTitle: { fontSize: font.heading, fontWeight: '800', color: colors.navy, marginTop: spacing.sm },
  emptyText: { fontSize: font.small, color: colors.muted, textAlign: 'center', maxWidth: 300, lineHeight: 19 },

  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.backdrop },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs,
    maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center',
  },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.track, marginBottom: spacing.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, marginBottom: spacing.xs },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 20, fontWeight: '800', color: colors.greenDark },
  whoName: { fontSize: font.heading, fontWeight: '800', color: colors.navy },
  whoDetail: { fontSize: font.small, color: colors.muted },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  linkPressed: { backgroundColor: colors.greenSoft },
  linkLabel: { fontSize: font.body, fontWeight: '700', color: colors.text },
  linkNote: { fontSize: font.small - 1, color: colors.muted },
  signOut: { marginTop: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, borderRadius: 0 },
});
