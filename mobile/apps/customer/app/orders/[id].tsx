// The customer tracker: the website's trackerSteps() for this order, refreshed every 20 s and when the app comes
// back, so a change made by the executive, partner or admin (in their app or on the website) shows here.
import { useState } from 'react';
import { Alert, Linking, RefreshControl, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { customerOrdersApi, useMyOrder } from '@fonzkart/api';
import {
  ORDER_STATUS, displayPhone, failureReasonOf, formatInr, isFailed, isPickedUpOrLater, normalizeStatus, parseAnswers, payoutOf,
  pendingPriceConfirmOf, priceReviewOf, telHref, trackerSteps,
} from '@fonzkart/core';
import { Icon3D, formatDateTime, makeStyles, stageIcon, useColors } from '@fonzkart/ui';
import {
  Appear, Button, Card, ErrorState, IconBadge, InfoRow, Notice, Page, radii, SkeletonCard, SkeletonScreen, StatusBadge,
  Tracker, type, useDesign,
} from '../../src/design';

export default function OrderTracker() {
  const colors = useColors();
  const d = useDesign();
  const styles = useStyles();
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  const router = useRouter();
  const order = useMyOrder(id);
  const [opening, setOpening] = useState(false);

  /** The sale invoice (issued at pickup): opens its PDF on fonzkart.in in the browser. */
  const openInvoice = async () => {
    setOpening(true);
    try {
      const invoice = await customerOrdersApi.invoice(id);
      await Linking.openURL(invoice.pdfUrl);
    } catch {
      Alert.alert('Invoice', 'Your invoice could not be opened. Check your internet connection and try again.');
    } finally {
      setOpening(false);
    }
  };

  if (order.isPending) {
    return (
      <Page>
        <SkeletonScreen label="Loading your order">
          <SkeletonCard lines={2} tall />
          <SkeletonCard lines={4} />
          <SkeletonCard lines={3} />
        </SkeletonScreen>
      </Page>
    );
  }
  if (order.isError) return <ErrorState message="Could not load this order." error={order.error} onRetry={() => order.refetch()} />;

  const o = order.data;
  const answers = parseAnswers(o.answers);
  const payout = payoutOf(o);
  const review = priceReviewOf(o);
  const failure = isFailed(o.status) ? failureReasonOf(o) : null;
  // A changed price waiting for the customer's code (sent by email): shown until the pickup.
  const confirm = !isFailed(o.status) && !isPickedUpOrLater(o.status) ? pendingPriceConfirmOf(o) : null;
  const slot = answers.isExpress ? 'Express pickup' : typeof answers.scheduledSlot === 'string' ? answers.scheduledSlot : '';
  const day = typeof answers.scheduledDate === 'string' ? formatDateTime(answers.scheduledDate).split(',').slice(0, 1).join('') : '';

  return (
    <Page refreshControl={<RefreshControl refreshing={order.isRefetching} onRefresh={() => void order.refetch()}
      colors={[colors.green]} tintColor={colors.green} />}>
      {placed && normalizeStatus(o.status) === normalizeStatus(ORDER_STATUS.PENDING) ? <Appear><Notice tone="success" text={"Pickup booked! We'll assign an executive shortly."} /></Appear> : null}
      {o.status === 'pending_details' ? (
        <Appear>
          <Notice text="Your pickup is not booked yet. Add your name, address, pickup slot and payout to book it." />
          <Button title="Finish booking" icon="check"
            onPress={() => router.push({ pathname: '/book', params: { orderId: o.id, device: o.device, price: String(o.price), pincode: o.pincode ?? '' } })} />
        </Appear>
      ) : null}

      <Appear index={1}>
        <View style={[styles.summary, { boxShadow: d.shadow.md }]}>
          <View style={styles.top}>
            <Text style={styles.number}>Sell order</Text>
            <StatusBadge status={o.status} />
          </View>
          <View style={styles.hero}>
            <View style={styles.heroText}>
              <Text style={styles.device}>{o.device}</Text>
              <Text style={styles.priceLabel}>Your price</Text>
              <Text style={styles.price}>{formatInr(o.price)}</Text>
            </View>
            <Icon3D name={stageIcon(o.status)} size={124} style={styles.heroArt} />
          </View>
          {review?.decision === 'pending' ? (
            <Notice text={`The executive offered ${formatInr(review.requestedPrice)} after checking the device. Fonzkart is reviewing it.`} />
          ) : null}
          {confirm ? (
            <Notice text={`After the check, the new price is ${formatInr(confirm.price)} (quoted ${formatInr(confirm.quotedPrice)}). The code to accept it is in your email${confirm.sentTo ? ` (${confirm.sentTo})` : ''}. Share it with the executive only if you accept the price.`} />
          ) : null}
          {failure ? <Notice tone="error" text={`Cancelled: ${failure}`} /> : null}
        </View>
      </Appear>

      <Appear index={2}>
        <Card title="Progress" icon="truck">
          <Tracker steps={trackerSteps(o)} />
        </Card>
      </Appear>

      {o.executive ? (
        <Appear index={3}>
          <Card title="Your executive" icon="user">
            <View style={styles.executive}>
              <IconBadge name="profile" size={44} />
              <View style={styles.executiveText}>
                <Text style={styles.value}>{o.executive.name}</Text>
                <Text style={styles.muted}>{displayPhone(o.executive.phone)}</Text>
              </View>
            </View>
            <Button title="Call" variant="secondary" icon="phone" onPress={() => void Linking.openURL(telHref(o.executive!.phone))} />
          </Card>
        </Appear>
      ) : null}

      <Appear index={4}>
        <Card title="Pickup" icon="location">
          <InfoRow icon="location" label="Address" value={o.address || (typeof answers.detectedAddress === 'string' ? answers.detectedAddress : '')} />
          {o.pincode ? <InfoRow icon="box" label="Pincode" value={o.pincode} /> : null}
          {day || slot ? <InfoRow icon="clock" label="When" value={[day, slot].filter(Boolean).join(' · ')} /> : null}
          <InfoRow icon="wallet" label="Payment" value={payout.paid
            ? `${formatInr(payout.amount)} paid by ${payout.methodLabel}${payout.paidAt ? ` on ${formatDateTime(payout.paidAt)}` : ''}`
            : `${payout.methodLabel}`} />
          <InfoRow icon="sparkle" label="Placed" value={formatDateTime(o.date)} />
        </Card>
      </Appear>

      {isPickedUpOrLater(o.status) ? (
        <Appear index={5}>
          <Card title="Invoice" icon="invoice">
            <Text style={styles.muted}>Your sale invoice for this device: the buyer, the price, the payment and the invoice number.</Text>
            <Button title="Download invoice (PDF)" variant="secondary" icon="invoice" loading={opening} onPress={() => void openInvoice()} />
          </Card>
        </Appear>
      ) : null}
    </Page>
  );
}

const useStyles = makeStyles(colors => ({
  summary: { backgroundColor: colors.surface, borderRadius: radii.xl, borderWidth: 1, borderColor: colors.border, padding: 20, gap: 6 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  number: { ...type.small, fontWeight: '700', color: colors.muted },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroText: { flex: 1, gap: 6 },
  heroArt: { marginVertical: -8, marginRight: -8 },
  device: { ...type.title, fontSize: 21, color: colors.navy },
  priceLabel: { ...type.tiny, textTransform: 'uppercase', color: colors.muted, marginTop: 8 },
  price: { fontSize: 36, lineHeight: 42, fontWeight: '800', letterSpacing: -1, color: colors.green },
  executive: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  executiveText: { flex: 1, gap: 2 },
  muted: { ...type.small, color: colors.muted },
  value: { ...type.body, fontWeight: '700', color: colors.text },
}));
