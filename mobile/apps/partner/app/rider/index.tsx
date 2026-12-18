// Rider mode: the executive's pickups (the website's executive order list), refreshed every 20 s and on return.
// A greeting on top, count tiles to pick a list, then the pickups as cards, over a still doodle background.
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useExecutiveInbox, useExecutiveOrders, type AppOrder } from '@fonzkart/api';
import { ORDER_STATUS, isFailed, normalizeStatus, orderRef } from '@fonzkart/core';
import { ErrorState, Loading, colors, spacing } from '@fonzkart/ui';
import { dayOf, slotOf } from '../../src/orderInfo';
import { usePartnerSession } from '../../src/session';
import { AccountSheet, CountTiles, EmptyList, HomeHeader, JobCard, PAGE_MAX, ScreenDoodles, SectionTitle, today } from '../../src/ui/Home';
import type { IconName } from '../../src/ui/icons';

type Tab = 'todo' | 'hub' | 'done' | 'cancelled';

const TABS: { id: Tab; label: string; icon: IconName; empty: [string, string] }[] = [
  { id: 'todo', label: 'Pick up', icon: 'box', empty: ['All clear', 'No pickups assigned to you right now. New ones show up here, and your phone rings.'] },
  { id: 'hub', label: 'To hub', icon: 'hub', empty: ['Nothing to drop off', 'Devices you pick up wait here until you hand them over at the hub.'] },
  { id: 'done', label: 'Done', icon: 'check', empty: ['No finished pickups yet', 'Pickups handed over at the hub show up here.'] },
  { id: 'cancelled', label: 'Cancelled', icon: 'cross', empty: ['Nothing cancelled', 'Pickups that did not go ahead show up here.'] },
];

const tabOf = (o: AppOrder): Tab => {
  const s = normalizeStatus(o.status);
  if (isFailed(s)) return 'cancelled';
  if (s === ORDER_STATUS.PICKED_UP) return 'hub';
  if (s === ORDER_STATUS.COMPLETED) return 'done';
  return 'todo';
};

export default function RiderPickups() {
  const router = useRouter();
  const { session, signOut } = usePartnerSession();
  const signedIn = session.status === 'executive';
  const orders = useExecutiveOrders(signedIn);
  const inbox = useExecutiveInbox(signedIn);
  const [tab, setTab] = useState<Tab>('todo');
  const [account, setAccount] = useState(false);
  const unread = inbox.data?.filter(n => !n.isRead).length ?? 0;

  if (!signedIn) return <Redirect href="/" />;
  if (orders.isPending) return <Loading label="Loading your pickups…" />;
  if (orders.isError) return <ErrorState onRetry={() => orders.refetch()} />;

  const counts = { todo: 0, hub: 0, done: 0, cancelled: 0 } as Record<Tab, number>;
  orders.data.forEach(o => counts[tabOf(o)]++);
  const list = orders.data.filter(o => tabOf(o) === tab);
  const current = TABS.find(t => t.id === tab)!;
  const summary = `${today()} · ${counts.todo === 0 ? 'no pickups waiting' : `${counts.todo} pickup${counts.todo === 1 ? '' : 's'} to do`}`;

  return (
    <View style={styles.screen}>
      <ScreenDoodles salt={202} />
      <FlatList automaticallyAdjustKeyboardInsets
        data={list}
        keyExtractor={o => o.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={orders.isRefetching} onRefresh={() => void orders.refetch()} colors={[colors.green]} tintColor={colors.green} />}
        ListHeaderComponent={
          <View style={styles.head}>
            <HomeHeader name={session.executive.name} summary={summary} unread={unread}
              onInbox={() => router.push('/rider/inbox')} onAccount={() => setAccount(true)} />
            <CountTiles<Tab> value={tab} onChange={setTab}
              items={TABS.map(t => ({ id: t.id, label: t.label, icon: t.icon, count: counts[t.id] }))} />
            {list.length ? <SectionTitle title={tab === 'todo' ? 'To pick up' : current.label} note="Pull down to refresh" /> : null}
          </View>
        }
        ListEmptyComponent={<EmptyList title={current.empty[0]} message={current.empty[1]} />}
        renderItem={({ item }) => (
          <JobCard
            device={item.device}
            orderRef={orderRef(item)}
            customer={item.user?.name}
            price={item.price}
            status={item.status}
            lines={[
              { icon: 'clock', text: [dayOf(item), slotOf(item)].filter(Boolean).join(' · ') },
              { icon: 'pin', text: [item.address, item.pincode].filter(Boolean).join(', ') },
            ]}
            onPress={() => router.push({ pathname: '/rider/[id]', params: { id: item.id } })}
          />
        )}
      />
      <AccountSheet visible={account} onClose={() => setAccount(false)} name={session.executive.name}
        role="Field executive" detail={session.executive.phone}
        links={[{ icon: 'inbox', label: 'Notifications', note: unread ? `${unread} new` : undefined, onPress: () => router.push('/rider/inbox') }]}
        onSignOut={() => void signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.md },
});
