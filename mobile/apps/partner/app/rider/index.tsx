// Rider mode: the executive's pickups (the website's executive order list), refreshed every 20 s and on return.
// Three pages on a bottom bar, in the field executive's road orange (partners have green):
//   Pickups  the greeting and the pickups to do, as big cards
//   To hub   devices picked up, to hand over at the hub
//   History  finished and cancelled pickups, notifications and signing out
// Over a still doodle background.
import { useEffect, useState } from 'react';
import { BackHandler, Linking, Platform, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useExecutiveInbox, useExecutiveOrders, type AppOrder } from '@fonzkart/api';
import { ORDER_STATUS, config, isFailed, normalizeStatus, orderRef } from '@fonzkart/core';
import { ErrorState, Loading, TAB_BAR_SPACE, TabBar, spacing, makeStyles, useColors, type Icon3DName } from '@fonzkart/ui';
import { dayOf, slotOf } from '../../src/orderInfo';
import { usePartnerSession } from '../../src/session';
import { ALERT_SOUNDS, useAlertSound } from '../../src/alertSound';
import { SoundPicker } from '../../src/ui/SoundPicker';
import {
  AccountSheet, EXECUTIVE_LOOK, useRoleLook, EmptyList, HomeHeader, JobCard, NightTop, PAGE_MAX, PageHeader, ScreenDoodles, SectionTitle, StageBar, today,
} from '../../src/ui/Home';
import { Icon, type IconName } from '../../src/ui/icons';

type Tab = 'todo' | 'hub' | 'done' | 'cancelled';
type Page = 'todo' | 'hub' | 'history';
const LOOK = EXECUTIVE_LOOK;

const TABS: { id: Tab; label: string; icon: IconName; empty: [string, string] }[] = [
  { id: 'todo', label: 'Pick up', icon: 'box', empty: ['All clear', 'No pickups assigned to you right now. New ones show up here, and your phone rings.'] },
  { id: 'hub', label: 'To hub', icon: 'hub', empty: ['Nothing to drop off', 'Devices you pick up wait here until you hand them over at the hub.'] },
  { id: 'done', label: 'Done', icon: 'check', empty: ['No finished pickups yet', 'Pickups handed over at the hub show up here.'] },
  { id: 'cancelled', label: 'Cancelled', icon: 'cross', empty: ['Nothing cancelled', 'Pickups that did not go ahead show up here.'] },
];

const ART: Record<Tab, Icon3DName> = { todo: 'scooter', hub: 'hub', done: 'shield', cancelled: 'parcel' };

const tabOf = (o: AppOrder): Tab => {
  const s = normalizeStatus(o.status);
  if (isFailed(s)) return 'cancelled';
  if (s === ORDER_STATUS.PICKED_UP) return 'hub';
  if (s === ORDER_STATUS.COMPLETED) return 'done';
  return 'todo';
};

export default function RiderPickups() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { session, signOut } = usePartnerSession();
  const signedIn = session.status === 'executive';
  const orders = useExecutiveOrders(signedIn);
  const inbox = useExecutiveInbox(signedIn);
  const [pageId, setPageId] = useState<Page>('todo');
  const [past, setPast] = useState<Tab>('done');
  const [profile, setProfile] = useState(false);
  const look = useRoleLook(LOOK);
  const [picker, setPicker] = useState(false);
  const { sound: alertSound } = useAlertSound();
  const unread = inbox.data?.filter(n => !n.isRead).length ?? 0;
  // Android back on the second or third page goes to Pickups first.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pageId === 'todo') return false;
      setPageId('todo');
      return true;
    });
    return () => sub.remove();
  }, [pageId]);

  if (!signedIn) return <Redirect href="/" />;
  if (orders.isPending) return <Loading label="Loading your pickups…" />;
  if (orders.isError) return <ErrorState onRetry={() => orders.refetch()} />;

  const counts = { todo: 0, hub: 0, done: 0, cancelled: 0 } as Record<Tab, number>;
  orders.data.forEach(o => counts[tabOf(o)]++);
  const tab: Tab = pageId === 'history' ? past : pageId;
  const list = orders.data.filter(o => tabOf(o) === tab);
  const current = TABS.find(t => t.id === tab)!;
  const summary = `${today()} · ${counts.todo === 0 ? 'no pickups waiting' : `${counts.todo} pickup${counts.todo === 1 ? '' : 's'} to do`}`;
  const openInbox = () => router.push('/rider/inbox');

  const header = pageId === 'todo' ? (
    <View style={styles.head}>
      <HomeHeader look={LOOK} name={session.executive.name} summary={summary} art="scooter" unread={unread}
        onInbox={openInbox} onAccount={() => setProfile(true)} />
      {list.length ? <SectionTitle title="To pick up" note={`${list.length} pickup${list.length === 1 ? '' : 's'}`} /> : null}
    </View>
  ) : pageId === 'hub' ? (
    <View style={styles.head}>
      <PageHeader look={LOOK} title="To hub" art="hub" unread={unread} onInbox={openInbox} onAccount={() => setProfile(true)}
        note={counts.hub === 0 ? 'Nothing to drop off' : `${counts.hub} device${counts.hub === 1 ? '' : 's'} to hand over at the hub`} />
    </View>
  ) : (
    <View style={styles.head}>
      <PageHeader look={LOOK} title="History" art={ART[past]} unread={unread} onInbox={openInbox} onAccount={() => setProfile(true)}
        note="Your finished and cancelled pickups" />
      <StageBar<Tab> value={past} onChange={setPast}
        items={(['done', 'cancelled'] as Tab[]).map(id => ({ id, label: TABS.find(t => t.id === id)!.label, count: counts[id] }))} />
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScreenDoodles salt={pageId === 'todo' ? 202 : pageId === 'hub' ? 205 : 209} />
      <FlatList automaticallyAdjustKeyboardInsets
        data={list}
        keyExtractor={o => o.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={orders.isRefetching} onRefresh={() => void orders.refetch()} colors={[LOOK.accent]} tintColor={LOOK.accent} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<EmptyList title={current.empty[0]} message={current.empty[1]} art={ART[tab]} />}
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
      <NightTop />
      <AccountSheet visible={profile} onClose={() => setProfile(false)} name={session.executive.name}
        role="Field executive" detail={session.executive.phone}
        links={[
          { icon: 'inbox', label: 'Notifications', note: unread ? `${unread} new` : 'All read', onPress: openInbox },
          { icon: 'bell', label: 'Alert sound', note: ALERT_SOUNDS.find(s => s.id === alertSound)?.label, onPress: () => setPicker(true) },
          { icon: 'help', label: 'Help and support', note: 'Contact the Fonzkart team', onPress: () => void Linking.openURL(`${config.webUrl}/contact`) },
        ]}
        onSignOut={() => void signOut()} />
      <SoundPicker visible={picker} onClose={() => setPicker(false)} />
      <TabBar<Page> value={pageId} onChange={setPageId} accent={LOOK.accent} accentSoft={look.soft}
        items={[
          { id: 'todo', label: 'Pickups', badge: counts.todo, icon: c => <Icon name="box" size={22} color={c} accent={c} /> },
          { id: 'hub', label: 'To hub', badge: counts.hub, icon: c => <Icon name="hub" size={22} color={c} accent={c} /> },
          { id: 'history', label: 'History', icon: c => <Icon name="check" size={22} color={c} accent={c} /> },
        ]} />
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { paddingHorizontal: spacing.lg + 4, paddingBottom: TAB_BAR_SPACE + spacing.lg, gap: spacing.md, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.md, paddingBottom: spacing.xs },
}));
