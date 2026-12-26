// Partner applications: businesses that applied to become partners (Partner app or website) and partners an admin
// onboarded. Everyone here can open the certificate of incorporation and GST certificate; a Super Admin, an Accountant
// or the Zonal Head of the application's city approves (the partner account is created and the business is emailed)
// or rejects with a reason the business sees. Admins and zonal heads can onboard a partner with the same documents.
import { useState } from 'react';
import { Alert, FlatList, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { partnerApplicationsApi, type PartnerApplication, type PartnerApplicationStatus } from '@fonzkart/api';
import { displayPhone } from '@fonzkart/core';
import { PartnerApplicationForm } from '@fonzkart/staff';
import { Button, EmptyState, ErrorState, InfoRow, Loading, Notice, Segmented, TextPrompt, font, formatDateTime, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';
import { pickDocument } from '../src/pickDocument';

const SOURCE: Record<PartnerApplication['source'], string> = {
  website: 'Applied on the website',
  partner_app: 'Applied in the Partner app',
  admin: 'Onboarded by',
};

export default function PartnerApplications() {
  const styles = useStyles();
  const client = useQueryClient();
  const [tab, setTab] = useState<PartnerApplicationStatus>('pending');
  const [onboarding, setOnboarding] = useState(false);
  const [rejecting, setRejecting] = useState<PartnerApplication | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const list = useQuery({
    queryKey: ['staff', 'partner-applications', tab],
    queryFn: ({ signal }) => partnerApplicationsApi.list(tab, signal),
    staleTime: 0,
  });

  const refresh = () => client.invalidateQueries({ queryKey: ['staff'] });

  const act = async (id: string, task: () => Promise<unknown>, done: string) => {
    setBusy(id);
    setMessage(null);
    try {
      await task();
      setMessage({ tone: 'success', text: done });
      await refresh();
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const open = async (a: PartnerApplication, kind: 'incorporation' | 'gst') => {
    try {
      await Linking.openURL(await partnerApplicationsApi.documentUrl(a.id, kind));
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not open the document.' });
    }
  };

  const approve = (a: PartnerApplication) => {
    Alert.alert(`Approve ${a.businessName}?`,
      `${a.name} (${a.email}) becomes a partner in ${a.city?.name ?? 'their city'} and gets an email to sign in.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: () => void act(a.id, async () => {
            const r = await partnerApplicationsApi.approve(a.id);
            if (r.pincodesSkipped > 0) {
              setTimeout(() => setMessage({ tone: 'success', text: `${a.businessName} is now a partner. ${r.pincodesSkipped} pincode${r.pincodesSkipped === 1 ? ' was' : 's were'} not on ${a.city?.name ?? 'the city'}'s list: add them in Partners if needed.` }), 0);
            }
          }, `${a.businessName} is now a partner. They have been emailed.`),
        },
      ]);
  };

  if (onboarding) {
    return (
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text style={styles.muted}>Onboard a partner with their certificate of incorporation (and GSTIN and GST certificate when the business has GST). It goes for approval like an application.</Text>
        <PartnerApplicationForm mode="onboard" pickDocument={pickDocument} onSubmitted={({ email }) => {
          setOnboarding(false);
          setTab('pending');
          setMessage({ tone: 'success', text: `Sent for approval. ${email} gets an email once it is approved.` });
          void refresh();
        }} />
        <Button title="Cancel" variant="link" onPress={() => setOnboarding(false)} />
      </ScrollView>
    );
  }

  return (
    <>
      <FlatList automaticallyAdjustKeyboardInsets
        data={list.data?.applications ?? []}
        keyExtractor={a => a.id}
        contentContainerStyle={styles.list}
        extraData={busy}
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
        ListHeaderComponent={
          <View style={styles.head}>
            <Segmented<PartnerApplicationStatus> value={tab} onChange={t => { setTab(t); setMessage(null); }} options={[
              { id: 'pending', label: 'Waiting', count: tab === 'pending' ? list.data?.applications.length : undefined },
              { id: 'approved', label: 'Approved' },
              { id: 'rejected', label: 'Rejected' },
            ]} />
            <Button title="Onboard a partner" variant="secondary" onPress={() => { setOnboarding(true); setMessage(null); }} />
            {list.data && !list.data.canReview ? (
              <Notice text="A Super Admin, an Accountant or the city's Zonal Head approves applications. You can check the documents and onboard partners." />
            ) : null}
            {message ? <Notice tone={message.tone} text={message.text} /> : null}
          </View>
        }
        ListEmptyComponent={list.isPending ? <Loading label="Loading applications…" />
          : list.isError ? <ErrorState message="Could not load the applications." onRetry={() => list.refetch()} />
          : <EmptyState icon="shield" message={tab === 'pending' ? 'No applications waiting.' : tab === 'approved' ? 'No approved applications yet.' : 'No rejected applications.'} />}
        renderItem={({ item: a }) => (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.name} numberOfLines={2}>{a.businessName}</Text>
              <Text style={styles.muted}>{formatDateTime(a.createdAt)}</Text>
            </View>
            <Text style={styles.muted}>
              {a.source === 'admin' ? `${SOURCE.admin} ${a.submittedBy ?? 'an admin'}` : SOURCE[a.source]}
            </Text>
            <InfoRow label="Contact" value={a.name} />
            <InfoRow label="Email" value={a.email} />
            <InfoRow label="Mobile" value={a.phone ? displayPhone(a.phone) : null} />
            <InfoRow label="City" value={a.city?.name} />
            <InfoRow label="GSTIN" value={a.gstin ?? 'No GST'} />
            {a.address ? <InfoRow label="Address" value={a.address} /> : null}
            {a.pincodes.length ? <InfoRow label="Pincodes asked" value={a.pincodes.join(', ')} /> : null}
            <View style={styles.docs}>
              <View style={styles.flex}>
                <Button title="Certificate of incorporation" variant="secondary" onPress={() => void open(a, 'incorporation')} />
              </View>
              {a.hasGstDocument ? (
                <View style={styles.flex}>
                  <Button title="GST certificate" variant="secondary" onPress={() => void open(a, 'gst')} />
                </View>
              ) : null}
            </View>
            {a.status === 'pending' ? (
              a.canReview ? (
                <View style={styles.actions}>
                  <View style={styles.flex}>
                    <Button title="Reject" variant="secondary" disabled={busy !== null} onPress={() => setRejecting(a)} />
                  </View>
                  <View style={styles.flex}>
                    <Button title="Approve" loading={busy === a.id} disabled={busy !== null} onPress={() => approve(a)} />
                  </View>
                </View>
              ) : null
            ) : (
              <Text style={[styles.status, a.status === 'approved' ? styles.ok : styles.no]}>
                {a.status === 'approved' ? 'Approved' : 'Rejected'}{a.reviewedBy ? ` by ${a.reviewedBy}` : ''}
                {a.reviewedAt ? ` · ${formatDateTime(a.reviewedAt)}` : ''}
              </Text>
            )}
            {a.reviewNote ? <Text style={styles.muted}>Reason: {a.reviewNote}</Text> : null}
            {a.status === 'pending' && !a.hasPassword ? (
              <Text style={styles.muted}>No password yet: once approved, the partner chooses one with "Forgot password".</Text>
            ) : null}
          </View>
        )}
      />
      <TextPrompt
        visible={rejecting !== null}
        title={`Reject ${rejecting?.businessName ?? ''}?`}
        message="The business gets this reason by email and can apply again."
        label="Reason"
        placeholder="e.g. The certificate of incorporation is not readable"
        confirmLabel="Reject"
        required
        onClose={() => setRejecting(null)}
        onSubmit={reason => {
          const a = rejecting!;
          setRejecting(null);
          void act(a.id, () => partnerApplicationsApi.reject(a.id, reason), `${a.businessName}'s application was rejected. They have been emailed.`);
        }}
      />
    </>
  );
}

const useStyles = makeStyles(colors => ({
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  list: { padding: spacing.lg, gap: spacing.md, maxWidth: 900, width: '100%', alignSelf: 'center', flexGrow: 1 },
  head: { gap: spacing.md, marginBottom: spacing.xs },
  flex: { flex: 1 },
  muted: { fontSize: font.small, color: colors.muted },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { flex: 1, fontSize: font.body, fontWeight: '800', color: colors.text },
  docs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  status: { fontSize: font.small, fontWeight: '800' },
  ok: { color: colors.green },
  no: { color: colors.danger },
}));
