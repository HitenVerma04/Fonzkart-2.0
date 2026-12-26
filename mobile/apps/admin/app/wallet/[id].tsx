// One partner's wallet (admins): balance, the instant pay switch, a correction with a reason, and the history.
// Instant pay on: customers of this partner who chose UPI or a bank transfer are paid from the wallet at pickup, and
// the partner can only assign an executive when the wallet covers the price.
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { WALLET_PAYOUT_LABELS, usePartnerWallet, walletApi, walletEntryBy, walletEntryLabel, walletError } from '@fonzkart/api';
import { displayPhone, formatInr } from '@fonzkart/core';
import { Button, Card, EmptyState, ErrorState, InfoRow, Loading, Notice, TextField, font, formatDateTime, spacing, makeStyles, useColors } from '@fonzkart/ui';

export default function PartnerWalletAdmin() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const wallet = usePartnerWallet(id);
  const client = useQueryClient();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (wallet.isPending) return <Loading />;
  if (wallet.isError) return <ErrorState message={walletError(wallet.error)} onRetry={() => wallet.refetch()} />;
  const w = wallet.data;

  const refresh = () => client.invalidateQueries({ queryKey: ['staff', 'wallets'] });
  const run = async (task: () => Promise<{ error?: string }>, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await task();
      setMessage(r.error ? { tone: 'error', text: r.error } : { tone: 'success', text: done });
      await refresh();
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const value = Number(amount.replace(/[,\s₹]/g, ''));
  const amountProblem = !amount.trim() ? 'Enter an amount, with a minus to take money.'
    : !Number.isInteger(value) || value === 0 ? 'Enter a whole number of rupees other than 0.' : null;
  const noteProblem = note.trim() ? null : 'Say why (the partner sees it).';

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={wallet.isRefetching} onRefresh={() => void wallet.refetch()} />}>
      <Card title={w.partner?.name ?? 'Partner'}>
        <InfoRow label="Phone / email" value={w.partner?.phone ? displayPhone(w.partner.phone) : w.partner?.email} />
        <Text style={styles.balance}>{formatInr(w.available)}</Text>
        <Text style={styles.muted}>available · {formatInr(w.held)} held for {w.holds.length} pickup{w.holds.length === 1 ? '' : 's'}</Text>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={styles.label}>Instant pay</Text>
            <Text style={styles.muted}>Pay this partner's UPI and bank customers from the wallet at pickup; hold the price when an executive is assigned.</Text>
          </View>
          <Switch value={w.instantPay} disabled={busy} accessibilityLabel="Instant pay"
            onValueChange={on => void run(() => walletApi.setInstantPay(w.partnerId, on), on ? 'Instant pay is on.' : 'Instant pay is off.')} />
        </View>
      </Card>

      <Card title="Correct the balance">
        <TextField label="Amount (₹, minus to take)" value={amount} onChangeText={setAmount} keyboardType="numbers-and-punctuation"
          placeholder="e.g. 500 or -500" error={amountProblem} showError={tried} />
        <TextField label="Reason" value={note} onChangeText={setNote} placeholder="e.g. Refund for a cancelled top-up"
          error={noteProblem} showError={tried} />
        {message ? <Notice tone={message.tone} text={message.text} /> : null}
        <Button title="Save correction" variant="secondary" loading={busy} onPress={() => {
          setTried(true);
          if (amountProblem || noteProblem) return;
          void run(() => walletApi.adjust(w.partnerId, value, note.trim()), `${value > 0 ? 'Added' : 'Took'} ${formatInr(Math.abs(value))}.`)
            .then(() => { setAmount(''); setNote(''); setTried(false); });
        }} />
      </Card>

      <Card title="History">
        {w.entries.length ? w.entries.map(e => {
          const shown = e.kind === 'HOLD' || e.kind === 'RELEASE' ? e.available : e.amount;
          return (
            <View key={e.id} style={styles.entry}>
              <View style={styles.flex}>
                <Text style={styles.label}>{walletEntryLabel(e)}</Text>
                <Text style={styles.muted}>{[formatDateTime(e.createdAt), e.note, walletEntryBy(e)].filter(Boolean).join(' · ')}</Text>
                {e.payout ? <Text style={styles.muted}>{WALLET_PAYOUT_LABELS[e.payout.status]} · {e.payout.destination}{e.payout.utr ? ` · UTR ${e.payout.utr}` : ''}</Text> : null}
              </View>
              <Text style={styles.label}>{shown > 0 ? '+' : shown < 0 ? '−' : ''}{formatInr(Math.abs(shown))}</Text>
            </View>
          );
        }) : <EmptyState icon="wallet" message="No entries yet." />}
      </Card>
    </ScrollView>
  );
}

const useStyles = makeStyles(colors => ({
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  balance: { fontSize: 30, fontWeight: '800', color: colors.navy, marginTop: spacing.sm },
  muted: { fontSize: font.small, color: colors.muted },
  label: { fontSize: font.body, fontWeight: '700', color: colors.text },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  entry: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  flex: { flex: 1, gap: 2 },
}));
