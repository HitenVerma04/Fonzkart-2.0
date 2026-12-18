// Partner mode: the partner's orders (the website's Orders page for a PARTNER: orders routed to them plus unrouted
// orders in their pincodes), grouped by what needs doing. Refreshed every 20 s and when the app comes back.
// A greeting with shortcuts to areas, categories and executives, the wallet, two big tiles for what needs the partner
// now (orders without an executive, prices to approve), one row for the rest of the queues, then the orders as cards.
// Behind it a still doodle background; nothing moves.
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { categoryNames, useMyCategories, useMyWallet, useStaffInbox, useStaffOrders } from '@fonzkart/api';
import { formatInr, orderRef } from '@fonzkart/core';
import { ErrorState, Loading, colors, font, radius, spacing } from '@fonzkart/ui';
import { dayOf, slotOf } from '../../src/orderInfo';
import { QUEUE_LABELS as LABELS, queueOf, type Queue } from '../../src/queues';
import { usePartnerSession } from '../../src/session';
import {
  AccountSheet, EmptyList, FocusTiles, HomeHeader, JobCard, LinkChips, PAGE_MAX, ScreenDoodles, SectionTitle, StageBar, today,
} from '../../src/ui/Home';
import { Icon } from '../../src/ui/icons';
import { INK } from '../../src/launch/scene';

/** What needs the partner now: the two big tiles. The rest of the queues share one row. */
const FOCUS = [
  { id: 'assign' as const, icon: 'team' as const, hint: 'Give them to an executive' },
  { id: 'approve' as const, icon: 'tag' as const, hint: 'Prices and pickups to check' },
];
const STAGES: Queue[] = ['active', 'hub', 'unpaid', 'done', 'cancelled'];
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

export default function PartnerOrders() {
  const router = useRouter();
  const { session, signOut } = usePartnerSession();
  const signedIn = session.status === 'partner';
  const page = useStaffOrders(signedIn);
  const inbox = useStaffInbox(signedIn);
  const wallet = useMyWallet(signedIn);
  const categories = useMyCategories(signedIn);
  const [queue, setQueue] = useState<Queue>('assign');
  const [account, setAccount] = useState(false);
  const unread = inbox.data?.filter(n => !n.isRead).length ?? 0;

  if (!signedIn) return <Redirect href="/" />;
  if (page.isPending) return <Loading label="Loading orders…" />;
  if (page.isError) return <ErrorState onRetry={() => page.refetch()} />;

  const counts = Object.fromEntries(Object.keys(LABELS).map(k => [k, 0])) as Record<Queue, number>;
  page.data.orders.forEach(o => counts[queueOf(o)]++);
  const list = page.data.orders.filter(o => queueOf(o) === queue);
  const riderName = (id: string | null) => page.data.riders.find(r => r.id === id)?.name;
  const needYou = counts.assign + counts.approve;
  const summary = `${today()} · ${needYou === 0 ? 'nothing needs you right now' : `${needYou} order${needYou === 1 ? '' : 's'} need${needYou === 1 ? 's' : ''} you`}`;
  const pincodes = page.data.pincodes.length;
  const categoriesNote = categories.data
    ? categories.data.chosen ? `${categories.data.categories.length} categor${categories.data.categories.length === 1 ? 'y' : 'ies'}` : 'All categories'
    : '';

  return (
    <View style={styles.screen}>
      <ScreenDoodles salt={101} />
      <FlatList automaticallyAdjustKeyboardInsets
        data={list}
        keyExtractor={o => o.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={page.isRefetching} onRefresh={() => void page.refetch()} colors={[colors.green]} tintColor={colors.green} />}
        ListHeaderComponent={
          <View style={styles.head}>
            <HomeHeader name={session.user.name} summary={summary} unread={unread}
              onInbox={() => router.push('/partner/inbox')} onAccount={() => setAccount(true)}>
              <LinkChips items={[
                { icon: 'pin', label: `${pincodes} area${pincodes === 1 ? '' : 's'}`, onPress: () => router.push('/partner/areas') },
                // Device categories: hidden when the server has no categories yet (older backend).
                ...(categories.data ? [{ icon: 'tag' as const, label: categoriesNote, onPress: () => router.push('/partner/categories') }] : []),
                { icon: 'team', label: `${page.data.riders.length} executive${page.data.riders.length === 1 ? '' : 's'}`, onPress: () => router.push('/partner/team') },
              ]} />
            </HomeHeader>
            {/* The wallet card stays out of the way when the server has no wallet yet (older backend). */}
            {wallet.data ? (
              <Pressable onPress={() => router.push('/partner/wallet')} accessibilityRole="button"
                accessibilityLabel={`Wallet: ${formatInr(wallet.data.available)} available. Add money.`}
                style={({ pressed }) => [styles.wallet, pressed && styles.walletPressed]}>
                <View style={styles.walletIcon}><Icon name="wallet" size={24} /></View>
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
            <SectionTitle title="Needs you" />
            <FocusTiles<Queue> value={queue} onChange={setQueue}
              items={FOCUS.map(f => ({ ...f, label: LABELS[f.id], count: counts[f.id] }))} />
            <SectionTitle title="Your orders" note="Tap to see the list" />
            <StageBar<Queue> value={queue} onChange={setQueue}
              items={STAGES.map(id => ({ id, label: STAGE_LABELS[id], count: counts[id] }))} />
            {list.length ? <SectionTitle title={STAGE_LABELS[queue]} note="Pull down to refresh" /> : null}
          </View>
        }
        ListEmptyComponent={<EmptyList title={EMPTY[queue][0]} message={EMPTY[queue][1]} />}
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
      <AccountSheet visible={account} onClose={() => setAccount(false)} name={session.user.name} role="Partner" detail={session.user.email}
        links={[
          { icon: 'inbox', label: 'Notifications', note: unread ? `${unread} new` : undefined, onPress: () => router.push('/partner/inbox') },
          ...(wallet.data ? [{ icon: 'wallet' as const, label: 'Wallet', note: `${formatInr(wallet.data.available)} available`, onPress: () => router.push('/partner/wallet') }] : []),
          { icon: 'team', label: 'My executives', note: `${page.data.riders.length} in your team`, onPress: () => router.push('/partner/team') },
          { icon: 'pin', label: 'Service areas', note: page.data.pincodes.join(', ') || 'None yet', onPress: () => router.push('/partner/areas') },
          ...(categories.data ? [{
            icon: 'tag' as const, label: 'Device categories',
            note: categories.data.chosen ? categoryNames(categories.data.categories) : 'Not chosen yet: you get every category',
            onPress: () => router.push('/partner/categories'),
          }] : []),
        ]}
        onSignOut={() => void signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.md },
  wallet: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs, padding: spacing.md + 2,
    backgroundColor: colors.greenSoft, borderRadius: radius.lg + 2, borderWidth: 1, borderColor: colors.greenBorder,
  },
  walletPressed: { backgroundColor: colors.greenTint },
  walletIcon: {
    width: 46, height: 46, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.greenBorder,
  },
  walletLabel: { fontSize: font.tiny + 1, fontWeight: '800', color: colors.greenDark, letterSpacing: 0.4, textTransform: 'uppercase' },
  walletAmount: { fontSize: 22, fontWeight: '800', color: colors.navy },
  walletNote: { fontSize: font.small - 1, color: INK.ink },
  addMoney: { backgroundColor: colors.green, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  addMoneyText: { color: colors.white, fontWeight: '800', fontSize: font.small },
});
