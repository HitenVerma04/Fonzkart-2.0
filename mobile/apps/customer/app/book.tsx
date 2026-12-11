// Booking a pickup, second step: name, pickup address, time and payout on one screen, for the order saved as a lead
// when the customer gave their email and mobile (quick-book, or the offer when signed in). Confirming books it: the
// order is routed and announced at the price the customer saw. Every field is required, so every booked order has
// what the invoice and the executive need; a customer who leaves first stays a lead (admin Leads screen).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { customerOrdersApi, useMyOrders, usePincodeAvailability, useProfile, useSession } from '@fonzkart/api';
import {
  addressProblem, availableSlots, bankAccountProblem, bookingAnswers, bookingProblems, cleanPhone, cleanPincode,
  expressAvailable, formatInr, ifscProblem, nameProblem, parseAnswers, phoneProblem, pincodeProblem, splitDevice, upiProblem,
  isCompletePincode, pickupDays, type PaymentMethod,
} from '@fonzkart/core';
import { makeStyles, useColors } from '@fonzkart/ui';
import { networkMessage } from '../src/authFlow';
import {
  Appear, Button, Card, ChoiceCard, Chip, EmptyState, Icon, LoadingDots, Notice, Page, ProductImage, deviceKindOf, radii,
  TextField, type, useDesign,
} from '../src/design';
import { accountPhone } from '../src/booking/lead';
import { PayoutPicker } from '../src/booking/PayoutPicker';
import { useQuoteDraft } from '../src/quoteDraft';
import { clearSellProgress } from '../src/sellProgress';

/** Up to three addresses from the customer's earlier orders, newest first, to pick instead of typing. */
const SAVED_ADDRESSES = 3;

export default function Book() {
  const colors = useColors();
  const d = useDesign();
  const styles = useStyles();
  const router = useRouter();
  // orderId: the lead to complete; device and price come with it. fromQuote: opened from the offer, so the quote's
  // picture and variant can be shown.
  const params = useLocalSearchParams<{ pincode?: string; orderId?: string; device?: string; price?: string; fromQuote?: string }>();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [saving, setSaving] = useState(false);
  const draft = useQuoteDraft();
  const { session } = useSession();
  const signedIn = session.status === 'signedIn';
  const profile = useProfile(signedIn);
  const myOrders = useMyOrders(signedIn);
  // Set once the pickup is booked or the customer chose to leave: leaving is no longer questioned.
  const [free, setFree] = useState(false);
  const namesTyped = useRef(false);

  const [now] = useState(() => new Date());
  const days = useMemo(() => pickupDays(now), [now]);
  const [phone, setPhone] = useState('');
  // The customer pressed Confirm with something missing: every field says what is wrong.
  const [tried, setTried] = useState(false);
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState(cleanPincode(params.pincode ?? ''));
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [detectedAddress, setDetectedAddress] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [dayIndex, setDayIndex] = useState(0);
  const [slot, setSlot] = useState('');
  const [isExpress, setIsExpress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiId, setUpiId] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [error, setError] = useState('');
  const pickup = usePincodeAvailability(pincode);

  // The account's phone number (stored as +91XXXXXXXXXX) as the default contact number.
  useEffect(() => {
    const stored = accountPhone(profile.data?.phone);
    if (stored && !phone) setPhone(stored);
  }, [profile.data, phone]);

  // The customer's name, until they type in either field: the one given on their latest booking (orders come newest
  // first), else the account's. The account name comes from the sign-in, so it lags behind a name given at booking
  // until the next sign-in, and accounts made with an email code are named after the email ("asha.k" for
  // asha.k@gmail.com): that is not a name for the invoice, so then the fields stay empty for the customer to fill in.
  useEffect(() => {
    if (namesTyped.current) return;
    for (const o of myOrders.data ?? []) {
      const a = parseAnswers(o.answers);
      if (typeof a.firstName === 'string' && a.firstName.trim()) {
        setFirstName(a.firstName.trim());
        setLastName(typeof a.lastName === 'string' ? a.lastName.trim() : '');
        return;
      }
    }
    const p = profile.data;
    if (!p) return;
    const name = (p.name ?? '').trim();
    const fromEmail = (p.email ?? '').split('@')[0]!.toLowerCase();
    if (!name || name.toLowerCase() === fromEmail) return;
    const [first, ...rest] = name.split(/\s+/);
    setFirstName(first ?? '');
    setLastName(rest.join(' '));
  }, [profile.data, myOrders.data]);

  const savedAddresses = useMemo(() => {
    const seen = new Set<string>();
    const out: { address: string; pincode: string; location: { lat: number; lng: number } | null }[] = [];
    for (const o of myOrders.data ?? []) {
      const text = (o.address ?? '').trim();
      const pin = cleanPincode(o.pincode ?? '');
      if (o.id === params.orderId || !text || !isCompletePincode(pin)) continue;
      const key = `${text.toLowerCase()}|${pin}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ address: text, pincode: pin, location: o.location ?? null });
      if (out.length === SAVED_ADDRESSES) break;
    }
    return out;
  }, [myOrders.data, params.orderId]);

  // Leaving before booking: say the pickup is not booked yet, with a way back to the form (phones only).
  const allowLeaving = usePreventRemove(Platform.OS !== 'web' && !!params.orderId && !free, ({ repeat }) => {
    Alert.alert(
      'Your pickup is not booked yet',
      'Add your name, pickup address, slot and payout to book it. We keep your price for you.',
      [
        { text: 'Keep booking', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: () => { setFree(true); repeat(); } },
      ],
    );
  });

  const day = days[dayIndex];
  const slots = availableSlots(day, now);
  const express = expressAvailable(now) && !!day?.isToday;
  useEffect(() => {
    if (slot && !slots.includes(slot)) setSlot('');
  }, [slot, slots]);

  if (!params.orderId) return <EmptyState icon="auto" message="Choose a device and answer the questions first." />;
  if (!signedIn) return <EmptyState icon="lock" message="Sign in to book a pickup." />;

  const details = {
    phone, address, pincode, location, detectedAddress, day, slot, isExpress: isExpress && express, paymentMethod,
    upiId, bankAccount, bankIfsc, bankAccountName,
  };
  const firstNameError = nameProblem(firstName, { what: 'your first name' });
  const lastNameError = lastName.trim() ? null : 'Enter your last name (an initial is fine).';
  // The address in words is needed even with a pinned location: it goes on the invoice and to the executive.
  const addressError = addressProblem(address);
  const problems = [firstNameError, lastNameError, address.trim() || location ? addressError : null]
    .filter((p): p is string => !!p).concat(bookingProblems(details));
  const shownPrice = Number(params.price);
  const serviceable = isCompletePincode(pincode) && pickup.data === true;
  // The quote's picture and variant when opened from the offer; otherwise the order's device text.
  const quoted = params.fromQuote === '1' && draft ? draft : null;
  const split = splitDevice(params.device ?? '');
  const deviceTitle = quoted?.modelName ?? split?.model ?? params.device ?? '';
  const deviceVariant = quoted?.variantName ?? split?.variant ?? '';
  const pickedSaved = savedAddresses.findIndex(s => s.address === address.trim() && s.pincode === pincode);

  const locateMe = async () => {
    setLocating(true);
    setLocationError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationError('Location permission was not given. You can type your address instead.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const coords = { lat: position.coords.latitude, lng: position.coords.longitude };
      setLocation(coords);
      try {
        const [place] = await Location.reverseGeocodeAsync({ latitude: coords.lat, longitude: coords.lng });
        if (place) {
          const text = place.formattedAddress
            ?? [place.name, place.street, place.district, place.city, place.region, place.postalCode].filter(Boolean).join(', ');
          setDetectedAddress(text);
          if (!address.trim()) setAddress(text);
          if (!pincode && place.postalCode) setPincode(cleanPincode(place.postalCode));
        }
      } catch {
        // No address lookup here (e.g. in a browser): the pin location is still sent with the order.
      }
    } catch {
      setLocationError('Could not get your location. Check that location is turned on, or type your address.');
    } finally {
      setLocating(false);
    }
  };

  const pickSaved = (saved: (typeof savedAddresses)[number]) => {
    setAddress(saved.address);
    setPincode(saved.pincode);
    setLocation(saved.location);
    setDetectedAddress('');
    setLocationError('');
  };

  const confirm = async () => {
    setError('');
    setSaving(true);
    try {
      const done = await customerOrdersApi.completeDetails(params.orderId!, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        address: address.trim() || detectedAddress,
        pincode,
        location,
        answers: bookingAnswers({}, details),
      });
      clearSellProgress(); // booked: nothing left to pick up on Home
      void myOrders.refetch();
      void profile.refetch();
      setFree(true);
      allowLeaving();
      router.dismissAll();
      router.push({ pathname: '/orders/[id]', params: { id: done.id, placed: '1' } });
    } catch (e) {
      setError(networkMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page>
      <Appear>
        <View style={[styles.summary, { backgroundImage: d.heroGradient, boxShadow: d.shadow.green }]}>
          <View style={styles.summaryImage}>
            <ProductImage uri={quoted?.img} label={deviceTitle} size={44} kind={deviceKindOf(quoted?.category)} />
          </View>
          <View style={styles.summaryText}>
            <Text style={styles.device} numberOfLines={2}>{deviceTitle}</Text>
            {deviceVariant ? <Text style={styles.variant}>{deviceVariant}</Text> : null}
          </View>
          {typeof shownPrice === 'number' && !Number.isNaN(shownPrice) ? (
            <Text style={styles.price}>{formatInr(shownPrice)}</Text>
          ) : (
            <LoadingDots color="#ffffff" size={6} />
          )}
        </View>
      </Appear>

      <Appear index={1}>
        <Card title="Your details" icon="user">
          <TextField label="First name" value={firstName} onChangeText={text => { namesTyped.current = true; setFirstName(text); }} showError={tried}
            error={firstNameError} placeholder="First name" autoCapitalize="words" />
          <TextField label="Last name" value={lastName} onChangeText={text => { namesTyped.current = true; setLastName(text); }} showError={tried}
            error={lastNameError} placeholder="Last name" autoCapitalize="words" hint="As it should appear on your invoice." />
          <TextField label="Mobile number" value={phone} onChangeText={text => setPhone(cleanPhone(text))} showError={tried}
            error={phoneProblem(phone)} placeholder="10-digit mobile number" keyboardType="phone-pad" prefix="+91" hint="The executive calls this number before coming." />
        </Card>
      </Appear>

      <Appear index={2}>
        <Card title="Pickup address" icon="location">
          {savedAddresses.length ? (
            <View style={styles.saved} accessibilityRole="radiogroup" accessibilityLabel="Your saved addresses">
              <Text style={styles.savedTitle}>Your saved addresses</Text>
              {savedAddresses.map((s, i) => (
                <ChoiceCard key={`${s.address}|${s.pincode}`} compact label={s.address} description={`Pincode ${s.pincode}`}
                  selected={pickedSaved === i} onPress={() => pickSaved(s)} />
              ))}
              <Text style={styles.small}>Or enter a new address below.</Text>
            </View>
          ) : null}
          <Button title={locating ? 'Finding you…' : 'Use my current location'} variant="secondary" icon="location" loading={locating}
            onPress={() => void locateMe()} />
          {location ? <Notice tone="success" text="Location pinned. The executive will navigate to it." /> : null}
          {locationError ? <Notice tone="error" text={locationError} /> : null}
          <TextField label="House / flat, street, area" value={address} onChangeText={setAddress} multiline showError={tried}
            error={addressError}
            placeholder="e.g. 12, 2nd Cross, Indiranagar" />
          <TextField label="Pincode" value={pincode} onChangeText={text => setPincode(cleanPincode(text))} showError={tried}
            error={pincodeProblem(pincode)} placeholder="6-digit pincode"
            keyboardType="number-pad" maxLength={6} />
          {isCompletePincode(pincode) && pickup.data === false ? (
            <Notice tone="error" text={`We don't pick up from ${pincode} yet.`} />
          ) : null}
        </Card>
      </Appear>

      <Appear index={3}>
        <Card title="Pickup time" icon="clock">
          <View style={styles.chips}>
            {days.map(dd => (
              <Chip key={dd.index} selected={dd.index === dayIndex} onPress={() => setDayIndex(dd.index)}
                label={dd.isToday ? 'Today' : dd.weekday} caption={String(dd.date)} />
            ))}
          </View>
          {slots.length ? (
            <View style={styles.chips}>
              {slots.map(s => (
                <Chip key={s} wide selected={!isExpress && s === slot} onPress={() => { setSlot(s); setIsExpress(false); }} label={s} />
              ))}
            </View>
          ) : (
            <Notice text="No slots left today. Choose another day." />
          )}
          <View style={[styles.express, !express && styles.disabled]}>
            <View style={styles.expressIcon}>
              <Icon name="bolt" color={colors.green} size={20} filled />
            </View>
            <View style={styles.expressText}>
              <Text style={styles.expressTitle}>Express pickup</Text>
              <Text style={styles.small}>{express ? 'Within a few hours today. Free.' : 'Available today between 10 AM and 4 PM.'}</Text>
            </View>
            <Switch value={isExpress && express} disabled={!express} onValueChange={value => { setIsExpress(value); if (value) setSlot(''); }}
              trackColor={{ true: colors.green, false: colors.track }} thumbColor="#ffffff" accessibilityLabel="Express pickup" />
          </View>
        </Card>
      </Appear>

      <Appear index={4}>
        <Card title="How would you like to be paid?" icon="wallet">
          <PayoutPicker value={paymentMethod} onChange={setPaymentMethod} />
          {paymentMethod === 'upi' ? (
            <TextField label="UPI ID" value={upiId} onChangeText={t => setUpiId(t.trim())} autoCapitalize="none" autoCorrect={false}
              placeholder="name@bank" error={upiProblem(upiId)} showError={tried} />
          ) : null}
          {paymentMethod === 'bank_transfer' ? (
            <>
              <TextField label="Account holder name" value={bankAccountName} onChangeText={setBankAccountName} showError={tried}
                error={nameProblem(bankAccountName, { what: "the account holder's name" })} />
              <TextField label="Account number" value={bankAccount} onChangeText={text => setBankAccount(text.replace(/\D/g, '').slice(0, 18))}
                keyboardType="number-pad" maxLength={18} error={bankAccountProblem(bankAccount)} showError={tried} />
              <TextField label="IFSC" value={bankIfsc} onChangeText={text => setBankIfsc(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))}
                autoCapitalize="characters" autoCorrect={false} maxLength={11} placeholder="e.g. SBIN0001234" error={ifscProblem(bankIfsc)} showError={tried} />
            </>
          ) : null}
        </Card>
      </Appear>

      <Appear index={5} style={styles.footer}>
        {problems.length && !error ? <Notice tone={tried ? 'error' : undefined} text={problems.length > 1 ? `${problems[0]!} (${problems.length - 1} more to fix above)` : problems[0]!} /> : null}
        {error ? <Notice tone="error" text={error} /> : null}
        <Button title="Confirm pickup" icon="check" loading={saving}
          disabled={!serviceable || typeof shownPrice !== 'number' || Number.isNaN(shownPrice)}
          onPress={() => { if (problems.length) { setTried(true); return; } void confirm(); }} />
        <Text style={styles.small}>The executive checks the device at pickup. If its condition differs from your answers, they may offer a revised price for your approval.</Text>
      </Appear>
    </Page>
  );
}

const useStyles = makeStyles(colors => ({
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.lg, padding: 14 },
  summaryImage: { width: 52, height: 52, borderRadius: radii.sm, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  summaryText: { flex: 1, gap: 2 },
  device: { ...type.label, fontSize: 15, color: '#ffffff' },
  variant: { ...type.small, color: 'rgba(255,255,255,0.8)' },
  price: { ...type.title, fontSize: 22, color: '#ffffff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  express: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.greenBorder, backgroundColor: colors.greenSoft, borderRadius: radii.md, padding: 12 },
  expressIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.55 },
  expressText: { flex: 1, gap: 2 },
  expressTitle: { ...type.label, fontSize: 15, color: colors.text },
  small: { ...type.small, color: colors.muted },
  footer: { gap: 12 },
  saved: { gap: 8 },
  savedTitle: { ...type.label, fontSize: 14, color: colors.text },
}));
