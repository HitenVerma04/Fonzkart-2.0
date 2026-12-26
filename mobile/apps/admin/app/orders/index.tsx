// Every order the signed-in staff member may see (scope: lib/order-access.ts on the server), by status, with search.
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useStaffOrders, type AppOrder } from '@fonzkart/api';
import { ORDER_STATUS, isFailed, normalizeStatus, orderRef } from '@fonzkart/core';
import { EmptyState, ErrorState, IconBanner, Loading, OrderCard, SearchField, Segmented, font, spacing, makeStyles, useColors, type Icon3DName } from '@fonzkart/ui';

type Filter = 'all' | 'new' | 'review' | 'active' | 'picked' | 'hub' | 'failed';
const FILTERS: Filter[] = ['all', 'new', 'review', 'active', 'picked', 'hub', 'failed'];

/** The banner over the list: what this status means, with its 3D icon. */
const BANNERS: Record<Filter, { icon: Icon3DName; title: string; note: string }> = {
  all: { icon: 'parcel', title: 'All orders', note: 'Every order you can see' },
  new: { icon: 'phone', title: 'New orders', note: 'Route them to a partner and assign an executive' },
  review: { icon: 'prices', title: 'Price review', note: 'The executive found a difference: approve or reject' },
  active: { icon: 'scooter', title: 'Out for pickup', note: 'An executive is on the way' },
  picked: { icon: 'parcel', title: 'Picked up', note: 'On the way to the hub' },
  hub: { icon: 'hub', title: 'At the hub', note: 'Received and checked in' },
  failed: { icon: 'shield', title: 'Failed', note: 'Pickups that did not go ahead' },
};

const filterOf = (o: AppOrder): Exclude<Filter, 'all'> => {
  const s = normalizeStatus(o.status);
  if (isFailed(s)) return 'failed';
  if (s === ORDER_STATUS.PRICE_REVIEW) return 'review';
  if (s === ORDER_STATUS.PICKED_UP) return 'picked';
  if (s === ORDER_STATUS.COMPLETED) return 'hub';
  if (s === ORDER_STATUS.ASSIGNED) return 'active';
  return 'new';
};

export default function Orders() {
  const styles = useStyles();
  const router = useRouter();
  const page = useStaffOrders(true);
  // A dashboard tile opens the list on its status (/orders?filter=review).
  const params = useLocalSearchParams<{ filter?: string }>();
  const [filter, setFilter] = useState<Filter>(FILTERS.includes(params.filter as Filter) ? params.filter as Filter : 'new');
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (page.data?.orders ?? []).filter(o => (filter === 'all' || filterOf(o) === filter) && (!q
      || `${orderRef(o)} #${o.orderNumber} ${o.device} ${o.user?.name ?? ''} ${o.user?.phone ?? ''} ${o.pincode ?? ''} ${o.address}`.toLowerCase().includes(q)));
  }, [page.data, filter, query]);

  if (page.isPending) return <Loading label="Loading orders…" />;
  if (page.isError) return <ErrorState onRetry={() => page.refetch()} />;

  const counts: Record<Filter, number> = { all: page.data.orders.length, new: 0, review: 0, active: 0, picked: 0, hub: 0, failed: 0 };
  page.data.orders.forEach(o => counts[filterOf(o)]++);
  const partnerName = (id: string | null) => page.data.partners.find(p => p.id === id)?.name;
  const riderName = (id: string | null) => page.data.riders.find(r => r.id === id)?.name;

  return (
    <FlatList automaticallyAdjustKeyboardInsets
      data={visible}
      keyExtractor={o => o.id}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={page.isRefetching} onRefresh={() => void page.refetch()} />}
      ListHeaderComponent={
        <View style={styles.head}>
          <IconBanner icon={BANNERS[filter].icon} label={`${counts[filter]} order${counts[filter] === 1 ? '' : 's'}`} title={BANNERS[filter].title} note={BANNERS[filter].note} />
          {page.data.territory.length ? <Text style={styles.muted}>Territory: {page.data.territory.join(', ')}</Text> : null}
          <SearchField placeholder="Search order #, device, customer, pincode" value={query} onChangeText={setQuery} />
          <Segmented<Filter> value={filter} onChange={setFilter} options={[
            { id: 'new', label: 'New', count: counts.new },
            { id: 'review', label: 'Price review', count: counts.review },
            { id: 'active', label: 'Assigned', count: counts.active },
            { id: 'picked', label: 'Picked up', count: counts.picked },
            { id: 'hub', label: 'At hub', count: counts.hub },
            { id: 'failed', label: 'Failed', count: counts.failed },
            { id: 'all', label: 'All', count: counts.all },
          ]} />
        </View>
      }
      ListEmptyComponent={<EmptyState icon={BANNERS[filter].icon} message="No orders here." />}
      renderItem={({ item }) => (
        <OrderCard
          orderRef={orderRef(item)}
          device={item.device}
          price={item.price}
          status={item.status}
          date={item.date}
          audience="staff"
          subtitle={[item.user?.name, item.pincode, partnerName(item.partnerId) ?? (item.partnerId ? null : 'Unrouted'), riderName(item.riderId)]
            .filter(Boolean).join(' · ')}
          onPress={() => router.push({ pathname: '/orders/[id]', params: { id: item.id } })}
        />
      )}
    />
  );
}

const useStyles = makeStyles(colors => ({
  list: { padding: spacing.lg, gap: spacing.md, maxWidth: 900, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.sm, marginBottom: spacing.xs },
  muted: { fontSize: font.small, color: colors.muted },
}));
