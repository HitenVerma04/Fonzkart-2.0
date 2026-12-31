// The Partner app's home screens, piece by piece: a still doodle background made for the screen from the launch
// intro's doodles, a header with the greeting, count tiles that pick a list, pickup cards, an empty state and an
// account sheet, with the moving 3D icons. Same paper, ink and green as the intro; the background never moves once the app is
// open (only the 3D icons and the tab highlights do). At New Year the headers stand on a still night over the city.
import type { ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInr, statusLabel } from '@fonzkart/core';
import { AlwaysDark, CITY_ROOM, Icon3D, NIGHT, NewYearNight, StatusBadge, useSlidingPill, font, radius, spacing, makeStyles, useColors, useTheme, type Icon3DName, type ThemePreference } from '@fonzkart/ui';
import { DarkTop, useIsNewYear } from '@fonzkart/staff';
import { DoodleWall } from '../launch/DoodleWall';
import { launchVariant } from '../launch/LiveScene';
import { INK } from '../launch/scene';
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
  const styles = useStyles();
  const night = useIsNewYear();
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} new` : label} hitSlop={6}
      style={({ pressed }) => [styles.round, dark && styles.roundDark, night && styles.roundNight, pressed && styles.roundPressed]}>
      <Icon name={icon} size={22} color={dark ? '#e7ecf2' : undefined} accent={dark ? '#6ad394' : undefined} />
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
  const { scheme } = useTheme();
  // In dark mode the doodles are a soft texture: clearly there, never loud.
  return <DoodleWall width={width} height={height} seed={launchVariant.seed + salt} pick={count} strength={scheme === 'dark' ? strength * 0.55 : strength} density={0.6}
    color={scheme === 'dark' ? '#7ee2a8' : undefined} />;
}

/** Each kind of user gets their own colour: partners the brand green, field executives a road orange. */
export type RoleLook = { label: string; accent: string; soft: string; ink: string; dark: { soft: string; ink: string } };
export const PARTNER_LOOK: RoleLook = {
  label: 'Partner', accent: '#16a34a', soft: '#f0fdf4', ink: '#15803d', dark: { soft: 'rgba(106,211,148,0.10)', ink: '#6ad394' },
};
export const EXECUTIVE_LOOK: RoleLook = {
  label: 'Field executive', accent: '#ea580c', soft: '#ffedd5', ink: '#9a3412', dark: { soft: 'rgba(251,146,60,0.12)', ink: '#fdba74' },
};

/** The look's colours for the current light or dark mode. */
export function useRoleLook(look: RoleLook): RoleLook {
  const { scheme } = useTheme();
  return scheme === 'dark' ? { ...look, ...look.dark } : look;
}

/** A small pill naming who the app is for ("PARTNER", "FIELD EXECUTIVE"). */
export function RolePill({ look: base }: { look: RoleLook }) {
  const styles = useStyles();
  const look = useRoleLook(base);
  return (
    <View style={[styles.rolePill, { backgroundColor: look.soft, borderColor: look.accent }]}>
      <View style={[styles.roleDot, { backgroundColor: look.accent }]} />
      <Text style={[styles.roleText, { color: look.ink }]}>{look.label}</Text>
    </View>
  );
}

/** What a page's header stands on: the page itself, or at New Year the night over the city, out to the screen's edges. */
function HeaderGround({ children }: { children: ReactNode }) {
  const night = useIsNewYear();
  const { scheme } = useTheme();
  const { width } = useWindowDimensions();
  if (!night) return <>{children}</>;
  const side = Math.max(0, (width - PAGE_MAX) / 2) + spacing.lg + 4; // the list's padding, and what lies beside it on a tablet
  return (
    <View style={{ marginHorizontal: -side, paddingHorizontal: side, paddingBottom: CITY_ROOM - spacing.xs, marginBottom: spacing.sm }}>
      <NewYearNight dark={scheme === 'dark'} radius={28} />
      <AlwaysDark>{children}</AlwaysDark>
    </View>
  );
}

/** Keeps the New Year night behind the phone's clock while the page scrolls; nothing at other times. Goes over the list. */
export function NightTop() {
  const { scheme } = useTheme();
  return useIsNewYear() ? <DarkTop color={NIGHT[scheme].top} /> : null;
}

/** The top of a home screen: greeting, name, the inbox and account buttons, a summary line, then `children`. */
export const HomeHeader = (props: HomeHeadProps) => <HeaderGround><HomeHead {...props} /></HeaderGround>;

type HomeHeadProps = {
  name: string;
  summary: string;
  /** The moving 3D object beside the summary. */
  art: Icon3DName;
  unread: number;
  onInbox: () => void;
  onAccount: () => void;
  /** Whose app this is: a pill above the greeting, in their colour. */
  look?: RoleLook;
  /** Shown under the summary (shortcuts, say). */
  children?: ReactNode;
};

function HomeHead({ name, summary, art, unread, onInbox, onAccount, look, children }: HomeHeadProps) {
  const night = useIsNewYear();
  const { scheme } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
      {look ? <RolePill look={look} /> : null}
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, look && { color: scheme === 'dark' ? look.dark.ink : look.ink }, night && styles.kickerNight]}>
            {night ? 'Happy New Year' : greeting()}
          </Text>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
        </View>
        <RoundButton icon="bell" label="Notifications" badge={unread} onPress={onInbox} />
        <RoundButton icon="user" label="Profile" onPress={onAccount} />
      </View>
      <View style={styles.artRow}>
        <Text style={[styles.summary, night && styles.summaryNight]}>{summary}</Text>
        <Icon3D name={art} size={112} style={styles.art} />
      </View>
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
  const colors = useColors();
  const styles = useStyles();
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
  const styles = useStyles();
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
  items: { id: T; label: string; hint: string; count: number; icon: Icon3DName }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const { scheme } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.focusRow} accessibilityRole="tablist">
      {items.map(item => {
        const on = item.id === value;
        const waiting = item.count > 0;
        return (
          <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            accessibilityLabel={`${item.label}: ${item.count}`}
            style={({ pressed }) => [styles.focus, on && styles.focusOn, on && scheme === 'dark' && styles.focusOnDark, pressed && !on && styles.tilePressed]}>
            <View style={styles.focusTop}>
              <Icon3D name={item.icon} size={64} style={styles.focusIcon} />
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
  const styles = useStyles();
  // The highlight slides from the old stage to the new one.
  const pill = useSlidingPill(Math.max(0, items.findIndex(item => item.id === value)));
  return (
    <View style={styles.stages} accessibilityRole="tablist">
      <Animated.View pointerEvents="none" style={[pill.pillStyle, styles.stageOn, { borderRadius: radius.md }]} />
      {items.map((item, i) => {
        const on = item.id === value;
        return (
          <Pressable key={item.id} onPress={() => onChange(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            accessibilityLabel={`${item.label}: ${item.count}`} onLayout={pill.onLayout(i)}
            style={({ pressed }) => [styles.stage, pressed && !on && styles.tilePressed]}>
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
  const styles = useStyles();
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
  const styles = useStyles();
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

/** The top of a second or third page: its title, a note, and the notifications button. */
export const PageHeader = (props: PageHeadProps) => <HeaderGround><PageHead {...props} /></HeaderGround>;

type PageHeadProps = {
  title: string;
  note?: string;
  art: Icon3DName;
  unread: number;
  onInbox: () => void;
  onAccount: () => void;
  look: RoleLook;
};

function PageHead({ title, note, art, unread, onInbox, onAccount, look }: PageHeadProps) {
  const styles = useStyles();
  const night = useIsNewYear();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
      <RolePill look={look} />
      <View style={styles.topRow}>
        <Text style={[styles.name, { flex: 1 }]} numberOfLines={1}>{title}</Text>
        <RoundButton icon="bell" label="Notifications" badge={unread} onPress={onInbox} />
        <RoundButton icon="user" label="Profile" onPress={onAccount} />
      </View>
      <View style={styles.artRow}>
        <Text style={[styles.summary, night && styles.summaryNight]}>{note}</Text>
        <Icon3D name={art} size={104} style={styles.art} />
      </View>
    </View>
  );
}

/** A card of rows that each open a screen: the account page's settings and shortcuts. */
export function MenuCard({ title, rows }: {
  title?: string;
  rows: { icon: IconName; label: string; note?: string; badge?: number; onPress: () => void; danger?: boolean }[];
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={{ gap: spacing.sm }}>
      {title ? <SectionTitle title={title} /> : null}
      <View style={styles.menuCard}>
        {rows.map((row, i) => (
          <View key={row.label}>
          {i > 0 ? <View style={styles.menuRowLine} /> : null}
          <Pressable onPress={row.onPress} accessibilityRole="button"
            accessibilityLabel={[row.label, row.note].filter(Boolean).join('. ')}
            style={({ pressed }) => [styles.menuRow, pressed && styles.linkPressed]}>
            <View style={styles.menuIcon}>
              <Icon name={row.icon} size={20} accent={row.danger ? colors.danger : INK.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkLabel, row.danger && { color: colors.danger }]}>{row.label}</Text>
              {row.note ? <Text style={styles.linkNote} numberOfLines={1}>{row.note}</Text> : null}
            </View>
            {row.badge ? <View style={styles.menuBadge}><Text style={styles.badgeText}>{row.badge}</Text></View> : null}
            {row.danger ? null : <Icon name="chevron" size={18} color={INK.soft} />}
          </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

export function EmptyList({ title, message, art }: { title: string; message: string; art: Icon3DName }) {
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <Icon3D name={art} size={130} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  );
}

const APPEARANCE: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'Phone setting' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

/** Light or dark mode: follow the phone, or always light, or always dark. */
function Appearance() {
  const colors = useColors();
  const styles = useStyles();
  const { preference, setPreference } = useTheme();
  return (
    <View style={styles.appearance}>
      <Text style={styles.appearanceLabel}>Appearance</Text>
      <View style={styles.segments} accessibilityRole="radiogroup">
        {APPEARANCE.map(a => {
          const on = a.id === preference;
          return (
            <Pressable key={a.id} onPress={() => setPreference(a.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={[styles.segment, on && { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.segmentText, on && { color: colors.text, fontWeight: '800' }]}>{a.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The profile sheet: who is signed in, `children` (appearance, say), shortcuts, help, and signing out. */
export function AccountSheet({ visible, name, detail, role, links, onSignOut, onClose, children }: {
  visible: boolean;
  name: string;
  detail?: string | null;
  role: string;
  links: { icon: IconName; label: string; note?: string; onPress: () => void }[];
  onSignOut: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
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
        <Appearance />
        {children}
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

const useStyles = makeStyles(colors => ({
  header: { gap: spacing.xs + 2, paddingBottom: spacing.xs },
  rolePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 3, marginBottom: spacing.xs,
  },
  roleDot: { width: 7, height: 7, borderRadius: 4 },
  roleText: { fontSize: font.tiny, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  menuCard: {
    backgroundColor: colors.surface, borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.border, overflow: 'hidden',
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2 },
  // The line between rows starts under the text, not under the icon.
  menuRowLine: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: spacing.lg + 38 + spacing.md },
  menuIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.placeholder, alignItems: 'center', justifyContent: 'center' },
  menuBadge: {
    minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.danger, alignItems: 'center',
    justifyContent: 'center',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kicker: { fontSize: font.small, fontWeight: '700', color: colors.greenDark, letterSpacing: 0.2 },
  kickerNight: { color: '#f9e2a6' },
  name: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.navy, letterSpacing: -0.4 },
  artRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  art: { marginVertical: -14, marginRight: -4 },
  summary: { flex: 1, fontSize: font.small + 1, lineHeight: 20, color: colors.muted },
  summaryNight: { color: '#cfd3ec' },
  round: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  roundPressed: { backgroundColor: colors.greenSoft, borderColor: colors.greenBorder },
  // Dark mode: a lighter button so the bell and profile stand out.
  roundDark: { backgroundColor: '#2a3542', borderColor: '#3b4756' },
  roundNight: { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.26)' },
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
    flex: 1, backgroundColor: 'transparent', borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, gap: 6,
  },
  focusOn: { backgroundColor: colors.greenSoft, borderColor: colors.green },
  // Dark mode: a quieter outline, no glow.
  focusOnDark: { backgroundColor: '#1d3529', borderColor: 'rgba(106,211,148,0.45)' },
  focusTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  focusIcon: { margin: -6 },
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

  // Section headings: small capitals in navy, clearly a heading without competing with the page title or the cards.
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, marginBottom: -2 },
  sectionTitle: { fontSize: 12.5, fontWeight: '800', color: colors.navy, letterSpacing: 1, textTransform: 'uppercase' },
  sectionNote: { fontSize: font.tiny + 1, fontWeight: '600', color: colors.muted },

  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md + 2, gap: spacing.sm + 2,
  },
  cardPressed: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  flag: { fontSize: font.tiny + 1, fontWeight: '800', color: colors.greenDark, letterSpacing: 0.3 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  deviceIcon: {
    width: 46, height: 46, borderRadius: 14, backgroundColor: colors.placeholder, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  device: { fontSize: font.body + 1, fontWeight: '700', color: colors.text },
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
  appearance: { gap: spacing.sm, paddingVertical: spacing.sm },
  appearanceLabel: { fontSize: font.small, fontWeight: '700', color: colors.muted },
  segments: { flexDirection: 'row', backgroundColor: colors.placeholder, borderRadius: radius.pill, padding: 3, gap: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: 'transparent' },
  segmentText: { fontSize: font.small, fontWeight: '600', color: colors.muted },
}));
