// Category requests: partners asking (in the Partner app or on the website) to take orders for more device categories.
// Admins, and zonal heads for the partners in their cities, approve all or some of them (tap a category to leave it
// out) or reject the request with a reason. Approving adds them to the partner's categories; the partner gets a
// notification either way. Partners are told a request usually takes up to 1 day.
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import {
  categoryNames, partnerCategoriesApi, partnerCategoriesError, staffKeys, useCategoryRequests, PARTNER_CATEGORY_LABELS,
  type CategoryRequestForReview,
} from '@fonzkart/api';
import { displayPhone } from '@fonzkart/core';
import { Button, EmptyState, ErrorState, Loading, Notice, Segmented, TextPrompt, font, formatDateTime, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';

type Tab = 'pending' | 'decided';
const STATUS_LABEL: Record<string, string> = { APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled by partner', PENDING: 'Waiting' };

export default function CategoryRequests() {
  const styles = useStyles();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('pending');
  const pending = useCategoryRequests('pending');
  const decided = useCategoryRequests('decided', tab === 'decided');
  const list = tab === 'pending' ? pending : decided;
  // Categories left out of an approval, per request (everything is approved unless tapped off).
  const [leftOut, setLeftOut] = useState<Record<string, string[]>>({});
  const [rejecting, setRejecting] = useState<CategoryRequestForReview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ['staff', 'partner-categories'] });
    void client.invalidateQueries({ queryKey: staffKeys.inbox });
  };

  const act = async (id: string, task: () => Promise<{ error?: string }>, done: string) => {
    setBusy(id);
    setMessage(null);
    try {
      const r = await task();
      if (r.error) setMessage({ tone: 'error', text: r.error });
      else {
        setMessage({ tone: 'success', text: done });
        await refresh();
      }
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const toggle = (id: string, category: string) => setLeftOut(now => {
    const off = now[id] ?? [];
    return { ...now, [id]: off.includes(category) ? off.filter(c => c !== category) : [...off, category] };
  });

  if (list.isPending) return <Loading label="Loading requests…" />;
  if (list.isError) return <ErrorState message={partnerCategoriesError(list.error)} onRetry={() => list.refetch()} />;

  return (
    <>
      <FlatList automaticallyAdjustKeyboardInsets
        data={list.data}
        keyExtractor={r => r.id}
        contentContainerStyle={styles.list}
        // The cards depend on these, which are not part of `data`.
        extraData={[leftOut, busy]}
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
        ListHeaderComponent={
          <View style={styles.head}>
            <Segmented<Tab> value={tab} onChange={t => { setTab(t); setMessage(null); }} options={[
              { id: 'pending', label: 'Waiting', count: pending.data?.length },
              { id: 'decided', label: 'Decided' },
            ]} />
            {tab === 'pending' ? (
              <Text style={styles.muted}>Tap a category to leave it out, then approve the rest. Partners are told requests usually take up to 1 day.</Text>
            ) : null}
            {message ? <Notice tone={message.tone} text={message.text} /> : null}
          </View>
        }
        ListEmptyComponent={<EmptyState icon="phone" message={tab === 'pending' ? 'No requests waiting. Partners ask for categories from the Partner app or the website.' : 'Nothing decided yet.'} />}
        renderItem={({ item: r }) => {
          const off = leftOut[r.id] ?? [];
          const chosen = r.categories.filter(c => !off.includes(c));
          const current = r.partner?.categories ?? [];
          const name = r.partner?.name ?? 'Partner removed';
          return (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.name} numberOfLines={1}>{name}</Text>
                <Text style={styles.muted}>{formatDateTime(r.createdAt)}</Text>
              </View>
              <Text style={styles.muted}>
                {[r.partner?.phone ? displayPhone(r.partner.phone) : r.partner?.email,
                  current.length ? `buys ${categoryNames(current)}` : 'has not chosen categories'].filter(Boolean).join(' · ')}
              </Text>
              {r.note ? <Text style={styles.note}>“{r.note}”</Text> : null}

              {r.status === 'PENDING' ? (
                <>
                  <Text style={styles.subhead}>Asks for {r.categories.length} · approving {chosen.length}</Text>
                  <View style={styles.chips}>
                    {r.categories.map(c => {
                      const on = !off.includes(c);
                      const label = PARTNER_CATEGORY_LABELS[c] ?? c;
                      return (
                        <Pressable key={c} onPress={() => toggle(r.id, c)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label}>
                          <Text style={[styles.chip, on ? styles.chipOn : styles.chipOff]}>{on ? '✓ ' : ''}{label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.actions}>
                    <View style={styles.flex}>
                      <Button title="Reject" variant="secondary" disabled={busy !== null} onPress={() => setRejecting(r)} />
                    </View>
                    <View style={styles.flex}>
                      <Button title={chosen.length === r.categories.length ? 'Approve all' : `Approve ${chosen.length}`} loading={busy === r.id}
                        disabled={!chosen.length || busy !== null}
                        onPress={() => void act(r.id, () => partnerCategoriesApi.approve(r.id, chosen), `${name} can now take orders for ${categoryNames(chosen)}.`)} />
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <Text style={[styles.status, r.status === 'APPROVED' ? styles.ok : styles.no]}>
                    {STATUS_LABEL[r.status] ?? r.status}{r.reviewedAt ? ` · ${formatDateTime(r.reviewedAt)}` : ''}
                  </Text>
                  <Text style={styles.codes}>Asked: {categoryNames(r.categories)}</Text>
                  {r.status === 'APPROVED' ? <Text style={styles.codes}>Approved: {categoryNames(r.approved)}</Text> : null}
                  {r.reviewNote ? <Text style={styles.muted}>Note: {r.reviewNote}</Text> : null}
                </>
              )}
            </View>
          );
        }}
      />
      <TextPrompt
        visible={rejecting !== null}
        title={`Reject ${rejecting?.partner?.name ?? ''}'s request?`}
        message="The partner sees this reason in the Partner app."
        label="Reason (optional)"
        placeholder="e.g. Not enough testing experience yet"
        confirmLabel="Reject"
        onClose={() => setRejecting(null)}
        onSubmit={reason => {
          const r = rejecting!;
          setRejecting(null);
          void act(r.id, () => partnerCategoriesApi.reject(r.id, reason), `Request from ${r.partner?.name ?? 'the partner'} rejected.`);
        }}
      />
    </>
  );
}

const useStyles = makeStyles(colors => ({
  list: { padding: spacing.lg, gap: spacing.md, maxWidth: 900, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.md, marginBottom: spacing.xs },
  flex: { flex: 1 },
  muted: { fontSize: font.small, color: colors.muted },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { flex: 1, fontSize: font.body, fontWeight: '800', color: colors.text },
  note: { fontSize: font.small, color: colors.text, fontStyle: 'italic' },
  subhead: { fontSize: font.small, fontWeight: '800', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { fontSize: font.small, fontWeight: '700', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden', borderWidth: 1 },
  chipOn: { color: colors.white, backgroundColor: colors.green, borderColor: colors.green },
  chipOff: { color: colors.muted, backgroundColor: colors.surface, borderColor: colors.border, textDecorationLine: 'line-through' },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  status: { fontSize: font.small, fontWeight: '800' },
  ok: { color: colors.green },
  no: { color: colors.danger },
  codes: { fontSize: font.small, color: colors.text },
}));
