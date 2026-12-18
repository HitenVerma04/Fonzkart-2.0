// Sign-in, then the dashboard, a navy "control room" on three pages (a bottom bar):
//   Overview    the live order counts and what is waiting for a decision (requests, payouts)
//   Operations  orders, leads, wallets, partners, executives, cities and people
//   Setup       prices and catalog, store, buy and repair, the Customer app, mail, and signing out
// Each page lists only the sections the signed-in role may open (as the website's sidebar).
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi, useCategoryRequests, usePincodeRequests, useSession, useStaffInbox, useStaffOrders, useUnassignedCount, useWalletPayouts } from '@fonzkart/api';
import { ORDER_STATUS, emailOrPhoneProblem, isFailed, normalizeStatus } from '@fonzkart/core';
import { Button, Loading, Logo, Notice, SearchField, TAB_BAR_SPACE, TabBar, TextField, colors, font, radius, spacing } from '@fonzkart/ui';
import { ADMIN_APP_ROLES, GROUPS, sectionsFor, type Group } from '../src/menu';

type Page = 'overview' | 'operations' | 'setup';
const NAVY = '#0f172a';
const NAVY_2 = '#1e293b';
const OPERATIONS: Group[] = ['Orders', 'People & places'];
const SETUP: Group[] = ['Sell: prices & catalog', 'Store, Buy & Repair', 'Customer app', 'Mail'];
/** The sections that wait on a decision, shown on Overview with their counts. */
const DECISIONS = ['/partner-applications', '/pincode-requests', '/category-requests', '/wallets', '/leads'];

const ROLE_NAMES: Record<string, string> = {
  SUPER_ADMIN: 'Super admin', ADMIN: 'Admin', ZONAL_HEAD: 'Zonal head', RELATIONSHIP_MANAGER: 'Relationship manager',
};

export default function Home() {
  const { session } = useSession();
  if (session.status === 'loading') return <Loading />;
  if (session.status === 'signedOut') return <SignIn />;
  if (!ADMIN_APP_ROLES.includes(session.user.role)) return <WrongApp role={session.user.role} />;
  return <Dashboard name={session.user.name} role={session.user.role} />;
}

function SignIn() {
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

function Dashboard({ name, role }: { name: string; role: string }) {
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
  const tiles = [
    { label: 'Waiting for executive', filter: 'new', value: unassigned.data ?? count((s, r) => s === normalizeStatus(ORDER_STATUS.PENDING) && !r) },
    { label: 'Approvals', filter: 'review', value: count(s => s === ORDER_STATUS.PRICE_REVIEW) },
    { label: 'Out for pickup', filter: 'active', value: count(s => s === ORDER_STATUS.ASSIGNED) },
    { label: 'Picked up', filter: 'picked', value: count(s => s === ORDER_STATUS.PICKED_UP) },
    { label: 'At hub', filter: 'hub', value: count(s => s === ORDER_STATUS.COMPLETED) },
    { label: 'Failed', filter: 'failed', value: count(s => isFailed(s)) },
  ];
  const [query, setQuery] = useState('');
  const [pageId, setPageId] = useState<Page>('overview');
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
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const busy = tiles.filter(t => t.filter !== 'hub' && t.filter !== 'failed').reduce((a, t) => a + t.value, 0);

  const sectionRows = (sections: typeof mine) => sections.map((s, i) => (
    <Pressable key={s.href} onPress={() => router.push(s.href)} accessibilityRole="button" accessibilityLabel={`${s.title}. ${s.detail}`}
      style={({ pressed }) => [styles.section, i > 0 && styles.sectionLine, pressed && styles.pressed]}>
      <View style={styles.flex}>
        <Text style={styles.sectionTitle}>{s.title}</Text>
        <Text style={styles.sectionDetail}>{s.detail}</Text>
      </View>
      {waiting[s.href] ? <Text style={styles.badge}>{waiting[s.href]}</Text> : null}
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  ));

  const sectionsPage = (title: string, note: string, which: Group[], extra?: ReactNode) => {
    const groups = groupsOf(which);
    return (
      <>
        <Band title={title} note={note} unread={unread} onInbox={() => router.push('/inbox')} />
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
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={page.isRefetching} tintColor={colors.white}
          onRefresh={() => { void page.refetch(); void unassigned.refetch(); }} />}>
        {pageId === 'overview' ? (
          <>
            <Band title={`${greeting}, ${name.split(' ')[0]}`} note={ROLE_NAMES[role] ?? role} unread={unread}
              onInbox={() => router.push('/inbox')} logo>
              <View style={styles.tiles}>
                {tiles.map(t => (
                  <Pressable key={t.label} style={({ pressed }) => [styles.tile, t.value > 0 && t.filter !== 'hub' && styles.tileBusy, pressed && styles.tilePressed]}
                    onPress={() => router.push({ pathname: '/orders', params: { filter: t.filter } })} accessibilityRole="button"
                    accessibilityLabel={`${t.label}: ${t.value}. Opens these orders.`}>
                    <Text style={styles.tileValue}>{page.isPending ? '…' : t.value}</Text>
                    <Text style={styles.tileLabel}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
            </Band>
            <View style={styles.body}>
              <Pressable onPress={() => router.push('/orders')} accessibilityRole="button"
                style={({ pressed }) => [styles.allOrders, pressed && styles.pressed]}>
                <View style={styles.flex}>
                  <Text style={styles.sectionTitle}>All orders</Text>
                  <Text style={styles.sectionDetail}>{busy === 0 ? 'Nothing open right now' : `${busy} open: route, assign, approve, pay`}</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
              {decisions.length ? (
                <View style={styles.group}>
                  <Text style={styles.groupTitle}>Waiting for a decision</Text>
                  <View style={styles.card}>{sectionRows(decisions)}</View>
                </View>
              ) : null}
            </View>
          </>
        ) : pageId === 'operations'
          ? sectionsPage('Operations', 'Orders, partners, executives and places', OPERATIONS)
          : sectionsPage('Setup', 'Prices, catalog, store, the Customer app and mail', SETUP, (
            <Pressable onPress={() => void signOut()} accessibilityRole="button"
              style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
              <Text style={styles.signOutText}>Sign out</Text>
              <Text style={styles.sectionDetail}>{name} · {ROLE_NAMES[role] ?? role}</Text>
            </Pressable>
          ))}
      </ScrollView>
      <TabBar<Page> tone="dark" value={pageId} onChange={id => { setPageId(id); setQuery(''); }} accent="#4ade80" accentSoft="rgba(74,222,128,0.14)"
        items={[
          { id: 'overview', label: 'Overview', badge: waitingTotal, icon: c => <GridIcon color={c} /> },
          { id: 'operations', label: 'Operations', icon: c => <PeopleIcon color={c} /> },
          { id: 'setup', label: 'Setup', icon: c => <SlidersIcon color={c} /> },
        ]} />
    </View>
  );
}

/** The navy band on top of each page: the title, a note, the inbox, and anything under them (the order counts). */
function Band({ title, note, unread, onInbox, logo, children }: {
  title: string; note: string; unread: number; onInbox: () => void; logo?: boolean; children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.band, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.bandTop}>
        <View style={styles.controlPill}><View style={styles.liveDot} /><Text style={styles.controlText}>Admin</Text></View>
        {logo ? <Text style={styles.brandText}>FONZKART</Text> : null}
        <View style={styles.flex} />
        <Pressable onPress={onInbox} accessibilityRole="button" accessibilityLabel={unread ? `Inbox, ${unread} new` : 'Inbox'} hitSlop={8}
          style={({ pressed }) => [styles.inbox, pressed && { opacity: 0.7 }]}>
          <Text style={styles.inboxText}>Inbox</Text>
          {unread ? <Text style={styles.inboxBadge}>{unread > 99 ? '99+' : unread}</Text> : null}
        </Pressable>
      </View>
      <Text style={styles.hello}>{title}</Text>
      <Text style={styles.role}>{note}</Text>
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
  const line = { height: 1.8, backgroundColor: color, borderRadius: 1 };
  const knob = { position: 'absolute' as const, top: -3, width: 7.5, height: 7.5, borderRadius: 4, borderWidth: 1.8, borderColor: color, backgroundColor: NAVY };
  return (
    <View style={{ width: 22, height: 22, justifyContent: 'space-evenly', paddingHorizontal: 1 }}>
      <View style={line}><View style={[knob, { left: 3 }]} /></View>
      <View style={line}><View style={[knob, { left: 11 }]} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  signIn: { padding: spacing.lg, gap: spacing.md, maxWidth: 480, width: '100%', alignSelf: 'center', paddingTop: spacing.xxl },
  brand: { alignItems: 'center', gap: spacing.xs, marginBottom: spacing.md },
  app: { fontSize: font.heading, fontWeight: '800', color: colors.navy, letterSpacing: 1, textTransform: 'uppercase' },
  center: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  page: { paddingBottom: TAB_BAR_SPACE + spacing.lg },
  band: { backgroundColor: NAVY, paddingHorizontal: spacing.lg + 4, paddingBottom: spacing.xl, gap: 4, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  bandTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm, maxWidth: 900, width: '100%', alignSelf: 'center' },
  controlPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: NAVY_2, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ade80' },
  controlText: { color: '#e2e8f0', fontSize: font.tiny, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  brandText: { color: 'rgba(255,255,255,0.45)', fontSize: font.tiny, fontWeight: '800', letterSpacing: 2.4 },
  inbox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: NAVY_2, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  inboxText: { color: colors.white, fontSize: font.small, fontWeight: '700' },
  inboxBadge: { color: colors.white, backgroundColor: '#dc2626', fontSize: font.tiny, fontWeight: '800', borderRadius: 9, minWidth: 18, textAlign: 'center', paddingHorizontal: 5, overflow: 'hidden' },
  hello: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.white, letterSpacing: -0.3, maxWidth: 900, width: '100%', alignSelf: 'center' },
  role: { fontSize: font.small + 1, color: '#94a3b8', maxWidth: 900, width: '100%', alignSelf: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg, maxWidth: 900, width: '100%', alignSelf: 'center' },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, backgroundColor: NAVY_2, borderRadius: radius.md + 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', padding: spacing.md, gap: 2 },
  tileBusy: { borderColor: '#4ade80' },
  tilePressed: { backgroundColor: '#334155' },
  tileValue: { fontSize: 26, fontWeight: '800', color: colors.white },
  tileLabel: { fontSize: font.tiny, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' },
  body: { paddingHorizontal: spacing.lg + 4, paddingTop: spacing.xl, gap: spacing.lg, maxWidth: 900, width: '100%', alignSelf: 'center' },
  group: { gap: spacing.sm + 2 },
  groupTitle: { fontSize: 12.5, fontWeight: '800', color: colors.navy, textTransform: 'uppercase', letterSpacing: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  allOrders: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 4, borderLeftColor: colors.green, paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2 },
  flex: { flex: 1 },
  chevron: { fontSize: 26, color: colors.muted, marginLeft: spacing.sm },
  badge: { minWidth: 24, textAlign: 'center', fontSize: font.small, fontWeight: '800', color: colors.white, backgroundColor: colors.danger, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  section: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2 },
  sectionLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.greenSoft },
  sectionTitle: { fontSize: font.body + 1, fontWeight: '700', color: colors.text },
  sectionDetail: { fontSize: font.small, lineHeight: 18, color: colors.muted, marginTop: 1 },
  signOut: { marginTop: spacing.md, alignItems: 'center', gap: 2, paddingVertical: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: '#fecaca', backgroundColor: '#fef2f2' },
  signOutText: { fontSize: font.body, fontWeight: '800', color: colors.danger },
});
