// The partner's wallet: what is available and held, adding money with Razorpay (the checkout opens in the browser and
// the wallet updates when the payment is confirmed), the money held for pickups, and the history. With instant pay on,
// customers who chose UPI or a bank transfer are paid from here the moment the device is picked up.
import { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  WALLET_PAYOUT_LABELS, useMyWallet, walletApi, walletEntryLabel, walletError, walletKeys, type WalletEntry,
} from '@fonzkart/api';
import { formatInr, orderRef } from '@fonzkart/core';
import { Button, Card, EmptyState, ErrorState, Icon3D, Loading, Notice, TextField, font, formatDateTime, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';
import { usePartnerSession } from '../../src/session';

const QUICK = [1000, 5000, 10000, 25000];

export default function PartnerWallet() {
  const styles = useStyles();
  const { session } = usePartnerSession();
  const signedIn = session.status === 'partner';
  const wallet = useMyWallet(signedIn);
  const client = useQueryClient();
  const [amount, setAmount] = useState('5000');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!signedIn) return <Redirect href="/" />;
  if (wallet.isPending) return <Loading label="Loading your wallet…" />;
  if (wallet.isError) return <ErrorState message={walletError(wallet.error)} onRetry={() => wallet.refetch()} />;

  const w = wallet.data;
  const s = w.settings;
  const rupees = Number(amount.replace(/[,\s₹]/g, ''));
  const amountProblem = !amount.trim() ? 'Enter an amount.'
    : !Number.isInteger(rupees) ? 'Enter a whole number of rupees.'
    : rupees < s.minTopUp ? `The smallest top-up is ${formatInr(s.minTopUp)}.`
    : rupees > s.maxTopUp ? `The largest top-up is ${formatInr(s.maxTopUp)}.`
    : null;
  const waiting = w.topUps.filter(t => t.status === 'created' && t.checkoutUrl);

  const addMoney = async () => {
    setTried(true);
    if (amountProblem) return;
    setBusy(true);
    setError('');
    try {
      const topUp = await walletApi.startTopUp(rupees);
      await client.invalidateQueries({ queryKey: walletKeys.mine });
      if (topUp.checkoutUrl) await Linking.openURL(topUp.checkoutUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the payment. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={wallet.isRefetching} onRefresh={() => void wallet.refetch()} />}>
      <Card title="Wallet balance" right={s.testMode ? <Text style={styles.test}>TEST MODE</Text> : undefined}>
        <View style={styles.top}>
          <View style={{ flex: 1 }}>
            <Text style={styles.balance} accessibilityLabel={`Available ${formatInr(w.available)}`}>{formatInr(w.available)}</Text>
            <Text style={styles.muted}>Available to pay customers</Text>
          </View>
          <Icon3D name="wallet" size={104} style={{ marginVertical: -10 }} />
        </View>
        {w.held > 0 ? (
          <Text style={styles.held}>
            {formatInr(w.held)} held for {w.holds.length} pickup{w.holds.length === 1 ? '' : 's'} in progress
          </Text>
        ) : null}
        <Notice tone={w.instantPay ? 'success' : 'info'} text={w.instantPay
          ? 'Instant pay is on: when you assign an executive, the price is held here; at pickup Fonzkart pays the customer online (UPI or bank) from it.'
          : 'Instant pay is off: your executives pay customers as before. Ask Fonzkart to switch it on once you have added money.'} />
      </Card>

      <Card title="Add money">
        {s.topUpsOn ? (
          <>
            <View style={styles.chips}>
              {QUICK.filter(q => q >= s.minTopUp && q <= s.maxTopUp).map(q => (
                <Pressable key={q} onPress={() => setAmount(String(q))} accessibilityRole="button"
                  style={[styles.chip, rupees === q && styles.chipOn]}>
                  <Text style={[styles.chipText, rupees === q && styles.chipTextOn]}>{formatInr(q)}</Text>
                </Pressable>
              ))}
            </View>
            <TextField label="Amount" prefix="₹" value={amount} onChangeText={setAmount} keyboardType="number-pad"
              hint={`From ${formatInr(s.minTopUp)}. No fee. You pay on Razorpay's secure page (UPI, card or net banking).`}
              error={amountProblem} showError={tried} />
            {error ? <Notice tone="error" text={error} /> : null}
            <Button title={amountProblem ? 'Add money' : `Add ${formatInr(rupees)}`} loading={busy} onPress={() => void addMoney()} />
          </>
        ) : (
          <Notice text="Adding money online is not switched on yet. Fonzkart will tell you when it is." />
        )}
        {waiting.map(t => (
          <View key={t.id} style={styles.waiting}>
            <Text style={styles.waitingText}>{formatInr(t.amount)} not paid yet · {formatDateTime(t.createdAt)}</Text>
            <Button title="Pay now" variant="link" onPress={() => void Linking.openURL(t.checkoutUrl!)} />
          </View>
        ))}
      </Card>

      {w.holds.length ? (
        <Card title="Held for pickups">
          {w.holds.map(h => (
            <View key={h.orderId} style={styles.row}>
              <Text style={styles.rowText} numberOfLines={1}>{orderRef(h)} · {h.device ?? 'Order'}</Text>
              <Text style={styles.rowAmount}>{formatInr(h.amount)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card title="History">
        {w.entries.length ? w.entries.map(e => <EntryRow key={e.id} entry={e} />) : <EmptyState icon="wallet" message="No money added yet." />}
      </Card>
    </ScrollView>
  );
}

function EntryRow({ entry: e }: { entry: WalletEntry }) {
  const styles = useStyles();
  // Holds and releases move money aside and back: show the change to what is available.
  const shown = e.kind === 'HOLD' || e.kind === 'RELEASE' ? e.available : e.amount;
  return (
    <View style={styles.entry}>
      <View style={styles.flex}>
        <Text style={styles.rowText}>{walletEntryLabel(e)}</Text>
        <Text style={styles.muted}>
          {[formatDateTime(e.createdAt), e.device, e.kind === 'ADJUSTMENT' ? e.note : null].filter(Boolean).join(' · ')}
        </Text>
        {e.payout ? (
          <Text style={[styles.muted, e.payout.status === 'failed' && styles.bad]}>
            {WALLET_PAYOUT_LABELS[e.payout.status]} · {e.payout.destination}{e.payout.utr ? ` · UTR ${e.payout.utr}` : ''}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.rowAmount, shown > 0 ? styles.plus : shown < 0 ? styles.minus : null]}>
        {shown > 0 ? '+' : shown < 0 ? '−' : ''}{formatInr(Math.abs(shown))}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center' },
  balance: { fontSize: 34, fontWeight: '800', color: colors.navy },
  held: { fontSize: font.body, fontWeight: '700', color: colors.text },
  muted: { fontSize: font.small, color: colors.muted },
  bad: { color: colors.danger, fontWeight: '700' },
  test: { fontSize: font.tiny, fontWeight: '800', color: colors.danger },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  chipText: { fontSize: font.small, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.greenDark },
  waiting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  waitingText: { flex: 1, fontSize: font.small, color: colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  rowText: { flexShrink: 1, fontSize: font.body, fontWeight: '600', color: colors.text },
  rowAmount: { fontSize: font.body, fontWeight: '800', color: colors.text },
  entry: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  flex: { flex: 1, gap: 2 },
  plus: { color: colors.greenDark },
  minus: { color: colors.text },
}));
