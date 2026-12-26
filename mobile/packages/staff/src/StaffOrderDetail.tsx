// One order for staff (Partner app, Admin app): the website's order details and actions of the admin Orders page,
// offered only when the signed-in role may use them (the server checks again). Everything a partner, RM, zonal head
// or admin changes here shows on the website, in the executive's app and on the customer's tracker.
import { useEffect, useState, type ReactElement } from 'react';
import { Alert, Image, Linking, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { staffOrdersApi, useStaffOrders, type OrderAction } from '@fonzkart/api';
import {
  ORDER_STATUS, displayPhone, failureReasonOf, orderRef, formatInr, imageUrl, isAssignable, isCompleted, isFailed, normalizeStatus,
  parseAnswers, payoutOf, payoutReferenceHelp, pendingPaymentConfirmOf, pendingPriceConfirmOf, priceReviewOf, telHref, trackerSteps,
} from '@fonzkart/core';
import { Button, Card, EmptyState, ErrorState, Icon3D, InfoRow, ListPicker, Loading, Notice, StatusBadge, TextPrompt, Tracker, font, formatDateTime, spacing, stageIcon, makeStyles, useColors } from '@fonzkart/ui';

type Prompt = 'approveOther' | 'reject' | 'fail' | 'paid' | null;

export function StaffOrderDetail({ orderId, onDeleted }: { orderId: string; onDeleted?: () => void }) {
  const styles = useStyles();
  const client = useQueryClient();
  const page = useStaffOrders(true);
  const [picker, setPicker] = useState<'rider' | 'partner' | null>(null);
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [invoice, setInvoice] = useState<'partner' | 'customer' | null>(null);

  // "Executive assigned" has done its job after a few seconds: the order moves on while this page stays open.
  useEffect(() => {
    if (message?.tone !== 'success') return;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  if (page.isPending) return <Loading />;
  if (page.isError) return <ErrorState onRetry={() => page.refetch()} />;
  const o = page.data.orders.find(x => x.id === orderId);
  if (!o) return <EmptyState message="This order is no longer in your list (it may have been moved to another partner or deleted)." />;

  const { permissions: can, riders, partners } = page.data;
  const status = normalizeStatus(o.status);
  const review = priceReviewOf(o);
  const priceConfirm = status === ORDER_STATUS.ASSIGNED ? pendingPriceConfirmOf(o) : null;
  const paymentConfirm = status === ORDER_STATUS.ASSIGNED && !priceConfirm ? pendingPaymentConfirmOf(o) : null;
  const payout = payoutOf(o);
  const payHelp = payoutReferenceHelp(payout.method);
  const answers = parseAnswers(o.answers);
  const riderAnswers = parseAnswers(o.riderAnswers);
  const executive = riders.find(r => r.id === o.riderId);
  const partner = partners.find(p => p.id === o.partnerId);
  const phone = (typeof answers.phone === 'string' && answers.phone) || o.user?.phone || null;
  // A partner sees only themselves among the partners: the order's partner is the signed-in partner.
  const partnerIsMe = page.data.role === 'PARTNER' && !!partner;
  // A test order booked from the partner's own account shows the same person as customer and partner.
  const bookedByPartner = !!o.partnerId && o.userId === o.partnerId;

  const run = async (label: string, task: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
      setMessage({ tone: 'success', text: label });
      await client.invalidateQueries({ queryKey: ['staff'] });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
    } finally {
      setBusy(false);
    }
  };
  const act = (label: string, action: OrderAction) => run(label, () => staffOrdersApi.act(o.id, action));

  /** The pickup invoice (issued at pickup, or now for older orders): opens the PDF on fonzkart.in. */
  const openInvoice = async (copy: 'partner' | 'customer') => {
    setInvoice(copy);
    setMessage(null);
    try {
      const found = await staffOrdersApi.invoice(o.id);
      await Linking.openURL(copy === 'customer' && found.customerPdfUrl ? found.customerPdfUrl : found.pdfUrl);
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'The invoice could not be opened. Try again.' });
    } finally {
      setInvoice(null);
    }
  };
  const pickedUp = status === ORDER_STATUS.PICKED_UP || isCompleted(status);
  // An order offered to every partner in its pincode: the first partner to accept gets it.
  const open = page.data.role === 'PARTNER' && !o.partnerId && isAssignable(status);

  const confirmDelete = () => {
    const go = () => void run('Order deleted.', async () => {
      await staffOrdersApi.remove(o.id);
      onDeleted?.();
    });
    const text = `Delete order ${orderRef(o)}? This cannot be undone.`;
    if (Platform.OS === 'web') {
      if ((globalThis as { confirm?: (t: string) => boolean }).confirm?.(text)) go();
    } else {
      Alert.alert('Delete order', text, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
    }
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={page.isRefetching} onRefresh={() => void page.refetch()} />}>
      <Card title={`Order ${orderRef(o)}`} right={<StatusBadge status={o.status} audience="staff" />}>
        <View style={styles.top}>
          <View style={styles.topText}>
            <Text style={styles.device}>{o.device}</Text>
            <Text style={styles.price}>{formatInr(o.price)}</Text>
          </View>
          <Icon3D name={stageIcon(o.status)} size={96} style={styles.topIcon} />
        </View>
        {status === ORDER_STATUS.PRICE_REVIEW && review?.pickAnyway ? (
          // The executive asks to pick up although something does not match: what the app found and their reason.
          <Notice text={`The executive asks to pick up anyway at ${formatInr(review.requestedPrice)}`
            + (review.requestedPrice !== review.quotedPrice ? ` (quoted ${formatInr(review.quotedPrice)})` : '') + '.'
            + (review.issues?.length ? ` What doesn't match: ${review.issues.join(' ')}` : '')
            + (review.note ? ` Their reason: "${review.note}".` : '')
            + (review.skipCustomerCode ? ' Approving lets them pick up without the customer\'s code.' : '')
            + ' Check the photos and the IMEI or serial number below.'} />
        ) : status === ORDER_STATUS.PRICE_REVIEW && review ? (
          <Notice text={`The executive offers ${formatInr(review.requestedPrice)} instead of ${formatInr(review.quotedPrice)}.`
            + (typeof review.systemPrice === 'number' && review.systemPrice !== review.requestedPrice
              ? ` The system's price for the checked answers is ${formatInr(review.systemPrice)}.` : '')} />
        ) : null}
        {priceConfirm ? (
          <Notice text={`Waiting for the customer's code: ${formatInr(priceConfirm.price)} (quoted ${formatInr(priceConfirm.quotedPrice)}) was emailed to the customer${priceConfirm.sentTo ? ` (${priceConfirm.sentTo})` : ''}. The executive enters the code to pick the device up.`} />
        ) : null}
        {paymentConfirm ? (
          <Notice text={page.data.role === 'PARTNER'
            ? `The executive is paying the customer ${formatInr(paymentConfirm.price)} from your wallet. The code is in your email${paymentConfirm.sentTo ? ` (${paymentConfirm.sentTo})` : ''}: share it with your executive to approve the payment.`
            : `Waiting for the partner's code: ${formatInr(paymentConfirm.price)} from the partner's wallet. The partner got the code by email${paymentConfirm.sentTo ? ` (${paymentConfirm.sentTo})` : ''} and shares it with the executive.`} />
        ) : null}
        {isFailed(status) ? <Notice tone="error" text={`Failed: ${failureReasonOf(o) ?? 'no reason given'}`} /> : null}
        <Text style={styles.muted}>Placed {formatDateTime(o.date)}{o.pincode ? ` · ${o.pincode}` : ''}</Text>
        {open ? <Notice text="Open order: other partners in this pincode can see it too. Accept it to make it yours, then assign an executive." /> : null}
      </Card>

      {message ? <Notice tone={message.tone} text={message.text} /> : null}
      {actions()}

      <Card title="Progress">
        <Tracker steps={trackerSteps({ ...o, executive: executive ? { name: executive.name } : null })} />
        <View style={styles.people}>
          <Person label="Partner" name={partnerIsMe ? 'You' : partner?.name ?? (o.partnerId ? 'Another partner' : null)} empty="Not yet" />
          <Person label="Executive" name={executive?.name ?? (o.riderId ? 'Another team' : null)} empty="Not yet" />
        </View>
      </Card>

      <Card title="Customer">
        <InfoRow label="Name" value={o.user?.name} />
        <InfoRow label="Phone" value={phone ? displayPhone(phone) : null} />
        <InfoRow label="Email" value={o.user?.email} />
        <InfoRow label="Address" value={o.address} />
        {bookedByPartner ? <Text style={styles.muted}>Booked from the partner's own account, so the partner below has the same name.</Text> : null}
        {phone ? <Button title="Call customer" variant="secondary" onPress={() => void Linking.openURL(telHref(phone))} /> : null}
      </Card>

      <Card title="Assignment">
        <InfoRow label="Partner" value={partnerIsMe ? `You (${partner!.name})`
          : partner ? [partner.name, partner.phone ? displayPhone(partner.phone) : null].filter(Boolean).join(' · ')
          : o.partnerId ? '(another partner)' : 'Not routed yet'} />
        <InfoRow label="Executive" value={executive ? `${executive.name} · ${displayPhone(executive.phone)}` : o.riderId ? '(another team)' : 'None yet'} />
        <InfoRow label="Hub" value={o.hubStatus === 'handed_over' ? `Received${o.hubReceivedBy ? ` by ${o.hubReceivedBy}` : ''}` : isCompleted(status) ? 'Waiting for receipt' : '—'} />
      </Card>

      <Card title="Payment">
        <InfoRow label={payout.paid ? 'Paid' : 'Due'} value={`${formatInr(payout.amount)} by ${payout.methodLabel}`} />
        {payout.paid ? <InfoRow label="Paid by / reference" value={[payout.paidBy, payout.reference].filter(Boolean).join(' · ')} /> : null}
        {payout.method === 'upi' && typeof answers.upiId === 'string' ? <InfoRow label="UPI ID" value={answers.upiId} /> : null}
        {payout.method === 'bank_transfer' ? (
          <InfoRow label="Bank" value={[answers.bankAccountName, answers.bankAccount, answers.bankIfsc].filter(v => typeof v === 'string').join(' · ')} />
        ) : null}
        {payout.wallet ? (
          <InfoRow label="Partner wallet" value={payout.wallet.status === 'paid' ? 'Paid from the partner wallet'
            : payout.wallet.status === 'sending' ? 'Being sent by RazorpayX'
            : payout.wallet.status === 'due' ? 'Fonzkart transfers it (Wallets → Payouts)'
            : `Failed${payout.wallet.failureReason ? `: ${payout.wallet.failureReason}` : ''} (Wallets → Payouts)`} />
        ) : null}
        {pickedUp ? (
          <>
            <Button title="Purchase invoice (PDF)" variant="secondary" loading={invoice === 'partner'} disabled={!!invoice}
              onPress={() => void openInvoice('partner')} />
            {can.manage ? (
              <Button title="Customer's copy (sale invoice)" variant="link" loading={invoice === 'customer'} disabled={!!invoice}
                onPress={() => void openInvoice('customer')} />
            ) : null}
          </>
        ) : null}
      </Card>

      {o.riderAnswers || o.verificationImages.length ? (
        <Card title="Executive's check">
          {typeof riderAnswers.notes === 'string' && riderAnswers.notes ? <InfoRow label="Notes" value={riderAnswers.notes} /> : null}
          {typeof riderAnswers.imei === 'string' && riderAnswers.imei ? <InfoRow label="IMEI" value={[riderAnswers.imei, riderAnswers.imei2].filter(Boolean).join(' / ')} /> : null}
          {typeof riderAnswers.serial === 'string' && riderAnswers.serial ? <InfoRow label="Serial number" value={riderAnswers.serial} /> : null}
          {typeof riderAnswers.batteryCycles === 'number' ? <InfoRow label="Battery charge cycles" value={String(riderAnswers.batteryCycles)} /> : null}
          {o.offeredPrice !== null ? <InfoRow label="Offered price" value={formatInr(o.offeredPrice)} /> : null}
          <View style={styles.photos}>
            {o.verificationImages.map(src => <Image key={src} source={{ uri: imageUrl(src) ?? undefined }} style={styles.photo} />)}
          </View>
        </Card>
      ) : null}

      <ListPicker
        visible={picker === 'rider'}
        title="Assign a field executive"
        items={riders}
        keyOf={r => r.id}
        labelOf={r => r.name}
        detailOf={r => [displayPhone(r.phone), r.partner?.name, r.status].filter(Boolean).join(' · ')}
        onClose={() => setPicker(null)}
        onPick={r => { setPicker(null); void run(`${r.name} assigned.`, () => staffOrdersApi.assignRider(o.id, r.id)); }}
      />
      <ListPicker
        visible={picker === 'partner'}
        title="Route to a partner"
        items={partners.filter(p => p.routable)}
        keyOf={p => p.id}
        labelOf={p => p.name}
        detailOf={p => (p.pincodes.length ? `Pincodes ${p.pincodes.join(', ')}` : 'No pincodes')}
        onClose={() => setPicker(null)}
        onPick={p => { setPicker(null); void run(`Routed to ${p.name}.`, () => staffOrdersApi.assignPartner(o.id, p.id)); }}
      />
      <TextPrompt visible={prompt === 'approveOther'} title="Approve at another price" label="Price (₹)" keyboardType="number-pad"
        confirmLabel="Approve" required onClose={() => setPrompt(null)}
        onSubmit={value => { setPrompt(null); void act(`Approved at ₹${value}.`, { action: 'approve_verification', overridePrice: value }); }} />
      <TextPrompt visible={prompt === 'reject'} title={review?.pickAnyway ? 'Don\'t pick up' : 'Reject the revised price'}
        message={review?.pickAnyway ? 'The executive leaves the device and checks it again.' : 'The executive checks the device again.'} label="Reason"
        confirmLabel="Reject" onClose={() => setPrompt(null)}
        onSubmit={reason => { setPrompt(null); void act(review?.pickAnyway ? 'Pickup not approved.' : 'Revised price rejected.', { action: 'reject_verification', reason }); }} />
      <TextPrompt visible={prompt === 'fail'} title="Mark as failed" label="Reason" confirmLabel="Mark failed" required onClose={() => setPrompt(null)}
        onSubmit={reason => { setPrompt(null); void act('Marked as failed.', { action: 'fail_order', reason }); }} />
      <TextPrompt visible={prompt === 'paid'} title="Customer paid" message={payHelp.message}
        label={payHelp.label} required={payHelp.required} confirmLabel="Mark paid" onClose={() => setPrompt(null)}
        onSubmit={reference => { setPrompt(null); void act('Payment recorded.', { action: 'mark_payout_paid', reference }); }} />
    </ScrollView>
  );

  function actions() {
    const buttons: ReactElement[] = [];
    if (status === ORDER_STATUS.PRICE_REVIEW && can.approvePrice) {
      const offered = review?.requestedPrice ?? o!.offeredPrice ?? o!.price;
      buttons.push(<Button key="approve" title={review?.pickAnyway ? `Approve pickup at ${formatInr(offered)}` : `Approve ${formatInr(offered)}`} loading={busy}
        onPress={() => void act(`Approved at ${formatInr(offered)}.`, { action: 'approve_verification' })} />);
      buttons.push(<Button key="other" title="Approve at another price" variant="secondary" onPress={() => setPrompt('approveOther')} />);
      buttons.push(<Button key="reject" title="Reject" variant="secondary" onPress={() => setPrompt('reject')} />);
    }
    if (open) {
      buttons.push(<Button key="accept" title="Accept order" loading={busy}
        onPress={() => void run('Order accepted. Now assign an executive.', () => staffOrdersApi.accept(o!.id))} />);
    } else if (isAssignable(status) && can.assignRider) {
      buttons.push(<Button key="rider" title={o!.riderId ? 'Change executive' : 'Assign executive'} loading={busy} onPress={() => setPicker('rider')} />);
    }
    if (isAssignable(status) && can.assignPartner) {
      buttons.push(<Button key="partner" title={o!.partnerId ? 'Re-route to another partner' : 'Route to a partner'} variant="secondary" onPress={() => setPicker('partner')} />);
    }
    if (can.manage && isCompleted(status)) {
      buttons.push(o!.hubStatus === 'handed_over'
        ? <Button key="hub" title="Undo hub receipt" variant="secondary" loading={busy} onPress={() => void act('Hub receipt undone.', { action: 'update_hub_status', hubStatus: 'pending' })} />
        : <Button key="hub" title="Received at hub" loading={busy} onPress={() => void act('Received at the hub.', { action: 'update_hub_status', hubStatus: 'handed_over' })} />);
    }
    // Orders the partner wallet pays are finished in Wallets → Payouts, not here.
    if (can.manage && (status === ORDER_STATUS.PICKED_UP || isCompleted(status)) && !payout.paid && !payout.wallet) {
      buttons.push(<Button key="paid" title={`Mark ${formatInr(payout.amount)} paid`} variant="secondary" onPress={() => setPrompt('paid')} />);
    }
    if (can.manage && isFailed(status)) {
      buttons.push(<Button key="restore" title="Restore order" variant="secondary" loading={busy} onPress={() => void act('Order restored.', { action: 'restore_order' })} />);
    }
    if (can.manage && !isFailed(status) && !isCompleted(status)) {
      buttons.push(<Button key="fail" title="Mark as failed" variant="link" onPress={() => setPrompt('fail')} />);
    }
    if (can.delete) buttons.push(<Button key="delete" title="Delete order" variant="link" onPress={confirmDelete} />);
    return buttons.length ? <View style={styles.actions}>{buttons}</View> : null;
  }
}

/** Who has the order, under its progress: a round initial, the role and the name (or what is still missing). */
function Person({ label, name, empty }: { label: string; name: string | null | undefined; empty: string }) {
  const styles = useStyles();
  return (
    <View style={styles.person} accessible accessibilityLabel={`${label}: ${name ?? empty}`}>
      <View style={[styles.avatar, !name && styles.avatarEmpty]}>
        <Text style={[styles.avatarText, !name && styles.avatarTextEmpty]}>{name ? name.trim().charAt(0).toUpperCase() : "?"}</Text>
      </View>
      <View style={styles.personText}>
        <Text style={styles.personLabel}>{label}</Text>
        <Text style={[styles.personName, !name && styles.personEmpty]} numberOfLines={1}>{name ?? empty}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, gap: 2 },
  topIcon: { marginVertical: -8 },
  device: { fontSize: font.heading, fontWeight: '800', color: colors.navy },
  price: { fontSize: 28, fontWeight: '800', color: colors.green },
  muted: { fontSize: font.small, color: colors.muted },
  actions: { gap: spacing.sm },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: 88, height: 88, borderRadius: 8, backgroundColor: colors.placeholder },
  people: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  person: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.background, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: spacing.sm + 2 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.greenTint, alignItems: "center", justifyContent: "center" },
  avatarEmpty: { backgroundColor: colors.placeholder },
  avatarText: { fontSize: font.body, fontWeight: "800", color: colors.greenDark },
  avatarTextEmpty: { color: colors.muted },
  personText: { flex: 1, minWidth: 0 },
  personLabel: { fontSize: font.tiny, fontWeight: "700", color: colors.muted, textTransform: "uppercase", letterSpacing: 0.6 },
  personName: { fontSize: font.small + 1, fontWeight: "700", color: colors.text },
  personEmpty: { color: colors.muted, fontWeight: "600" },
}));
