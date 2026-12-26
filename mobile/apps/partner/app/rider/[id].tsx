// One pickup for the executive: who, where, when, how to pay, and the next step (the website's executive actions:
// check the device, confirm pickup, enter the customer's code for a changed price, enter the partner's code so the
// wallet pays the customer, mark paid, deliver to hub, or report that the pickup failed).
import { useState } from 'react';
import { Image, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { executiveApi, executiveKeys, useExecutiveOrder } from '@fonzkart/api';
import {
  ORDER_STATUS, displayPhone, failureReasonOf, formatInr, imageUrl, normalizeStatus, orderRef, payoutOf, payoutReferenceHelp,
  pendingPaymentConfirmOf, pendingPriceConfirmOf, priceReviewOf, telHref,
} from '@fonzkart/core';
import { Button, Card, ErrorState, Icon3D, InfoRow, Loading, Notice, StatusBadge, TextField, TextPrompt, font, spacing, stageIcon, makeStyles, useColors } from '@fonzkart/ui';
import { customerPhone, dayOf, directionsUrl, paymentDetails, slotOf } from '../../src/orderInfo';

type Prompt = 'fail' | 'decline' | 'paid' | 'anyway' | null;

export default function Pickup() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const order = useExecutiveOrder(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [opening, setOpening] = useState(false);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState('');
  const [payCode, setPayCode] = useState('');
  const [paySent, setPaySent] = useState('');

  if (order.isPending) return <Loading />;
  if (order.isError) return <ErrorState message="Could not load this pickup." onRetry={() => order.refetch()} />;

  const o = order.data;
  const status = normalizeStatus(o.status);
  const review = priceReviewOf(o);
  const pay = paymentDetails(o);
  const payHelp = payoutReferenceHelp(payoutOf(o).method);
  const phone = customerPhone(o);
  // A changed price waiting for the customer's code (sent by email when the check or an approval changed the price).
  const confirm = status === ORDER_STATUS.ASSIGNED ? pendingPriceConfirmOf(o) : null;
  // The partner wallet pays this customer: waiting for the partner's code (sent to their email) before paying.
  const payment = status === ORDER_STATUS.ASSIGNED && !confirm ? pendingPaymentConfirmOf(o) : null;
  const approved = status === ORDER_STATUS.ASSIGNED && review?.decision === 'approved' && !confirm && !payment;

  const act = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      // Reloaded after a refusal too: the order may have moved on (a customer's code now waiting, say), and the
      // screen then shows the step the server expects instead of the button it just refused.
      await client.invalidateQueries({ queryKey: executiveKeys.orders }).catch(() => undefined);
      setBusy(false);
    }
  };

  /** The pickup invoice (issued at pickup): opens the purchase invoice PDF on fonzkart.in. */
  const openInvoice = async () => {
    setOpening(true);
    setError('');
    try {
      const invoice = await executiveApi.invoice(o.id);
      await Linking.openURL(invoice.pdfUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The invoice could not be opened. Try again.');
    } finally {
      setOpening(false);
    }
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={order.isRefetching} onRefresh={() => void order.refetch()} />}>
      <Card title={`Order ${orderRef(o)}`} right={<StatusBadge status={o.status} audience="staff" />}>
        <View style={styles.top}>
          <View style={styles.flex}>
            <Text style={styles.device}>{o.device}</Text>
            <Text style={styles.price}>{formatInr(o.price)}</Text>
          </View>
          <Icon3D name={stageIcon(o.status)} size={104} style={styles.topIcon} />
        </View>
        {status === ORDER_STATUS.PRICE_REVIEW && review?.pickAnyway ? (
          <Notice text={`You asked to pick up anyway at ${formatInr(review.requestedPrice)}${review.requestedPrice !== review.quotedPrice ? ` (quoted ${formatInr(review.quotedPrice)})` : ''}. Waiting for your partner's approval — don't collect the device yet.`} />
        ) : status === ORDER_STATUS.PRICE_REVIEW && review ? (
          <Notice text={`You offered ${formatInr(review.requestedPrice)} (quoted ${formatInr(review.quotedPrice)}). Waiting for approval — don't collect the device yet.`} />
        ) : null}
        {approved ? <Notice tone="success" text={review?.pickAnyway
          ? `Your partner approved picking up anyway at ${formatInr(o.price)}. Pay the customer and confirm the pickup.`
          : `${formatInr(o.price)} approved. Pay the customer and confirm the pickup.`} /> : null}
        {status === ORDER_STATUS.ASSIGNED && review?.decision === 'rejected' && !confirm && !payment ? (
          <Notice tone="error" text={review.pickAnyway
            ? `Your partner did not approve picking up anyway${review.reason ? `: ${review.reason}` : ''}. Don't take the device; check it again.`
            : `The revised price was not approved${review.reason ? `: ${review.reason}` : ''}. Check the device again.`} />
        ) : null}
        {status === ORDER_STATUS.FAILED ? <Notice tone="error" text={`Cancelled: ${failureReasonOf(o) ?? 'no reason given'}`} /> : null}
      </Card>

      <Card title="Customer">
        <InfoRow label="Name" value={o.user?.name} />
        <InfoRow label="Phone" value={phone ? displayPhone(phone) : null} />
        <InfoRow label="Address" value={[o.address, o.pincode].filter(Boolean).join(' – ')} />
        <InfoRow label="When" value={[dayOf(o), slotOf(o)].filter(Boolean).join(' · ')} />
        <View style={styles.buttons}>
          {phone ? <View style={styles.flex}><Button title="Call" variant="secondary" onPress={() => void Linking.openURL(telHref(phone))} /></View> : null}
          <View style={styles.flex}><Button title="Directions" variant="secondary" onPress={() => void Linking.openURL(directionsUrl(o))} /></View>
        </View>
      </Card>

      {confirm ? (
        <Card title="Customer's code">
          <Text style={styles.codePrice}>{formatInr(confirm.price)}</Text>
          <Text style={styles.detail}>
            {confirm.price !== confirm.quotedPrice ? `Quoted ${formatInr(confirm.quotedPrice)}. ` : ''}
            The customer got this price and a code by email{confirm.sentTo ? ` (${confirm.sentTo})` : ''}. If they accept the price,
            ask for the 6-digit code and enter it here. Don't take the device without it.
          </Text>
          {confirm.emailed === false ? <Notice tone="error" text="The email could not be sent. Send the code again." /> : null}
          {sent ? <Notice tone="success" text={sent} /> : null}
          <TextField label="Customer's code" value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad" placeholder="6 digits" />
          {error ? <Notice tone="error" text={error} /> : null}
          <Button title={`Confirm ${formatInr(confirm.price)} and pick up`} loading={busy} disabled={code.length !== 6}
            onPress={() => void act(async () => {
              await executiveApi.confirmPriceCode(o.id, code);
              setCode('');
              setSent('');
            })} />
          <Button title="Send the code again" variant="link" disabled={busy}
            onPress={() => void act(async () => {
              const r = await executiveApi.resendPriceCode(o.id);
              setSent(r.emailed ? `A new code was sent${r.sentTo ? ` to ${r.sentTo}` : ''}. The old one no longer works.` : '');
              if (!r.emailed) throw new Error('The email could not be sent. Try again in a minute.');
            })} />
          <View style={styles.divider} />
          <Text style={styles.subheading}>Customer doesn't accept {formatInr(confirm.price)}?</Text>
          <Text style={styles.detail}>
            Don't take the device. Check it again if something was missed, or cancel the pickup: the device stays with
            the customer and your partner is told why.
          </Text>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Check again" variant="secondary" disabled={busy}
                onPress={() => router.push({ pathname: '/rider/check/[id]', params: { id: o.id } })} />
            </View>
            <View style={styles.flex}>
              <Button title="Cancel pickup" variant="secondary" disabled={busy} onPress={() => setPrompt('decline')} />
            </View>
          </View>
          <View style={styles.divider} />
          <Text style={styles.subheading}>Customer accepts but can't give the code?</Text>
          <Text style={styles.detail}>
            Ask your partner to approve the pickup instead. Don't take the device until it is approved.
          </Text>
          <Button title="Pick anyway: ask your partner" variant="secondary" disabled={busy} onPress={() => setPrompt('anyway')} />
        </Card>
      ) : null}

      {payment ? (
        <Card title="Partner's payment code">
          <Text style={styles.codePrice}>{formatInr(payment.price)}</Text>
          <Text style={styles.detail}>
            Fonzkart pays the customer this amount from your partner's wallet. Your partner got the amount and a code by
            email{payment.sentTo ? ` (${payment.sentTo})` : ''}. Ask your partner for the 6-digit code and enter it here: the
            customer is paid and the pickup is done. Don't take the device without it.
          </Text>
          {payment.emailed === false ? <Notice tone="error" text="The email could not be sent. Send the code again." /> : null}
          {paySent ? <Notice tone="success" text={paySent} /> : null}
          <TextField label="Partner's code" value={payCode} onChangeText={t => setPayCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad" placeholder="6 digits" />
          {error ? <Notice tone="error" text={error} /> : null}
          <Button title={`Pay ${formatInr(payment.price)} and pick up`} loading={busy} disabled={payCode.length !== 6}
            onPress={() => void act(async () => {
              await executiveApi.confirmPaymentCode(o.id, payCode);
              setPayCode('');
              setPaySent('');
            })} />
          <Button title="Send the code again" variant="link" disabled={busy}
            onPress={() => void act(async () => {
              const r = await executiveApi.resendPaymentCode(o.id);
              setPaySent(r.emailed ? `A new code was sent to your partner${r.sentTo ? ` (${r.sentTo})` : ''}. The old one no longer works.` : '');
              if (!r.emailed) throw new Error('The email could not be sent. Try again in a minute.');
            })} />
        </Card>
      ) : null}

      <Card title="Payment to the customer">
        <InfoRow label={pay.paid ? 'Paid' : 'To pay'} value={`${pay.amount} by ${pay.label}`} />
        {pay.lines.map(line => <Text key={line} style={styles.detail} selectable>{line}</Text>)}
        {payment ? <Notice text="Paid from your partner's wallet once you enter their code. You don't pay anything." /> : null}
        {pay.wallet && !pay.paid ? (
          <Notice tone={pay.wallet.status === 'failed' ? 'error' : 'info'} text={pay.wallet.status === 'sending'
            ? `Fonzkart is sending ${pay.amount} to the customer from your partner's wallet. You don't pay anything.`
            : pay.wallet.status === 'due'
              ? `Fonzkart transfers ${pay.amount} to the customer from your partner's wallet. You don't pay anything.`
              : 'The online payment did not go through. Fonzkart will retry it; tell the customer they will be paid shortly.'} />
        ) : null}
        {status === ORDER_STATUS.PICKED_UP || status === ORDER_STATUS.COMPLETED ? (
          <Button title="Invoice (PDF)" variant="secondary" loading={opening} onPress={() => void openInvoice()} />
        ) : null}
      </Card>

      {o.verificationImages.length ? (
        <Card title="Photos">
          <View style={styles.photos}>
            {o.verificationImages.map(src => (
              <Image key={src} source={{ uri: imageUrl(src) ?? undefined }} style={styles.photo} />
            ))}
          </View>
        </Card>
      ) : null}

      {/* With a code box open the message shows in it, next to the code typed. */}
      {error && !confirm && !payment ? <Notice tone="error" text={error} /> : null}
      <View style={styles.actions}>
        {status === ORDER_STATUS.ASSIGNED && !approved && !confirm && !payment ? (
          <Button title="Check the device" onPress={() => router.push({ pathname: '/rider/check/[id]', params: { id: o.id } })} />
        ) : null}
        {approved ? (
          <Button title={`Confirm pickup at ${formatInr(o.price)}`} loading={busy}
            onPress={() => void act(() => executiveApi.setStatus(o.id, 'picked_up'))} />
        ) : null}
        {(status === ORDER_STATUS.PICKED_UP || status === ORDER_STATUS.COMPLETED) && !pay.paid && !pay.wallet ? (
          <Button title={`Mark ${pay.amount} as paid`} loading={busy} onPress={() => setPrompt('paid')} />
        ) : null}
        {status === ORDER_STATUS.PICKED_UP ? (
          <Button title="Delivered to the hub" variant="secondary" loading={busy}
            onPress={() => void act(() => executiveApi.setStatus(o.id, 'completed'))} />
        ) : null}
        {status === ORDER_STATUS.ASSIGNED || status === ORDER_STATUS.PRICE_REVIEW ? (
          <Button title="Could not pick up" variant="link" onPress={() => setPrompt('fail')} />
        ) : null}
      </View>

      <TextPrompt
        visible={prompt === 'anyway'}
        title="Pick up anyway?"
        message={confirm ? `Your partner approves ${formatInr(confirm.price)} without the customer's code, or rejects it. Don't take the device until it is approved.` : undefined}
        label="Why can't the customer give the code?"
        placeholder="e.g. No email on this phone; accepted the price"
        confirmLabel="Ask my partner"
        required
        onClose={() => setPrompt(null)}
        onSubmit={reason => { setPrompt(null); void act(() => executiveApi.pickAnyway(o.id, reason)); }}
      />
      <TextPrompt
        visible={prompt === 'paid'}
        title="Customer paid"
        message={payHelp.message}
        label={payHelp.label}
        required={payHelp.required}
        confirmLabel="Mark paid"
        onClose={() => setPrompt(null)}
        onSubmit={reference => { setPrompt(null); void act(() => executiveApi.markPaid(o.id, reference || undefined)); }}
      />
      <TextPrompt
        visible={prompt === 'fail'}
        title="Could not pick up"
        message="The order is cancelled and your partner is told why."
        label="Reason"
        placeholder="e.g. Customer not reachable"
        confirmLabel="Cancel pickup"
        required
        onClose={() => setPrompt(null)}
        onSubmit={reason => { setPrompt(null); void act(() => executiveApi.setStatus(o.id, 'failed', reason)); }}
      />
      <TextPrompt
        visible={prompt === 'decline'}
        title="Customer doesn't accept the price"
        message="The pickup is cancelled, the device stays with the customer and your partner is told why."
        label="Reason"
        initialText={confirm ? `Customer did not accept ${formatInr(confirm.price)}` : ''}
        confirmLabel="Cancel pickup"
        required
        onClose={() => setPrompt(null)}
        onSubmit={reason => { setPrompt(null); void act(() => executiveApi.setStatus(o.id, 'failed', reason)); }}
      />
    </ScrollView>
  );
}

const useStyles = makeStyles(colors => ({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topIcon: { marginVertical: -8 },
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  device: { fontSize: font.heading, fontWeight: '800', color: colors.navy },
  price: { fontSize: 28, fontWeight: '800', color: colors.green },
  codePrice: { fontSize: 32, fontWeight: '800', color: colors.green },
  subheading: { fontSize: font.body, fontWeight: '800', color: colors.navy },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs },
  buttons: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  flex: { flex: 1 },
  detail: { fontSize: font.body, color: colors.text },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: 96, height: 96, borderRadius: 8, backgroundColor: colors.placeholder },
  actions: { gap: spacing.md },
}));
