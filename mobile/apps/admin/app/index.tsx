// Sign-in, then the dashboard, a navy "control room" on three pages (a bottom bar):
//   Overview    the live order counts and what is waiting for a decision (requests, payouts)
//   Operations  orders, leads, wallets, partners, executives, cities and people
//   Setup       prices and catalog, store, buy and repair, the Customer app and mail
// The round button next to Inbox opens the profile: light or dark mode, the alert sound, and signing out.
// Each page lists only the sections the signed-in role may open (as the website's sidebar). At New Year the band on top is
// a still night over the city.
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi, useCategoryRequests, usePincodeRequests, useSession, useStaffInbox, useStaffOrders, useUnassignedCount, useWalletPayouts } from '@fonzkart/api';
import { ORDER_STATUS, emailOrPhoneProblem, isFailed, normalizeStatus } from '@fonzkart/core';
import { DarkTop, useIsNewYear } from '@fonzkart/staff';
import { Button, CITY_ROOM, Icon3D, IconCard, IconCardGrid, Loading, Logo, NIGHT, NewYearNight, Notice, SearchField, TAB_BAR_SPACE, TabBar, TextField, font, radius, spacing, makeStyles, useColors, useTheme, type Icon3DName } from '@fonzkart/ui';
import { ADMIN_APP_ROLES, GROUPS, sectionsFor, type Group } from '../src/menu';
import { Doodles } from '../src/Doodles';
import { ProfileSheet } from '../src/ProfileSheet';

type Page = 'overview' | 'operations' | 'setup';
// The band on top: a deep brand green (a shade darker in dark mode), its controls a see-through white on it.
const BAND = '#0d2a22';
const BAND_DARK = '#10211b';
const ON_BAND = 'rgba(255,255,255,0.08)';
const ON_BAND_LINE = 'rgba(255,255,255,0.12)';
const BAND_SOFT = '#a8c5b9';
// What each order count means at a glance: amber waits on someone, green is moving, red went wrong.
const TONES = { act: '#fbbf24', flow: '#4ade80', bad: '#f87171' } as const;
type TileTone = keyof typeof TONES | null;
const OPERATIONS: Group[] = ['Orders', 'People & places'];
const SETUP: Group[] = ['Sell: prices & catalog', 'Store, Buy & Repair', 'Customer app', 'Mail'];
/** The sections that wait on a decision, shown on Overview with their counts. */
const DECISIONS = ['/partner-applications', '/pincode-requests', '/category-requests', '/wallets', '/leads'];

/** How those sections read on their Overview cards. */
const CARD: Record<string, { label: string; title: string; note: string }> = {
  '/partner-applications': { label: 'Applications', title: 'New partners', note: 'Check documents and onboard' },
  '/pincode-requests': { label: 'Pincodes', title: 'Areas', note: 'Partners asking for more areas' },
  '/category-requests': { label: 'Categories', title: 'Devices', note: 'Partners asking for more devices' },
  '/wallets': { label: 'Wallets', title: 'Payouts', note: 'Balances and customer payouts' },
  '/leads': { label: 'Leads', title: 'Quick bookings', note: 'Call and complete the details' },
};

const ROLE_NAMES: Record<string, string> = {
  SUPER_ADMIN: 'Super admin', ADMIN: 'Admin', ZONAL_HEAD: 'Zonal head', RELATIONSHIP_MANAGER: 'Relationship manager',
};

export default function Home() {
  const { session } = useSession();
  if (session.status === 'loading') return <Loading />;
  if (session.status === 'signedOut') return <SignIn />;
  if (!ADMIN_APP_ROLES.includes(session.user.role)) return <WrongApp role={session.user.role} />;
  return <Dashboard name={session.user.name} role={session.user.role} email={session.user.email} />;
}

function SignIn() {
  const styles = useStyles();
  const { signIn } = useSession();
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const ready = () => { setTried(true); return !emailOrPhoneProblem(id) && !!password; };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await authApi.signIn(id, password);
      if (outcome.kind === 'signedIn') await signIn(outcome.token);
      else setError(outcome.kind === 'error' ? outcome.message : 'Verify your email on the website first.');
    } catch (e) {
      setError(e instanceof Error && !/network|fetch/i.test(e.message) ? e.message : 'Could not reach Fonzkart. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.signIn} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <Logo variant="stacked" height={120} />
          <Text style={styles.app}>Admin</Text>
        </View>
        <TextField label="Email or phone number" value={id} onChangeText={setId} autoCapitalize="none" autoCorrect={false}
          textContentType="username" placeholder="Email or 10-digit number" error={emailOrPhoneProblem(id)} showError={tried} />
        <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password"
          error={password ? null : 'Enter your password.'} showError={tried} onSubmitEditing={() => { if (ready()) void submit(); }} />
        {error ? <Notice tone="error" text={error} /> : null}
        <Button title="Sign in" loading={busy} onPress={() => { if (ready()) void submit(); }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function WrongApp({ role }: { role: string }) {
  const styles = useStyles();
  const { signOut } = useSession();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Notice text={role === 'PARTNER' || role === 'FIELD_EXECUTIVE'
          ? 'Partners and field executives use the Fonzkart Partner app.'
          : 'This app is for Fonzkart staff. Customers use the Fonzkart app.'} />
        <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
      </View>
    </SafeAreaView>
  );
}

function Dashboard({ name, role, email }: { name: string; role: string; email?: string | null }) {
  const colors = useColors();
  const night = useIsNewYear();
  const { scheme } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { signOut } = useSession();
  const page = useStaffOrders(true);
  const unassigned = useUnassignedCount(true);
  const inbox = useStaffInbox(true);
  // Partners waiting for pincodes: a count on the menu item (admins and zonal heads decide them).
  const pincodeRequests = usePincodeRequests('pending', role !== 'RELATIONSHIP_MANAGER');
  const categoryRequests = useCategoryRequests('pending', role !== 'RELATIONSHIP_MANAGER');
  // Customer payouts an admin has to finish (transfer by hand, or a failed one).
  const payouts = useWalletPayouts('open', role === 'SUPER_ADMIN' || role === 'ADMIN');
  const waiting: Record<string, number> = {
    '/pincode-requests': pincodeRequests.data?.length ?? 0,
    '/category-requests': categoryRequests.data?.length ?? 0,
    '/wallets': payouts.data?.filter(p => p.status !== 'sending').length ?? 0,
  };
  const unread = inbox.data?.filter(n => !n.isRead).length ?? 0;
  const orders = page.data?.orders ?? [];
  const count = (pred: (status: string, riderId: string | null) => boolean) =>
    orders.filter(o => pred(normalizeStatus(o.status), o.riderId)).length;
  // Each tile opens the orders list on its own status.
  const tiles: { label: string; filter: string; value: number; tone: TileTone }[] = [
    { label: 'Waiting for executive', filter: 'new', tone: 'act', value: unassigned.data ?? count((s, r) => s === normalizeStatus(ORDER_STATUS.PENDING) && !r) },
    { label: 'Approvals', filter: 'review', tone: 'act', value: count(s => s === ORDER_STATUS.PRICE_REVIEW) },
    { label: 'Out for pickup', filter: 'active', tone: 'flow', value: count(s => s === ORDER_STATUS.ASSIGNED) },
    { label: 'Picked up', filter: 'picked', tone: 'flow', value: count(s => s === ORDER_STATUS.PICKED_UP) },
    { label: 'At hub', filter: 'hub', tone: null, value: count(s => s === ORDER_STATUS.COMPLETED) },
    { label: 'Failed', filter: 'failed', tone: 'bad', value: count(s => isFailed(s)) },
  ];
  const [query, setQuery] = useState('');
  const [pageId, setPageId] = useState<Page>('overview');
  const [profile, setProfile] = useState(false);
  const openProfile = () => setProfile(true);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pageId === 'overview') return false;
      setPageId('overview');
      return true;
    });
    return () => sub.remove();
  }, [pageId]);
  const mine = useMemo(() => sectionsFor(role), [role]);
  const groupsOf = (which: Group[]) => {
    const q = query.trim().toLowerCase();
    const found = mine.filter(s => which.includes(s.group) && (!q || `${s.title} ${s.detail} ${s.group}`.toLowerCase().includes(q)));
    return GROUPS.filter(g => which.includes(g)).map(g => ({ title: g, sections: found.filter(s => s.group === g) })).filter(g => g.sections.length);
  };
  const decisions = mine.filter(s => DECISIONS.includes(s.href));
  const waitingTotal = Object.values(waiting).reduce((a, b) => a + b, 0);
  const hour = new Date().getHours();
  const greeting = night ? 'Happy New Year' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const busy = tiles.filter(t => t.filter !== 'hub' && t.filter !== 'failed').reduce((a, t) => a + t.value, 0);

  const sectionRows = (sections: typeof mine) => sections.map((s, i) => (
    <Pressable key={s.href} onPress={() => router.push(s.href)} accessibilityRole="button" accessibilityLabel={`${s.title}. ${s.detail}`}
      style={({ pressed }) => [styles.section, i > 0 && styles.sectionLine, pressed && styles.pressed]}>
      <Icon3D name={s.icon} size={46} still />
      <View style={styles.flex}>
        <Text style={styles.sectionTitle}>{s.title}</Text>
        <Text style={styles.sectionDetail}>{s.detail}</Text>
      </View>
      {waiting[s.href] ? <Text style={styles.badge}>{waiting[s.href]}</Text> : null}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  ));

  const sectionsPage = (title: string, note: string, icon: Icon3DName, which: Group[], extra?: ReactNode) => {
    const groups = groupsOf(which);
    return (
      <>
        <Band title={title} note={note} icon={icon} unread={unread} onInbox={() => router.push('/inbox')} name={name} onProfile={openProfile} />
        <View style={styles.body}>
          <SearchField placeholder="Find a section" value={query} onChangeText={setQuery} />
          {groups.length ? groups.map(g => (
            <View key={g.title} style={styles.group}>
              <Text style={styles.groupTitle}>{g.title}</Text>
              <View style={styles.card}>{sectionRows(g.sections)}</View>
            </View>
          )) : <Text style={styles.sectionDetail}>No section here matches "{query.trim()}".</Text>}
          {extra}
        </View>
      </>
    );
  };

  return (
    <View style={styles.safe}>
      <Doodles seed={pageId === 'overview' ? 401 : pageId === 'operations' ? 409 : 419} />
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={page.isRefetching} tintColor={colors.white}
          onRefresh={() => { void page.refetch(); void unassigned.refetch(); }} />}>
        {pageId === 'overview' ? (
          <>
            <Band title={`${greeting}, ${name.split(' ')[0]}`} note={ROLE_NAMES[role] ?? role} icon="control" unread={unread}
              onInbox={() => router.push('/inbox')} name={name} onProfile={openProfile} logo>
              <View style={styles.tiles}>
                {tiles.map(t => {
                  const tone = t.value > 0 && t.tone ? TONES[t.tone] : null;
                  return (
                  <Pressable key={t.label} style={({ pressed }) => [styles.tile, tone ? { borderColor: tone + '59' } : null, pressed && styles.tilePressed]}
                    onPress={() => router.push({ pathname: '/orders', params: { filter: t.filter } })} accessibilityRole="button"
                    accessibilityLabel={`${t.label}: ${t.value}. Opens these orders.`}>
                    <View style={styles.tileTop}>
                      <Text style={styles.tileValue}>{page.isPending ? '…' : t.value}</Text>
                      {tone ? <View style={[styles.tileDot, { backgroundColor: tone }]} /> : null}
                    </View>
                    <Text style={styles.tileLabel}>{t.label}</Text>
                  </Pressable>
                  );
                })}
              </View>
            </Band>
            <View style={styles.body}>
              <Text style={styles.groupTitle}>Your work</Text>
              <IconCardGrid>
                <IconCard icon="parcel" label="Orders" title={busy === 0 ? 'Nothing open' : `${busy} open`} note="Route, assign, approve, pay" onPress={() => router.push('/orders')} />
                {decisions.map(s => (
                  <IconCard key={s.href} icon={s.icon} label={CARD[s.href]?.label ?? s.title} badge={waiting[s.href]}
                    title={waiting[s.href] ? `${waiting[s.href]} waiting` : s.href in waiting ? 'All clear' : CARD[s.href]?.title ?? s.title}
                    note={CARD[s.href]?.note ?? s.detail} onPress={() => router.push(s.href)} />
                ))}
              </IconCardGrid>
            </View>
          </>
        ) : pageId === 'operations'
          ? sectionsPage('Operations', 'Orders, partners, executives and places', 'scooter', OPERATIONS)
          : sectionsPage('Setup', 'Prices, catalog, store, the Customer app and mail', 'gears', SETUP)}
      </ScrollView>
      <DarkTop color={night ? NIGHT[scheme].top : scheme === 'dark' ? BAND_DARK : BAND} />
      <ProfileSheet visible={profile} onClose={() => setProfile(false)} name={name} role={ROLE_NAMES[role] ?? role} detail={email}
        unread={unread} onInbox={() => router.push('/inbox')} onSignOut={() => void signOut()} />
      <TabBar<Page> value={pageId} onChange={id => { setPageId(id); setQuery(''); }} accent={colors.green} accentSoft={colors.greenTint}
        items={[
          { id: 'overview', label: 'Overview', badge: waitingTotal, icon: c => <GridIcon color={c} /> },
          { id: 'operations', label: 'Operations', icon: c => <PeopleIcon color={c} /> },
          { id: 'setup', label: 'Setup', icon: c => <SlidersIcon color={c} /> },
        ]} />
    </View>
  );
}

/** The navy band on top of each page: the title, a note, the inbox, and anything under them (the order counts). */
function Band({ title, note, icon, unread, onInbox, name, onProfile, logo, children }: {
  title: string; note: string; icon: Icon3DName; unread: number; onInbox: () => void; name: string; onProfile: () => void; logo?: boolean; children?: ReactNode;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { scheme } = useTheme();
  const night = useIsNewYear();
  return (
    <View style={[styles.band, { paddingTop: insets.top + spacing.md }, scheme === 'dark' && styles.bandDark, night && styles.bandNight]}>
      {night ? <NewYearNight dark={scheme === 'dark'} radius={28} /> : null}
      <View style={styles.bandTop}>
        <View style={styles.controlPill}><View style={styles.liveDot} /><Text style={styles.controlText}>Admin</Text></View>
        {logo ? <Text style={styles.brandText}>FONZKART</Text> : null}
        <View style={styles.flex} />
        <Pressable onPress={onInbox} accessibilityRole="button" accessibilityLabel={unread ? `Inbox, ${unread} new` : 'Inbox'} hitSlop={8}
          style={({ pressed }) => [styles.inbox, pressed && { opacity: 0.7 }]}>
          <Text style={styles.inboxText}>Inbox</Text>
          {unread ? <Text style={styles.inboxBadge}>{unread > 99 ? '99+' : unread}</Text> : null}
        </Pressable>
        <Pressable onPress={onProfile} accessibilityRole="button" accessibilityLabel="Profile" hitSlop={8}
          style={({ pressed }) => [styles.profile, pressed && { opacity: 0.7 }]}>
          <Text style={styles.profileText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text>
        </Pressable>
      </View>
      <View style={styles.bandHead}>
        <View style={styles.flex}>
          <Text style={styles.hello}>{title}</Text>
          <Text style={styles.role}>{note}</Text>
        </View>
        <Icon3D name={icon} size={104} style={styles.bandIcon} />
      </View>
      {children}
    </View>
  );
}

// The bar's icons, drawn with plain views (the Admin app has no icon font).
function GridIcon({ color }: { color: string }) {
  const cell = { width: 8, height: 8, borderRadius: 2, borderWidth: 1.8, borderColor: color };
  return (
    <View style={{ width: 22, height: 22, flexDirection: 'row', flexWrap: 'wrap', gap: 3, padding: 1.5 }}>
      <View style={cell} /><View style={cell} /><View style={cell} /><View style={[cell, { backgroundColor: color }]} />
    </View>
  );
}
function PeopleIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center' }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, borderWidth: 1.8, borderColor: color, marginTop: 1 }} />
      <View style={{ width: 17, height: 8, borderTopLeftRadius: 9, borderTopRightRadius: 9, borderWidth: 1.8, borderBottomWidth: 0, borderColor: color, marginTop: 2 }} />
    </View>
  );
}
function SlidersIcon({ color }: { color: string }) {
  const colors = useColors();
  const line = { height: 1.8, backgroundColor: color, borderRadius: 1 };
  const knob = { position: 'absolute' as const, top: -3, width: 7.5, height: 7.5, borderRadius: 4, borderWidth: 1.8, borderColor: color, backgroundColor: colors.surface };
  return (
    <View style={{ width: 22, height: 22, justifyContent: 'space-evenly', paddingHorizontal: 1 }}>
      <View style={line}><View style={[knob, { left: 3 }]} /></View>
      <View style={line}><View style={[knob, { left: 11 }]} /></View>
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  safe: { flex: 1, backgroundColor: colors.background },
  signIn: { padding: spacing.lg, gap: spacing.md, maxWidth: 480, width: '100%', alignSelf: 'center', paddingTop: spacing.xxl },
  brand: { alignItems: 'center', gap: spacing.xs, marginBottom: spacing.md },
  app: { fontSize: font.heading, fontWeight: '800', color: colors.navy, letterSpacing: 1, textTransform: 'uppercase' },
  center: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  page: { paddingBottom: TAB_BAR_SPACE + spacing.lg },
  band: { backgroundColor: BAND, paddingHorizontal: spacing.lg + 4, paddingBottom: spacing.xl, gap: 4, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  bandDark: { backgroundColor: BAND_DARK, borderWidth: 1, borderTopWidth: 0, borderColor: 'rgba(106,211,148,0.14)' },
  bandNight: { paddingBottom: CITY_ROOM, borderWidth: 0 },
  bandTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm, maxWidth: 900, width: '100%', alignSelf: 'center' },
  bandHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: 900, width: '100%', alignSelf: 'center' },
  bandIcon: { marginVertical: -10, marginRight: -6 },
  controlPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ON_BAND, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: ON_BAND_LINE },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ade80' },
  controlText: { color: '#e2e8f0', fontSize: font.tiny, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  brandText: { color: 'rgba(255,255,255,0.5)', fontSize: font.tiny, fontWeight: '800', letterSpacing: 2.4 },
  inbox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ON_BAND, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: ON_BAND_LINE },
  profile: { width: 34, height: 34, borderRadius: 17, backgroundColor: ON_BAND, borderWidth: 1, borderColor: 'rgba(74,222,128,0.55)', alignItems: 'center', justifyContent: 'center' },
  profileText: { color: '#4ade80', fontSize: font.body, fontWeight: '800' },
  inboxText: { color: colors.white, fontSize: font.small, fontWeight: '700' },
  inboxBadge: { color: colors.white, backgroundColor: '#dc2626', fontSize: font.tiny, fontWeight: '800', borderRadius: 9, minWidth: 18, textAlign: 'center', paddingHorizontal: 5, overflow: 'hidden' },
  hello: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.white, letterSpacing: -0.3 },
  role: { fontSize: font.small + 1, color: BAND_SOFT },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md, maxWidth: 900, width: '100%', alignSelf: 'center' },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, backgroundColor: ON_BAND, borderRadius: radius.md + 2, borderWidth: 1, borderColor: ON_BAND_LINE, padding: spacing.md, gap: 2 },
  tilePressed: { backgroundColor: 'rgba(255,255,255,0.16)' },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileDot: { width: 8, height: 8, borderRadius: 4 },
  tileValue: { fontSize: 26, fontWeight: '800', color: colors.white },
  tileLabel: { fontSize: font.tiny, fontWeight: '700', color: BAND_SOFT, textTransform: 'uppercase' },
  body: { paddingHorizontal: spacing.lg + 4, paddingTop: spacing.xl, gap: spacing.lg, maxWidth: 900, width: '100%', alignSelf: 'center' },
  group: { gap: spacing.sm + 2 },
  groupTitle: { fontSize: 12.5, fontWeight: '800', color: colors.greenDark, textTransform: 'uppercase', letterSpacing: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  flex: { flex: 1 },
  chevron: { fontSize: 26, color: colors.muted, marginLeft: spacing.sm },
  badge: { minWidth: 24, textAlign: 'center', fontSize: font.small, fontWeight: '800', color: colors.white, backgroundColor: colors.danger, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  section: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2 },
  sectionLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.greenSoft },
  sectionTitle: { fontSize: font.body + 1, fontWeight: '700', color: colors.text },
  sectionDetail: { fontSize: font.small, lineHeight: 18, color: colors.muted, marginTop: 1 },
}));
