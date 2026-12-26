import { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { leadsApi, type Lead } from '@fonzkart/api';
import { PICKUP_SLOTS, bookingAnswers, cleanPincode, displayPhone, formatInr, orderRef, pickupDays } from '@fonzkart/core';
import { Button, EmptyState, ErrorState, Loading, Notice, formatDateTime, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';

/**
 * Leads: quick-booking orders placed with email + mobile only, still without slot and address. The accountant or a
 * super admin calls the customer, then either asks them to tap "Continue to book" in the app or fills it in here.
 */
export default function Leads() {
  const styles = useStyles();
  const client = useQueryClient();
  const leads = useQuery({ queryKey: ['staff', 'leads'], queryFn: ({ signal }) => leadsApi.list(signal) });
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (leads.isPending) return <Loading />;
  if (leads.isError) return <ErrorState message="Could not load the leads." onRetry={() => leads.refetch()} />;

  return (
    <FlatList automaticallyAdjustKeyboardInsets
      data={leads.data}
      keyExtractor={l => l.id}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={leads.isRefetching} onRefresh={() => void leads.refetch()} />}
      ListHeaderComponent={message ? <Notice tone={message.tone} text={message.text} /> : undefined}
      ListEmptyComponent={<EmptyState icon="mail" message="No leads waiting. Every quick booking has its pickup details." />}
      renderItem={({ item }) => (
        <View style={styles.card}>
          <Text style={styles.title}>{orderRef(item)} · {item.name || item.email}</Text>
          <Text style={styles.line}>{item.device} · {formatInr(item.price)}</Text>
          <Text style={styles.line}>{item.email}</Text>
          {item.createdAt ? <Text style={styles.muted}>Booked {formatDateTime(item.createdAt)}</Text> : null}
          <View style={styles.row}>
            {item.phone ? (
              <Button title={`Call ${displayPhone(item.phone)}`} variant="secondary"
                onPress={() => void Linking.openURL(`tel:${item.phone.replace(/[^\d+]/g, '')}`)} />
            ) : null}
            <Button title={open === item.id ? 'Close' : 'Fill details'} onPress={() => setOpen(open === item.id ? null : item.id)} />
          </View>
          {open === item.id ? (
            <LeadForm lead={item} onDone={text => {
              setOpen(null);
              setMessage({ tone: 'success', text });
              void client.invalidateQueries({ queryKey: ['staff'] });
            }} />
          ) : null}
        </View>
      )}
    />
  );
}

function LeadForm({ lead, onDone }: { lead: Lead; onDone: (message: string) => void }) {
  const styles = useStyles();
  const days = useMemo(() => pickupDays(new Date()), []);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [dayIndex, setDayIndex] = useState(0);
  const [slot, setSlot] = useState<string>(PICKUP_SLOTS[0]);
  const [upiId, setUpiId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!firstName.trim() || address.trim().length < 5 || pincode.length !== 6) {
      setError('Enter the first name, the full address and a 6-digit pincode.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const phone = lead.phone.replace(/\D/g, '').slice(-10);
      const answers = bookingAnswers({}, {
        phone, address, pincode, location: null, detectedAddress: '', day: days[dayIndex], slot, isExpress: false,
        paymentMethod: 'upi', upiId, bankAccount: '', bankIfsc: '', bankAccountName: '',
      });
      const done = await leadsApi.complete(lead.id, { firstName, lastName, address, pincode, location: null, answers });
      onDone(`Order ${orderRef({ ...lead, orderNumber: done.orderNumber })} is booked and sent to partners.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      <Field label="First name" value={firstName} onChange={setFirstName} />
      <Field label="Last name" value={lastName} onChange={setLastName} />
      <Field label="Pickup address" value={address} onChange={setAddress} multiline />
      <Field label="Pincode" value={pincode} onChange={t => setPincode(cleanPincode(t))} numeric />
      <Text style={styles.label}>Pickup day</Text>
      <View style={styles.row}>
        {days.map(d => (
          <Chip key={d.index} text={`${d.weekday} ${d.date}`} active={dayIndex === d.index} onPress={() => setDayIndex(d.index)} />
        ))}
      </View>
      <Text style={styles.label}>Pickup slot</Text>
      <View style={styles.row}>
        {PICKUP_SLOTS.map(s => <Chip key={s} text={s} active={slot === s} onPress={() => setSlot(s)} />)}
      </View>
      <Field label="Customer's UPI ID (for the payout)" value={upiId} onChange={setUpiId} />
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title="Book this pickup" loading={busy} onPress={() => void save()} />
    </View>
  );
}

function Field({ label, value, onChange, multiline, numeric }: {
  label: string; value: string; onChange: (text: string) => void; multiline?: boolean; numeric?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={[styles.input, multiline && styles.multiline]} value={value} onChangeText={onChange} multiline={multiline}
        keyboardType={numeric ? 'number-pad' : 'default'} maxLength={numeric ? 6 : undefined} placeholderTextColor={colors.muted} />
    </View>
  );
}

function Chip({ text, active, onPress }: { text: string; active: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{text}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles(colors => ({
  list: { padding: spacing.md, gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  line: { fontSize: 14, color: colors.text },
  muted: { fontSize: 12, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  form: { gap: spacing.sm, marginTop: spacing.sm },
  label: { fontSize: 12, color: colors.muted },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, padding: spacing.sm, color: colors.text, fontSize: 14 },
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: 12, color: colors.text },
  chipTextActive: { color: '#ffffff' },
}));
