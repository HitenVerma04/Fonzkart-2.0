import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { authApi, usePlaceOrder, useProfile, useSession } from '@fonzkart/api';
import { cleanPhone, phoneProblem } from '@fonzkart/core';
import { networkMessage } from '../src/authFlow';
import { Appear, Button, Card, EmptyState, Notice, Page, TextField } from '../src/design';
import { accountPhone, detailsRoute, leadInput } from '../src/booking/lead';
import { useQuoteDraft } from '../src/quoteDraft';

/**
 * Booking, first step: email, mobile and the code we email (signs in, or creates the account the first time). The
 * order is then saved as a lead and the app goes straight on to the details screen (name, address, slot, payout),
 * which books the pickup. A customer who stops before that stays on the admin Leads screen.
 */
export default function QuickBook() {
  const router = useRouter();
  const params = useLocalSearchParams<{ pincode?: string }>();
  const pincode = params.pincode ?? '';
  const draft = useQuoteDraft();
  const { session, signIn } = useSession();
  const signedIn = session.status === 'signedIn';
  const profile = useProfile(signedIn);
  const placeOrder = usePlaceOrder();
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const stored = accountPhone(profile.data?.phone);
    if (stored && !phone) setPhone(stored);
  }, [profile.data, phone]);

  if (!draft?.answers) return <EmptyState icon="auto" message="Choose a device and answer the questions first." />;

  // Save the lead, then the details screen in place of this one (Back goes to the offer).
  const saveAndContinue = async () => {
    const placed = await placeOrder.mutateAsync(leadInput(draft, pincode, phone));
    router.replace(detailsRoute(placed, draft, pincode));
  };

  const run = async (step: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await step();
    } catch (e) {
      setError(networkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () => run(async () => {
    const problem = await authApi.requestEmailCode(email, phone);
    if (problem) setError(problem);
    else setCodeSent(true);
  });

  const verifyAndContinue = () => run(async () => {
    const outcome = await authApi.verifyEmailCode(email, code);
    if (outcome.kind !== 'signedIn') {
      setError(outcome.kind === 'error' ? outcome.message : 'Request a new code.');
      return;
    }
    await signIn(outcome.token);
    await saveAndContinue();
  });

  const phoneError = phoneProblem(phone);
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  return (
    <Page>
      <Appear>
        <Card title="Book your pickup" icon="check">
          <Notice text={signedIn
            ? 'Your mobile number first. Next you add your name, pickup address, slot and how you would like to be paid.'
            : 'Your email and mobile first. Next you add your name, pickup address, slot and how you would like to be paid.'} />
          {!signedIn ? (
            <TextField label="Email" value={email} onChangeText={text => { setEmail(text); setCodeSent(false); }}
              placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
          ) : null}
          <TextField label="Mobile number" value={phone} onChangeText={text => setPhone(cleanPhone(text))}
            placeholder="10-digit mobile number" keyboardType="phone-pad" prefix="+91" />
          {codeSent ? (
            <TextField label="Code from your email" value={code} onChangeText={text => setCode(text.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit code" keyboardType="number-pad" maxLength={6} hint={`We sent it to ${email.trim()}.`} />
          ) : null}
          {error ? <Notice tone="error" text={error} /> : null}
          {signedIn ? (
            <Button title="Continue" icon="check" loading={busy} disabled={!!phoneError} onPress={() => void run(saveAndContinue)} />
          ) : codeSent ? (
            <>
              <Button title="Verify and continue" icon="check" loading={busy} disabled={code.length !== 6} onPress={() => void verifyAndContinue()} />
              <Button title="Send a new code" variant="secondary" disabled={busy} onPress={() => void sendCode()} />
            </>
          ) : (
            <Button title="Email me a code" icon="check" loading={busy} disabled={!emailOk || !!phoneError} onPress={() => void sendCode()} />
          )}
        </Card>
      </Appear>
    </Page>
  );
}
