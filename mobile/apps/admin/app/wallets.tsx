// Partner wallets (admins): every partner's balance and instant pay switch, and the customer payouts the wallets
// make. Payouts waiting for an admin: "due" (no RazorpayX: transfer by hand, then enter the UTR) and "failed"
// (RazorpayX refused or reversed it: send again, or transfer by hand). Tap a partner for its history and corrections.
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  useWalletPayouts, useWalletsOverview, walletApi, walletError, type WalletPartnerRow, type WalletPayoutForAdmin,
} from '@fonzkart/api';
import { displayPhone, formatInr, orderRef } from '@fonzkart/core';
import { Button, EmptyState, ErrorState, Loading, Notice, Segmented, TextPrompt, font, formatDateTime, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';

type Tab = 'partners' | 'open' | 'paid';

const PAYOUT_STATUS: Record<string, string> = {
  due: 'Transfer by hand', failed: 'Failed', sending: 'Sending (RazorpayX)', paid: 'Paid',
};

export default function Wallets() {
  const styles = useStyles();
  const router = useRouter();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('partners');
  const overview = useWalletsOverview();
  const open = useWalletPayouts('open');
  const paid = useWalletPayouts('paid', tab === 'paid');
  const [paying, setPaying] = useState<WalletPayoutForAdmin | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const act = async (id: string, task: () => Promise<{ error?: string }>, done: string) => {
    setBusy(id);
    setMessage(null);
    try {
      const r = await task();
      if (r.error) setMessage({ tone: 'error', text: r.error });
      else setMessage({ tone: 'success', text: done });
      await client.invalidateQueries({ queryKey: ['staff', 'wallets'] });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  if (overview.isPending) return <Loading label="Loading wallets…" />;
  if (overview.isError) return <ErrorState message={walletError(overview.error)} onRetry={() => overview.refetch()} />;
  const o = overview.data;
  const payouts = tab === 'paid' ? paid : open;
  const instant = o.partners.filter(p => p.instantPay).length;

  const header = (
    <View style={styles.head}>
      <View style={styles.totals}>
        <Text style={styles.total}>{formatInr(o.totals.available)} available</Text>
        <Text style={styles.muted}>{formatInr(o.totals.held)} held for pickups · {instant} partner{instant === 1 ? '' : 's'} on instant pay</Text>
        {!o.settings.topUpsOn ? <Text style={styles.warn}>Top-ups are off: RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set on the server.</Text> : null}
        {!o.settings.instantPayouts ? <Text style={styles.warn}>RazorpayX is not set up: customer payouts wait here for a transfer by hand.</Text> : null}
        {o.settings.testMode ? <Text style={styles.warn}>Razorpay test mode: no real money moves.</Text> : null}
      </View>
      <Segmented<Tab> value={tab} onChange={t => { setTab(t); setMessage(null); }} options={[
        { id: 'partners', label: 'Partners' },
        { id: 'open', label: 'Payouts to do', count: open.data?.filter(p => p.status !== 'sending').length },
        { id: 'paid', label: 'Paid' },
      ]} />
      {message ? <Notice tone={message.tone} text={message.text} /> : null}
    </View>
  );

  if (tab === 'partners') {
    return (
      <FlatList automaticallyAdjustKeyboardInsets
        data={o.partners}
        keyExtractor={p => p.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={overview.isRefetching} onRefresh={() => void overview.refetch()} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<EmptyState icon="wallet" message="No partners yet." />}
        renderItem={({ item }) => <PartnerRow p={item} onPress={() => router.push({ pathname: '/wallet/[id]', params: { id: item.id } })} />}
      />
    );
  }

  return (
    <>
      <FlatList automaticallyAdjustKeyboardInsets
        data={payouts.data ?? []}
        keyExtractor={p => p.id}
        extraData={busy}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={payouts.isRefetching} onRefresh={() => void payouts.refetch()} />}
        ListHeaderComponent={header}
        ListEmptyComponent={payouts.isPending ? <Loading /> : payouts.isError
          ? <ErrorState message={walletError(payouts.error)} onRetry={() => payouts.refetch()} />
          : <EmptyState icon="wallet" message={tab === 'open' ? 'No customer payouts waiting.' : 'No wallet payouts yet.'} />}
        renderItem={({ item: p }) => (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.name}>{orderRef(p)} · {formatInr(p.amount)}</Text>
              <Text style={[styles.status, p.status === 'failed' ? styles.bad : p.status === 'paid' ? styles.ok : null]}>
                {PAYOUT_STATUS[p.status] ?? p.status}
              </Text>
            </View>
            <Text style={styles.muted}>{[p.device, p.partnerName, formatDateTime(p.createdAt)].filter(Boolean).join(' · ')}</Text>
            <Text style={styles.detail} selectable>
              To {p.customerName ?? 'the customer'}: {p.method === 'upi'
                ? `UPI ${p.details?.upiId ?? p.destination}`
                : [p.details?.accountName, p.details?.bankAccount, p.details?.ifsc].filter(Boolean).join(' · ') || p.destination}
            </Text>
            {p.failureReason ? <Text style={styles.bad}>{p.failureReason}</Text> : null}
            {p.utr ? <Text style={styles.muted}>UTR {p.utr}{p.paidBy ? ` · ${p.paidBy}` : ''}</Text> : null}
            {p.status === 'due' || p.status === 'failed' ? (
              <View style={styles.actions}>
                {o.settings.instantPayouts ? (
                  <View style={styles.flex}>
                    <Button title="Send with RazorpayX" variant="secondary" loading={busy === p.id} disabled={busy !== null}
                      onPress={() => void act(p.id, () => walletApi.retryPayout(p.id), 'Sent to RazorpayX again.')} />
                  </View>
                ) : null}
                <View style={styles.flex}>
                  <Button title="Transferred by hand" disabled={busy !== null} onPress={() => setPaying(p)} />
                </View>
              </View>
            ) : null}
          </View>
        )}
      />
      <TextPrompt
        visible={paying !== null}
        title="Transferred by hand"
        message={paying ? `${formatInr(paying.amount)} for order ${orderRef(paying)}. Enter the UTR of the transfer from Fonzkart's account; the customer is told it was sent.` : undefined}
        label="UTR / reference"
        confirmLabel="Mark paid"
        required
        onClose={() => setPaying(null)}
        onSubmit={reference => {
          const p = paying!;
          setPaying(null);
          void act(p.id, () => walletApi.markPayoutPaid(p.id, reference), `Order ${orderRef(p)} marked paid.`);
        }}
      />
    </>
  );
}

function PartnerRow({ p, onPress }: { p: WalletPartnerRow; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.card}
      accessibilityLabel={`${p.name}: ${formatInr(p.available)} available, instant pay ${p.instantPay ? 'on' : 'off'}`}>
      <View style={styles.rowBetween}>
        <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
        <Text style={styles.amount}>{formatInr(p.available)}</Text>
      </View>
      <Text style={styles.muted}>
        {[p.phone ? displayPhone(p.phone) : p.email, p.held > 0 ? `${formatInr(p.held)} held (${p.heldOrders})` : null,
          p.instantPay ? 'Instant pay on' : 'Instant pay off'].filter(Boolean).join(' · ')}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles(colors => ({
  list: { padding: spacing.lg, gap: spacing.md, maxWidth: 720, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.md, marginBottom: spacing.xs },
  totals: { gap: 2 },
  total: { fontSize: font.title, fontWeight: '800', color: colors.navy },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.xs },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  amount: { fontSize: font.body, fontWeight: '800', color: colors.greenDark },
  muted: { fontSize: font.small, color: colors.muted },
  warn: { fontSize: font.small, fontWeight: '600', color: colors.danger },
  detail: { fontSize: font.body, color: colors.text },
  status: { fontSize: font.small, fontWeight: '700', color: colors.text },
  ok: { color: colors.greenDark },
  bad: { fontSize: font.small, fontWeight: '700', color: colors.danger },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  flex: { flex: 1 },
}));
