// Device categories (partner mode): what this partner buys (smartphones, tablets, ...). The first time, the partner
// ticks any of them. After that, unticking one is immediate and adding one is a request that the admins and the
// partner's zonal head approve (all or some) in the Admin app, usually within a day; the partner gets a notification.
// New orders only come to partners who take their category.
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  categoryNames, partnerCategoriesApi, partnerCategoriesError, partnerCategoryKeys, staffKeys, useMyCategories, type CategoryRequestItem,
} from '@fonzkart/api';
import { Button, Card, ErrorState, IconBanner, Loading, Notice, font, formatDateTime, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';
import { usePartnerSession } from '../../src/session';

const STATUS: Record<CategoryRequestItem['status'], { label: string; tone: 'amber' | 'green' | 'red' | 'gray' }> = {
  PENDING: { label: 'Waiting for approval', tone: 'amber' },
  APPROVED: { label: 'Approved', tone: 'green' },
  REJECTED: { label: 'Not approved', tone: 'red' },
  CANCELLED: { label: 'Cancelled', tone: 'gray' },
};

function Tick({ label, on, hint, disabled, onPress }: { label: string; on: boolean; hint?: string; disabled?: boolean; onPress?: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled }}
      style={[styles.tick, on && styles.tickOn, disabled && styles.tickDisabled]}>
      <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.check}>✓</Text> : null}</View>
      <View style={styles.tickText}>
        <Text style={styles.tickLabel}>{label}</Text>
        {hint ? <Text style={styles.muted}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

export default function DeviceCategories() {
  const colors = useColors();
  const styles = useStyles();
  const client = useQueryClient();
  const { session } = usePartnerSession();
  const signedIn = session.status === 'partner';
  const data = useMyCategories(signedIn);
  const [ticked, setTicked] = useState<string[] | null>(null);
  const [asking, setAsking] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const waiting = useMemo(
    () => new Set((data.data?.requests ?? []).filter(r => r.status === 'PENDING').flatMap(r => r.categories)),
    [data.data],
  );

  if (!signedIn) return <Redirect href="/" />;
  if (data.isPending) return <Loading label="Loading your categories…" />;
  if (data.isError) return <ErrorState message={partnerCategoriesError(data.error)} onRetry={() => data.refetch()} />;
  const { categories, chosen, options, approvalTime, requests } = data.data;
  const now = ticked ?? categories;
  const dropped = categories.filter(c => !now.includes(c));
  const others = options.filter(o => !categories.includes(o.id));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter(c => c !== id) : [...list, id]);

  const refresh = async () => {
    setTicked(null);
    await client.invalidateQueries({ queryKey: partnerCategoryKeys.mine });
    await client.invalidateQueries({ queryKey: staffKeys.orders() });
  };

  const run = async (task: () => Promise<{ error?: string }>, done: string, after?: () => void) => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await task();
      if (r.error) setMessage({ tone: 'error', text: r.error });
      else {
        setMessage({ tone: 'success', text: done });
        after?.();
        await refresh();
      }
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const ordered = (ids: string[]) => options.map(o => o.id).filter(id => ids.includes(id));

  const cancel = async (r: CategoryRequestItem) => {
    if (cancelling !== r.id) return setCancelling(r.id);
    setCancelling(null);
    await run(() => partnerCategoriesApi.cancel(r.id), 'Request cancelled.');
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={data.isRefetching} onRefresh={() => void data.refetch()} />}>
      {message ? <Notice tone={message.tone} text={message.text} /> : null}

      <IconBanner icon="phone" label="Device categories" title={chosen ? `You buy ${categories.length} categor${categories.length === 1 ? 'y' : 'ies'}` : 'What do you buy?'} note="Orders for these devices come to you" />

      {!chosen ? (
        <Card title="Choose your devices">
          <Text style={styles.muted}>
            Tick the devices you buy from customers; orders for these come to you. You can drop one any time; adding one later needs an
            admin's approval. Until you choose, you get every category.
          </Text>
          <View style={styles.grid}>
            {options.map(o => <Tick key={o.id} label={o.label} on={now.includes(o.id)} onPress={() => setTicked(toggle(now, o.id))} />)}
          </View>
          <Button title={now.length ? `Save my categories (${now.length})` : 'Tick at least one'} loading={busy} disabled={!now.length}
            onPress={() => void run(() => partnerCategoriesApi.save(now), `Saved. You now get orders for ${categoryNames(ordered(now))}.`)} />
        </Card>
      ) : (
        <>
          <Card title="Your categories">
            <Text style={styles.muted}>New orders for these come to you. Untick one to stop getting its orders.</Text>
            <View style={styles.grid}>
              {options.filter(o => categories.includes(o.id)).map(o => (
                <Tick key={o.id} label={o.label} on={now.includes(o.id)} hint={now.includes(o.id) ? undefined : 'Will be removed'}
                  onPress={() => setTicked(now.includes(o.id) && now.length === 1 ? now : toggle(now, o.id))} />
              ))}
            </View>
            {dropped.length ? (
              <View style={styles.warn}>
                <Text style={styles.warnText}>Orders for {categoryNames(dropped)} will stop coming to you. Getting them back later needs approval.</Text>
                <View style={styles.row}>
                  <Button title="Undo" variant="secondary" onPress={() => setTicked(null)} />
                  <Button title="Save" loading={busy}
                    onPress={() => void run(() => partnerCategoriesApi.save(now), `Saved. Orders for ${categoryNames(dropped)} will no longer come to you.`)} />
                </View>
              </View>
            ) : <Text style={styles.muted}>Keep at least one category.</Text>}
          </Card>

          {others.length ? (
            <Card title="Ask for more categories">
              <Text style={styles.muted}>An admin or your zonal head approves them. {approvalTime}</Text>
              <View style={styles.grid}>
                {others.map(o => waiting.has(o.id)
                  ? <Tick key={o.id} label={o.label} on={false} disabled hint="Waiting for approval" />
                  : <Tick key={o.id} label={o.label} on={asking.includes(o.id)} onPress={() => setAsking(a => toggle(a, o.id))} />)}
              </View>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Note for the admin (optional): experience, staff, testing tools"
                placeholderTextColor={colors.muted}
                multiline
                maxLength={500}
                style={styles.note}
              />
              <Button title={asking.length ? `Ask for approval (${asking.length})` : 'Ask for approval'} loading={busy} disabled={!asking.length}
                onPress={() => void run(() => partnerCategoriesApi.ask(asking, note.trim()),
                  `Request sent for ${categoryNames(ordered(asking))}. ${approvalTime} You'll get a notification when it's decided.`,
                  () => { setAsking([]); setNote(''); })} />
            </Card>
          ) : null}
        </>
      )}

      <Text style={styles.sectionTitle}>Your requests</Text>
      {requests.length ? requests.map(r => {
        const s = STATUS[r.status];
        const left = r.status === 'APPROVED' ? r.categories.filter(c => !r.approved.includes(c)) : [];
        return (
          <View key={r.id} style={styles.request}>
            <View style={styles.rowBetween}>
              <Text style={[styles.badge, { color: colors.tones[s.tone].text, backgroundColor: colors.tones[s.tone].background }]}>{s.label}</Text>
              <Text style={styles.muted}>{formatDateTime(r.createdAt)}</Text>
            </View>
            <Text style={styles.names}>{categoryNames(r.categories)}</Text>
            {r.note ? <Text style={styles.muted}>Your note: {r.note}</Text> : null}
            {left.length ? <Text style={styles.muted}>Approved: {categoryNames(r.approved)}; not approved: {categoryNames(left)}</Text> : null}
            {r.reviewNote ? <Text style={styles.muted}>Admin: {r.reviewNote}</Text> : null}
            {r.status === 'PENDING' ? (
              <Button title={cancelling === r.id ? 'Tap again to cancel the request' : 'Cancel request'} variant="link" onPress={() => void cancel(r)} />
            ) : null}
          </View>
        );
      }) : <Text style={styles.muted}>No requests yet.</Text>}
    </ScrollView>
  );
}

const useStyles = makeStyles(colors => ({
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  muted: { fontSize: font.small, color: colors.muted },
  sectionTitle: { fontSize: font.heading, fontWeight: '800', color: colors.navy, marginTop: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tick: {
    flexGrow: 1, flexBasis: '45%', minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 8,
  },
  tickOn: { borderColor: colors.green, backgroundColor: colors.greenTint },
  tickDisabled: { opacity: 0.6 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: colors.green, backgroundColor: colors.green },
  check: { color: colors.white, fontSize: 14, fontWeight: '900' },
  tickText: { flex: 1, gap: 1 },
  tickLabel: { fontSize: font.body, fontWeight: '700', color: colors.text },
  warn: { gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.warning.border, backgroundColor: colors.warning.background, padding: spacing.md },
  warnText: { fontSize: font.small, color: '#92400e' },
  row: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  note: {
    minHeight: 72, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingTop: 10,
    fontSize: font.body, color: colors.text, backgroundColor: colors.background, textAlignVertical: 'top',
  },
  request: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: 6 },
  badge: { fontSize: font.tiny, fontWeight: '800', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: 'hidden' },
  names: { fontSize: font.body, fontWeight: '700', color: colors.text },
}));
