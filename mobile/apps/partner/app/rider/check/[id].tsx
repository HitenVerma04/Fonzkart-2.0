// The executive's device check at pickup (the website's VerificationModal): the customer's answers re-checked with the
// same questionnaire, photos, IMEI (a serial number for laptops and other devices, plus a laptop's battery charge
// cycles), and the price the server gives for the checked answers. Without the original GST bill the device age counts
// as out of warranty here (withBillRule), so its warranty value comes off the quote. The quoted price stands: picked
// up. The system's price for the checked answers: no approval; the customer accepts it with the code from their email.
// A price the executive typed: the partner's or Fonzkart's approval first, then the customer's code.
// A full IMEI is checked against the order's phone (ImeiResult): another model gives a warning with its name.
// The IMEI for anything with cellular (every phone, a tablet or watch with a SIM); the serial number otherwise.
// The IMEI or serial number must be whole before a pickup is confirmed (the server checks it too).
// Pick anyway: when something does not match (another phone's IMEI, an IMEI or serial number that will not pass), the
// number can't be read (a phone that won't start) or something else is wrong, the executive can still ask to take the
// device; it waits for the partner's approval.
import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';
import { executiveApi, executiveKeys, uploadImage, useExecutiveOrder, useImeiCheck, usePriceSheet, useQuestionnaire, useQuote } from '@fonzkart/api';
import {
  batteryCycleBand, cleanSerial, deviceIdKind, formatInr, imageUrl, imeiProblem, parseAnswers, requiredGroups, priceFromSheet, serialProblem,
  splitDevice, stepsForDevice, withBatteryHealth, withBillRule, type Answers,
} from '@fonzkart/core';
import { Button, Card, EmptyState, ErrorState, Loading, Notice, QuestionStepView, TextField, TextPrompt, font, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';
import { ImeiScanner } from '../../../src/ImeiScanner';

const MAX_PHOTOS = 6;
/** A pickup needs at least this many photos of the device (the website check asks for them too). */
const MIN_PHOTOS = 2;

export default function DeviceCheck() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const order = useExecutiveOrder(id);
  const questionnaire = useQuestionnaire();
  const device = order.data ? splitDevice(order.data.device) : null;
  const [answers, setAnswers] = useState<Answers | null>(null);
  const current = answers ?? (order.data ? (parseAnswers(order.data.answers) as Answers) : undefined);
  // Priced as at pickup: no original GST bill, no warranty value.
  const checked = useMemo(() => (current ? withBillRule(current) : undefined), [current]);
  const quote = useQuote(device?.model, device?.variant, checked);
  // The same price at once from the device's price sheet while the server's price for the new answers is on its way.
  const sheet = usePriceSheet(device?.model, device?.variant);
  const category = quote.data?.category ?? sheet.data?.category;
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [imei, setImei] = useState('');
  const [imei2, setImei2] = useState('');
  const [scanning, setScanning] = useState<'imei' | 'imei2' | null>(null);
  const [serial, setSerial] = useState('');
  const [cycles, setCycles] = useState('');
  const [notes, setNotes] = useState('');
  const [offer, setOffer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** What the IMEI checks found wrong, per field (null: nothing). */
  const [imeiIssues, setImeiIssues] = useState<{ imei: string | null; imei2: string | null }>({ imei: null, imei2: null });
  const [asking, setAsking] = useState(false);
  const [declining, setDeclining] = useState(false);

  const steps = useMemo(
    () => (questionnaire.data && device && category ? stepsForDevice(questionnaire.data, category, device.model) : []),
    [questionnaire.data, device, category],
  );

  // An order booked under another battery rule gets its battery answer in this check's form (an iPhone's "Battery"
  // tick becomes battery health below 85%; an Android phone's battery health becomes "Battery" or nothing), shown here
  // so the executive can correct it.
  useEffect(() => {
    if (!order.data || !steps.length) return;
    const fromOrder = parseAnswers(order.data.answers) as Answers;
    setAnswers(prev => {
      const base = prev ?? fromOrder;
      const fitted = withBatteryHealth(steps, base);
      return fitted === base ? prev : fitted;
    });
  }, [order.data, steps]);

  if (order.isPending || questionnaire.isPending) return <Loading />;
  if (order.isError || questionnaire.isError) return <ErrorState onRetry={() => { void order.refetch(); void questionnaire.refetch(); }} />;
  if (!device) return <EmptyState message="This device can't be checked in the app. Use the website." />;

  const o = order.data;
  const instant = sheet.data && checked ? priceFromSheet(sheet.data, checked).price : undefined;
  // What the missing GST bill takes off: the warranty value of the age given.
  const warrantyOff = sheet.data && current && checked !== current
    ? priceFromSheet(sheet.data, current).price - priceFromSheet(sheet.data, checked!).price : 0;
  const computed = quote.data?.price ?? instant;
  const offered = offer !== null ? Number(offer.replace(/\D/g, '')) : computed;
  const set = (key: string, value: Answers[string]) => setAnswers(prev => ({ ...(prev ?? (parseAnswers(o.answers) as Answers)), [key]: value }));

  const addPhoto = async (fromCamera: boolean) => {
    setError('');
    const permission = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Allow camera access in settings to take photos.');
      return;
    }
    const options = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.6 };
    const result = fromCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setUploading(true);
    try {
      const url = await uploadImage({ uri: asset.uri, name: asset.fileName ?? `photo-${Date.now()}.jpg`, type: asset.mimeType ?? 'image/jpeg' });
      setPhotos(prev => [...prev, url]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The photo could not be uploaded.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async (declined: boolean, pickAnyway?: { reason: string; issues: string[] }, whyDeclined?: string) => {
    setBusy(true);
    setError('');
    try {
      await executiveApi.submitVerification(o.id, {
        status: declined ? 'failed' : undefined,
        offeredPrice: offered ?? o.price,
        verificationImages: photos,
        riderAnswers: {
          notes: whyDeclined ? whyDeclined + (notes.trim() ? ` (${notes.trim()})` : '') : notes, imei, imei2, ...(serial ? { serial } : {}), ...(cycles ? { batteryCycles: Number(cycles) } : {}),
          verifiedAt: new Date().toISOString(), answers: current,
        },
        ...(pickAnyway ? { pickAnyway } : {}),
      });
      await client.invalidateQueries({ queryKey: executiveKeys.orders });
      // Back to the pickup: it now shows the next step (pay and deliver, or wait for the price approval).
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the check. Try again.');
    } finally {
      setBusy(false);
    }
  };

  // What confirming does with this price:
  // - the quote: the device is picked up;
  // - the system's price for the checked answers (the check changed it): no approval, the customer gets the price and a
  //   code by email, and the code entered on the pickup screen completes the pickup;
  // - any other price (the executive changed the system's price): approval first, then the customer's code.
  const kind: 'quote' | 'system' | 'manual' = offered === o.price ? 'quote'
    : typeof computed === 'number' && offered === computed ? 'system' : 'manual';
  // An iPhone's battery health (below or above 85%) must be chosen before the pickup is confirmed.
  const healthOpen = steps.find(step => requiredGroups(step.options).some(group => {
    const list = current?.[step.id];
    return !group.some(id => Array.isArray(list) && list.includes(id));
  }));
  // The IMEI for anything with cellular (phones; a tablet or watch "WiFi + Cellular", "GPS + Cellular", "5G", "LTE");
  // the serial number on the label for Wi-Fi-only devices, laptops and the rest.
  const bySerial = deviceIdKind(category, o.device) === 'serial';
  const laptop = category === 'laptop';
  const phone = !category || category === 'smartphone' || category === 'mobile';
  const watch = category === 'watch' || category === 'smartwatch';
  // What does not match: picking up then needs the partner's approval (Pick anyway).
  const serialIssue = bySerial ? serialProblem(serial, { required: false }) : null;
  const issues = bySerial
    ? (serialIssue ? [`Serial number: ${serialIssue}`] : [])
    : [imeiIssues.imei, imeiIssues.imei2].filter((i): i is string => !!i);
  // The number that is still missing or only part-typed: what the executive reads, and what the partner is told when the
  // executive asks to pick up anyway.
  const missing = (label: string, value: string, digits: string) => ({ ask: value ? `${label}: ${digits}` : digits,
    tell: value ? `${label}: only ${value.length} of 15 digits entered.` : `${label}: could not be read.` });
  const gap = bySerial
    ? (serial ? null : missing('Serial number', '', serialProblem(serial)!))
    : imei.length < 15 ? missing('IMEI 1', imei, imeiProblem(imei)!)
    : imei2 && imei2.length < 15 ? missing('IMEI 2', imei2, imeiProblem(imei2)!) : null;
  const askIssues = gap ? [...issues, gap.tell] : issues;
  const ready = !uploading && photos.length >= MIN_PHOTOS && !healthOpen && typeof offered === 'number' && !Number.isNaN(offered);
  // The cycle count read off the laptop picks the "Battery Charge Cycles" answer, so the price follows it.
  const onCycles = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 5);
    setCycles(digits);
    if (digits) set('battery_cycles', batteryCycleBand(Number(digits)));
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Card title={o.device}>
        <Text style={styles.muted}>Quoted to the customer: {formatInr(o.price)}</Text>
        <Text style={styles.muted}>Go through the customer's answers with the device in hand and correct what differs.</Text>
      </Card>

      {steps.map(step => (
        <Card key={step.id}>
          <QuestionStepView step={step} answers={current ?? {}} onChange={set} />
        </Card>
      ))}

      <Card title={`Photos (${photos.length}/${MAX_PHOTOS})`}>
        <View style={styles.photos}>
          {photos.map(src => (
            <Pressable key={src} onLongPress={() => setPhotos(prev => prev.filter(p => p !== src))} accessibilityLabel="Photo; long-press to remove">
              <Image source={{ uri: imageUrl(src) ?? undefined }} style={styles.photo} />
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <View style={styles.flex}><Button title="Take photo" variant="secondary" loading={uploading} disabled={photos.length >= MAX_PHOTOS} onPress={() => void addPhoto(true)} /></View>
          <View style={styles.flex}><Button title="From gallery" variant="secondary" disabled={uploading || photos.length >= MAX_PHOTOS} onPress={() => void addPhoto(false)} /></View>
        </View>
        <Text style={styles.muted}>At least {MIN_PHOTOS} photos: front, back, screen on, and any damage. Long-press a photo to remove it.</Text>
        {photos.length < MIN_PHOTOS ? (
          <Notice text={`Add ${MIN_PHOTOS - photos.length} more photo${MIN_PHOTOS - photos.length === 1 ? "" : "s"} to confirm the pickup.`} />
        ) : null}
      </Card>

      {bySerial ? (
        <Card title={laptop ? 'Serial number and battery' : 'Serial number'}>
          <TextField label="Serial number" value={serial} onChangeText={t => setSerial(cleanSerial(t))} autoCapitalize="characters"
            autoCorrect={false} error={serialProblem(serial, { required: false })}
            hint={laptop
              ? 'On the label under the laptop. Mac: Apple menu > About This Mac. Windows: Settings > System > About.'
              : 'On the label on the device or its box.'} />
          {laptop ? (
            <TextField label="Battery charge cycles" value={cycles} onChangeText={onCycles} keyboardType="number-pad"
              hint={'Mac: Apple menu > About This Mac > More Info > System Report > Power > Cycle Count. Windows: run "powercfg /batteryreport" and open the report. This sets the battery answer above.'} />
          ) : null}
        </Card>
      ) : (
        <Card title="IMEI">
          {!phone ? <Text style={styles.muted}>This {watch ? 'watch' : 'device'} has cellular, so it is checked by its IMEI.</Text> : null}
          <TextField label="IMEI 1" value={imei} onChangeText={t => setImei(t.replace(/\D/g, '').slice(0, 15))} keyboardType="number-pad"
            hint={phone ? 'Dial *#06# on the phone, or scan the box label.'
              : watch ? 'On the paired phone: Watch app > General > About (Apple Watch), or Galaxy Wearable > Watch settings > About watch. Or scan the box label.'
              : 'Settings > General > About (iPad), or Settings > About tablet > Status. Or scan the box label.'} />
          <ImeiResult orderId={id} imei={imei} label="IMEI 1" onIssue={issue => setImeiIssues(prev => prev.imei === issue ? prev : { ...prev, imei: issue })} />
          <Button title="Scan IMEI 1" variant="link" onPress={() => setScanning('imei')} />
          <TextField label={phone ? 'IMEI 2 (dual SIM)' : 'IMEI 2 (if it has one)'} value={imei2} onChangeText={t => setImei2(t.replace(/\D/g, '').slice(0, 15))} keyboardType="number-pad" />
          <ImeiResult orderId={id} imei={imei2} label="IMEI 2" onIssue={issue => setImeiIssues(prev => prev.imei2 === issue ? prev : { ...prev, imei2: issue })} />
          <Button title="Scan IMEI 2" variant="link" onPress={() => setScanning('imei2')} />
        </Card>
      )}

      <Card title="Price">
        {quote.isPending && instant === undefined ? <Loading label="Calculating…" /> : null}
        {typeof computed === 'number' ? <Text style={styles.muted}>Price for the checked answers: {formatInr(computed)}</Text> : null}
        {warrantyOff > 0 ? (
          <Notice text={`No original GST bill: the warranty value of ${formatInr(warrantyOff)} comes off. Tell the customer the warranty counts only with the original GST bill, as the question they answered says.`} />
        ) : null}
        <TextField label="Your offer (₹)" value={offer ?? (computed !== undefined ? String(computed) : '')}
          onChangeText={setOffer} keyboardType="number-pad" />
        {kind === 'quote' ? (
          <Notice tone="success" text="Same as the quote: confirming picks the device up. Pay the customer next." />
        ) : kind === 'system' ? (
          <Notice tone="success" text={`The check changed the price from ${formatInr(o.price)} to ${formatInr(offered!)}. No approval needed: the customer gets this price and a code by email. Enter the code to complete the pickup.`} />
        ) : (
          <Notice text={typeof computed === 'number'
            ? `You changed the system's price for the checked answers (${formatInr(computed)}) to ${formatInr(offered!)}. It goes to your partner for approval; don't take the device until it is approved.`
            : `${formatInr(offered!)} differs from the quote. It goes to your partner for approval; don't take the device until it is approved.`} />
        )}
        {kind === 'manual' && typeof computed === 'number' ? (
          <Button title={`Use the system's price (${formatInr(computed)})`} variant="link" onPress={() => setOffer(null)} />
        ) : null}
        <TextField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="What you found" />
      </Card>

      {healthOpen ? <Notice text={`Choose the battery health (below or above 85%) under ${healthOpen.title} to confirm the pickup.`} /> : null}
      {issues.length ? (
        <Notice tone="error" text={`Something doesn't match: ${issues.join(' ')} Don't take the device yet. Check it again, or pick it up anyway once your partner approves.`} />
      ) : null}
      {gap && !issues.length ? (
        <Notice text={`${gap.ask} The pickup can't be confirmed without it. Can't read it? Ask your partner with "Pick anyway".`} />
      ) : null}
      {error ? <Notice tone="error" text={error} /> : null}
      {issues.length ? (
        <Button title="Pick anyway: ask your partner" loading={busy} disabled={!ready} onPress={() => setAsking(true)} />
      ) : (
        <Button title={kind === 'quote' ? 'Confirm pickup' : kind === 'system' ? `Send ${formatInr(offered!)} to the customer` : 'Send revised price for approval'}
          loading={busy}
          disabled={!ready || !!gap}
          onPress={() => void submit(false)} />
      )}
      {!issues.length ? (
        <Button title="Something else wrong? Pick anyway: ask your partner" variant="link" disabled={busy || !ready} onPress={() => setAsking(true)} />
      ) : null}
      <Button title="Customer declined / device not accepted" variant="link" disabled={busy} onPress={() => setDeclining(true)} />

      <TextPrompt
        visible={declining}
        title="End this pickup?"
        message="The order is cancelled, and the customer and your partner see why."
        label="Reason"
        placeholder="e.g. The customer changed their mind"
        confirmLabel="End pickup"
        required
        onClose={() => setDeclining(false)}
        onSubmit={reason => { setDeclining(false); void submit(true, undefined, reason); }}
      />

      <TextPrompt
        visible={asking}
        title="Pick up anyway?"
        message={`Your partner sees ${askIssues.length ? 'what doesn\'t match, ' : ''}your photos and your reason, and approves or rejects it. Don't take the device until it is approved.${typeof offered === 'number' && offered !== o.price ? ` The price asked: ${formatInr(offered)} (quoted ${formatInr(o.price)}).` : ''}`}
        label="Why pick it up anyway?"
        placeholder={issues.length ? 'e.g. The customer replaced the phone\'s board; bill matches' : 'e.g. Box missing, customer still wants to sell'}
        confirmLabel="Ask my partner"
        required
        onClose={() => setAsking(false)}
        onSubmit={reason => { setAsking(false); void submit(false, { reason, issues: askIssues }); }}
      />

      <ImeiScanner
        visible={scanning !== null}
        onClose={() => setScanning(null)}
        onScanned={code => {
          if (scanning === 'imei2') setImei2(code);
          else setImei(code);
          setScanning(null);
        }}
      />
    </ScrollView>
  );
}

/**
 * Under an IMEI field: whether the IMEI is valid and belongs to the phone on the order. Another model pops up a warning
 * once, with the model the IMEI is registered to. Either problem goes up as an issue (onIssue): the pickup then needs
 * the partner's approval (Pick anyway).
 */
function ImeiResult({ orderId, imei, label, onIssue }: {
  orderId: string | undefined; imei: string; label: string; onIssue: (issue: string | null) => void;
}) {
  const styles = useStyles();
  const problem = imei.length === 15 ? imeiProblem(imei) : null;
  const check = useImeiCheck(orderId, problem ? '' : imei);
  const result = check.data;
  useEffect(() => {
    if (result?.verdict === 'mismatch' && result.imei === imei) {
      Alert.alert('Not the same device', result.message);
    }
  }, [result, imei]);
  // A part-typed IMEI (1–14 digits) is not an issue yet; an invalid or another device's IMEI is.
  const issue = imei.length > 0 && imei.length < 15 ? null
    : problem ? `${label} is not valid.`
    : result?.verdict === 'mismatch' && result.imei === imei ? `${label}: ${result.message}`
    : null;
  useEffect(() => { onIssue(issue); }, [issue]); // eslint-disable-line react-hooks/exhaustive-deps
  if (imei.length !== 15) return null;
  if (problem) return <Notice tone="error" text={problem} />;
  if (check.isLoading) return <Text style={styles.muted}>Checking the IMEI…</Text>;
  if (!result) return null;
  const tone = result.verdict === 'match' ? 'success' : result.verdict === 'mismatch' ? 'error' : 'info';
  return <Notice tone={tone} text={result.message} />;
}

const useStyles = makeStyles(colors => ({
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  muted: { fontSize: font.small, color: colors.muted },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: 88, height: 88, borderRadius: radius.sm, backgroundColor: colors.placeholder },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
}));
