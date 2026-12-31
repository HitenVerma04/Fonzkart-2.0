// Partner mode: the partner's orders (the website's Orders page for a PARTNER: orders routed to them plus unrouted
// orders in their pincodes), grouped by what needs doing. Refreshed every 20 s and when the app comes back.
// Three pages on a bottom bar, in the partner's green:
//   Today     the greeting and what needs the partner now (orders without an executive, prices to approve)
//   Orders    every other order by stage (on the way, at hub, unpaid, done, cancelled)
//   Business  the wallet, executives, service areas, device categories, notifications and signing out
// Behind it a still doodle background; the 3D icons move.
import { type ReactElement, useEffect, useState } from 'react';
import { BackHandler, Linking, Platform, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { categoryNames, useMyCategories, useMyWallet, useStaffInbox, useStaffOrders } from '@fonzkart/api';
import { config, formatInr, orderRef } from '@fonzkart/core';
import { ErrorState, Icon3D, IconCard, IconCardGrid, Loading, TAB_BAR_SPACE, TabBar, font, radius, spacing, makeStyles, useColors, type Icon3DName } from '@fonzkart/ui';
import { dayOf, slotOf } from '../../src/orderInfo';
import { QUEUE_LABELS as LABELS, queueOf, type Queue } from '../../src/queues';
import { usePartnerSession } from '../../src/session';
import { ALERT_SOUNDS, useAlertSound } from '../../src/alertSound';
import { SoundPicker } from '../../src/ui/SoundPicker';
import {
  AccountSheet, EmptyList, FocusTiles, HomeHeader, JobCard, NightTop, PAGE_MAX, PARTNER_LOOK, PageHeader, ScreenDoodles, SectionTitle,
  StageBar, today,
} from '../../src/ui/Home';
import { Icon } from '../../src/ui/icons';
import { INK } from '../../src/launch/scene';

/** What needs the partner now: the two big tiles. The rest of the queues share one row. */
const FOCUS = [
  { id: 'assign' as const, icon: 'scooter' as const, hint: 'Give them to an executive' },
  { id: 'approve' as const, icon: 'prices' as const, hint: 'Prices and pickups to check' },
];
const STAGES: Queue[] = ['active', 'hub', 'unpaid', 'done', 'cancelled'];
type Page = 'today' | 'orders' | 'business';
const STAGE_LABELS: Record<Queue, string> = { ...LABELS, active: 'On the way', hub: 'At hub' };

const EMPTY: Record<Queue, [string, string]> = {
  assign: ['Everyone has a pickup', 'New orders in your areas wait here until you give them to an executive.'],
  approve: ['Nothing to approve', 'When an executive changes a price or asks to pick up anyway, it waits here for you.'],
  active: ['Nothing on the road', 'Pickups your executives are working on show up here.'],
  hub: ['Nothing waiting at the hub', 'Devices delivered to the hub wait here until the hub receives them.'],
  unpaid: ['Everyone is paid', 'Received devices whose customer is not marked paid show up here.'],
  done: ['No finished orders yet', 'Orders received at the hub and paid show up here.'],
  cancelled: ['Nothing cancelled', 'Orders that did not go ahead show up here.'],
};

const ART: Record<Queue, Icon3DName> = {
  assign: 'scooter', approve: 'prices', active: 'scooter', hub: 'hub', unpaid: 'wallet', done: 'shield', cancelled: 'parcel',
};

export default function PartnerOrders() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { session, signOut } = usePartnerSession();
  const signedIn = session.status === 'partner';
  const page = useStaffOrders(signedIn);
  const inbox = useStaffInbox(signedIn);
  const wallet = useMyWallet(signedIn);
  const categories = useMyCategories(signedIn);
  const [focus, setFocus] = useState<Queue>('assign');
  const [stage, setStage] = useState<Queue>('active');
  const [pageId, setPageId] = useState<Page>('today');
  const [profile, setProfile] = useState(false);
  const [picker, setPicker] = useState(false);
  const { sound: alertSound } = useAlertSound();
  const unread = inbox.data?.filter(n => !n.isRead).length ?? 0;
  // Android back on the second or third page goes to Today first.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pageId === 'today') return false;
      setPageId('today');
      return true;
    });
    return () => sub.remove();
  }, [pageId]);

  if (!signedIn) return <Redirect href="/" />;
  if (page.isPending) return <Loading label="Loading orders…" />;
  if (page.isError) return <ErrorState onRetry={() => page.refetch()} />;

  const counts = Object.fromEntries(Object.keys(LABELS).map(k => [k, 0])) as Record<Queue, number>;
  page.data.orders.forEach(o => counts[queueOf(o)]++);
  const queue = pageId === 'today' ? focus : stage;
  const list = page.data.orders.filter(o => queueOf(o) === queue);
  const riderName = (id: string | null) => page.data.riders.find(r => r.id === id)?.name;
  const needYou = counts.assign + counts.approve;
  const summary = `${today()} · ${needYou === 0 ? 'nothing needs you right now' : `${needYou} order${needYou === 1 ? '' : 's'} need${needYou === 1 ? 's' : ''} you`}`;
  const pincodes = page.data.pincodes.length;
  const categoriesNote = categories.data
    ? categories.data.chosen ? categoryNames(categories.data.categories) : 'Not chosen yet: you get every category'
    : '';
  const openInbox = () => router.push('/partner/inbox');
  const onTheWay = counts.active + counts.hub + counts.unpaid;
  const refresh = <RefreshControl refreshing={page.isRefetching} onRefresh={() => void page.refetch()} colors={[colors.green]} tintColor={colors.green} />;

  const orderList = (header: ReactElement) => (
    <FlatList automaticallyAdjustKeyboardInsets
      data={list}
      keyExtractor={o => o.id}
      contentContainerStyle={styles.list}
      refreshControl={refresh}
      ListHeaderComponent={header}
      ListEmptyComponent={<EmptyList title={EMPTY[queue][0]} message={EMPTY[queue][1]} art={ART[queue]} />}
      renderItem={({ item }) => (
        <JobCard
          device={item.device}
          orderRef={orderRef(item)}
          customer={item.user?.name}
          price={item.price}
          status={item.status}
          flag={!item.partnerId ? 'Open order: tap to accept' : null}
          lines={[
            { icon: 'clock', text: [dayOf(item), slotOf(item)].filter(Boolean).join(' · ') },
            { icon: 'pin', text: item.pincode },
            { icon: 'user', text: riderName(item.riderId) ? `Executive: ${riderName(item.riderId)}` : null },
          ]}
          onPress={() => router.push({ pathname: '/partner/order/[id]', params: { id: item.id } })}
        />
      )}
    />
  );

  return (
    <View style={styles.screen}>
      <ScreenDoodles salt={pageId === 'today' ? 101 : pageId === 'orders' ? 103 : 107} />
      {pageId === 'today' ? orderList(
        <View style={styles.head}>
          <HomeHeader look={PARTNER_LOOK} name={session.user.name} summary={summary} art="shop" unread={unread}
            onInbox={openInbox} onAccount={() => setProfile(true)} />
          <SectionTitle title="Needs you" note={needYou ? `${needYou} waiting` : 'All clear'} />
          <FocusTiles<Queue> value={focus} onChange={setFocus}
            items={FOCUS.map(f => ({ ...f, label: LABELS[f.id], count: counts[f.id] }))} />
          {list.length ? <SectionTitle title={LABELS[focus]} note={`${list.length} order${list.length === 1 ? '' : 's'}`} /> : null}
        </View>,
      ) : pageId === 'orders' ? orderList(
        <View style={styles.head}>
          <PageHeader look={PARTNER_LOOK} title="Orders" art={ART[stage]} unread={unread} onInbox={openInbox} onAccount={() => setProfile(true)}
            note={onTheWay === 0 ? 'Nothing on the way right now' : `${onTheWay} on the way, at the hub or waiting for payment`} />
          <StageBar<Queue> value={stage} onChange={setStage}
            items={STAGES.map(id => ({ id, label: STAGE_LABELS[id], count: counts[id] }))} />
          {list.length ? <SectionTitle title={STAGE_LABELS[stage]} note={`${list.length} order${list.length === 1 ? '' : 's'}`} /> : null}
        </View>,
      ) : (
        <ScrollView contentContainerStyle={styles.list} refreshControl={refresh}>
          <View style={styles.head}>
            <PageHeader look={PARTNER_LOOK} title="Business" art="control" unread={unread} onInbox={openInbox} onAccount={() => setProfile(true)}
              note="Your wallet, team, areas and categories" />
            {/* The wallet card stays out of the way when the server has no wallet yet (older backend). */}
            {wallet.data ? (
              <Pressable onPress={() => router.push('/partner/wallet')} accessibilityRole="button"
                accessibilityLabel={`Wallet: ${formatInr(wallet.data.available)} available. Add money.`}
                style={({ pressed }) => [styles.wallet, pressed && styles.walletPressed]}>
                <Icon3D name="wallet" size={72} style={styles.walletIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.walletLabel}>Wallet</Text>
                  <Text style={styles.walletAmount}>{formatInr(wallet.data.available)}</Text>
                  <Text style={styles.walletNote} numberOfLines={1}>
                    {wallet.data.held > 0 ? `${formatInr(wallet.data.held)} held for pickups` : wallet.data.instantPay ? 'Instant pay on' : 'Instant pay off'}
                  </Text>
                </View>
                <View style={styles.addMoney}><Text style={styles.addMoneyText}>Add money</Text></View>
              </Pressable>
            ) : null}
            <SectionTitle title="Your team and areas" />
            <IconCardGrid>
              <IconCard icon="scooter" label="Team" title={`${page.data.riders.length} executive${page.data.riders.length === 1 ? '' : 's'}`} note="Add and manage your team" onPress={() => router.push('/partner/team')} />
              <IconCard icon="pin" label="Service areas" title={pincodes ? `${pincodes} pincode${pincodes === 1 ? '' : 's'}` : 'None yet'} note={page.data.pincodes.join(', ') || 'Ask for the areas you can cover'} onPress={() => router.push('/partner/areas')} />
              {/* Device categories: hidden when the server has no categories yet (older backend). */}
              {categories.data ? <IconCard icon="phone" label="Devices" title={categories.data.chosen ? `${categories.data.categories.length} categor${categories.data.categories.length === 1 ? 'y' : 'ies'}` : 'Every category'} note={categoriesNote} onPress={() => router.push('/partner/categories')} /> : null}
            </IconCardGrid>
          </View>
        </ScrollView>
      )}
      <NightTop />
      <AccountSheet visible={profile} onClose={() => setProfile(false)} name={session.user.name} role="Partner" detail={session.user.email}
        links={[
          { icon: 'inbox', label: 'Notifications', note: unread ? `${unread} new` : 'All read', onPress: openInbox },
          { icon: 'bell', label: 'Alert sound', note: ALERT_SOUNDS.find(s => s.id === alertSound)?.label, onPress: () => setPicker(true) },
          ...(wallet.data ? [{ icon: 'wallet' as const, label: 'Wallet', note: `${formatInr(wallet.data.available)} available`, onPress: () => router.push('/partner/wallet') }] : []),
          { icon: 'team', label: 'My executives', note: `${page.data.riders.length} in your team`, onPress: () => router.push('/partner/team') },
          { icon: 'pin', label: 'Service areas', note: page.data.pincodes.join(', ') || 'None yet', onPress: () => router.push('/partner/areas') },
          { icon: 'help', label: 'Help and support', note: 'Contact the Fonzkart team', onPress: () => void Linking.openURL(`${config.webUrl}/contact`) },
        ]}
        onSignOut={() => void signOut()} />
      <SoundPicker visible={picker} onClose={() => setPicker(false)} />
      <TabBar<Page> value={pageId} onChange={setPageId} accent={colors.green} accentSoft={colors.greenSoft}
        items={[
          { id: 'today', label: 'Today', badge: needYou, icon: c => <Icon name="clock" size={22} color={c} accent={c} /> },
          { id: 'orders', label: 'Orders', icon: c => <Icon name="box" size={22} color={c} accent={c} /> },
          { id: 'business', label: 'Business', icon: c => <Icon name="wallet" size={22} color={c} accent={c} /> },
        ]} />
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: spacing.lg + 4, paddingBottom: TAB_BAR_SPACE + spacing.lg, gap: spacing.md, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.md, paddingBottom: spacing.xs },
  wallet: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs, padding: spacing.md + 2,
    backgroundColor: colors.greenSoft, borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.greenBorder,
  },
  walletPressed: { backgroundColor: colors.greenTint },
  walletIcon: { margin: -8 },
  walletLabel: { fontSize: font.tiny + 1, fontWeight: '800', color: colors.greenDark, letterSpacing: 0.4, textTransform: 'uppercase' },
  walletAmount: { fontSize: 22, fontWeight: '800', color: colors.navy },
  walletNote: { fontSize: font.small - 1, color: colors.textSoft },
  addMoney: { backgroundColor: colors.green, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  addMoneyText: { color: colors.white, fontWeight: '800', fontSize: font.small },
}));
