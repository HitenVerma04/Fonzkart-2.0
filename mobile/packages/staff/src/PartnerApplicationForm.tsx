// Partner onboarding form, shared by the Partner app (a business applies, then confirms its email with a code) and the
// Admin app (an admin onboards a partner, straight to review). Documents: the certificate of incorporation (required)
// and, for a business with GST, its GSTIN and GST certificate. The app passes its own document picker.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { partnerApplicationsApi, type PartnerApplicationForm as Form, type UploadFile } from '@fonzkart/api';
import { cleanPhone, emailProblem, nameProblem, phoneProblem } from '@fonzkart/core';
import { Button, Card, ListPicker, Notice, TextField, font, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export type PickDocument = () => Promise<UploadFile | null>;

export function PartnerApplicationForm({ mode, pickDocument, onSubmitted }: {
  /** apply: the business itself (chooses a password, gets a code); onboard: an admin for the business. */
  mode: 'apply' | 'onboard';
  pickDocument: PickDocument;
  onSubmitted: (result: { id: string; email: string }) => void;
}) {
  const styles = useStyles();
  const cities = useQuery({ queryKey: ['partner-apply', 'cities'], queryFn: ({ signal }) => partnerApplicationsApi.cities(signal), staleTime: 10 * 60 * 1000 });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState<{ id: string; name: string } | null>(null);
  const [pincodes, setPincodes] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [incorporation, setIncorporation] = useState<UploadFile | null>(null);
  const [gstCertificate, setGstCertificate] = useState<UploadFile | null>(null);
  const [picking, setPicking] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const applying = mode === 'apply';
  const gst = gstin.trim().toUpperCase();
  const badPincode = pincodes.split(/[\s,]+/).find(p => p && !/^[1-9][0-9]{5}$/.test(p));
  const problems = {
    name: nameProblem(name),
    email: emailProblem(email),
    phone: phoneProblem(cleanPhone(phone)),
    businessName: businessName.trim().length < 2 ? 'Enter the business name as on the certificate of incorporation.' : null,
    gstin: gst && !GSTIN.test(gst) ? 'A GSTIN has 15 characters, like 29ABCDE1234F1Z5.' : null,
    city: city ? null : 'Choose the city you will work in.',
    pincodes: badPincode ? `Pincodes have 6 digits: ${badPincode} is not one.` : null,
    password: applying || password
      ? password.length < 8 ? 'Choose a password of at least 8 characters.' : password !== password2 ? 'The two passwords are not the same.' : null
      : null,
    incorporation: incorporation ? null : 'Attach the certificate of incorporation.',
  };
  const firstProblem = Object.values(problems).find(Boolean);

  const attach = async (set: (f: UploadFile | null) => void) => {
    setError('');
    try {
      const file = await pickDocument();
      if (file) set(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not attach the file.');
    }
  };

  const submit = async () => {
    setTried(true);
    setError('');
    if (firstProblem) return;
    const form: Form = {
      name: name.trim(), email: email.trim(), phone: cleanPhone(phone), businessName: businessName.trim(),
      gstin: gst || undefined, address: address.trim() || undefined, cityId: city!.id, pincodes: pincodes.trim() || undefined,
      password: password || undefined, source: 'partner_app',
    };
    setBusy(true);
    try {
      const docs = { incorporation, gstCertificate };
      if (applying) {
        const r = await partnerApplicationsApi.apply(form, docs);
        onSubmitted({ id: r.id, email: r.email });
      } else {
        const r = await partnerApplicationsApi.onboard(form, docs);
        onSubmitted({ id: r.id, email: form.email });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the application. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Card title={applying ? 'You' : 'Contact person'}>
        <TextField label="Full name" value={name} onChangeText={setName} autoComplete="name" error={problems.name} showError={tried} />
        <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
          autoComplete="email" error={problems.email} showError={tried}
          hint={applying ? 'We send a code here, and you sign in with it.' : 'The partner signs in with this email.'} />
        <TextField label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" prefix="+91"
          error={problems.phone} showError={tried} />
      </Card>

      <Card title="Business">
        <TextField label="Business name" value={businessName} onChangeText={setBusinessName} error={problems.businessName}
          showError={tried} hint="As on the certificate of incorporation." />
        <TextField label="GSTIN (if the business has GST)" value={gstin} onChangeText={t => setGstin(t.toUpperCase())}
          autoCapitalize="characters" autoCorrect={false} maxLength={15} error={problems.gstin} showError={tried} />
        <TextField label="Business address" value={address} onChangeText={setAddress} multiline />
        <Text style={styles.label}>City</Text>
        <Pressable onPress={() => setPicking(true)} accessibilityRole="button" style={[styles.pick, tried && problems.city ? styles.pickError : null]}>
          <Text style={city ? styles.pickText : styles.pickPlaceholder}>{city?.name ?? 'Choose a city'}</Text>
        </Pressable>
        {tried && problems.city ? <Text style={styles.error}>{problems.city}</Text> : null}
        <TextField label="Pincodes you want to serve (optional)" value={pincodes} onChangeText={setPincodes}
          keyboardType="numbers-and-punctuation" placeholder="560001, 560002" error={problems.pincodes} showError={tried}
          hint="Separate them with commas. Fonzkart confirms them when approving." />
      </Card>

      <Card title="Documents">
        <DocumentRow label="Certificate of incorporation" file={incorporation} required onAttach={() => void attach(setIncorporation)}
          onRemove={() => setIncorporation(null)} error={tried ? problems.incorporation : null} />
        <DocumentRow label="GST certificate" file={gstCertificate} onAttach={() => void attach(setGstCertificate)}
          onRemove={() => setGstCertificate(null)} hint={gst ? 'Recommended, as you entered a GSTIN.' : 'Only if the business has GST.'} />
        <Text style={styles.muted}>PDF or a clear photo, up to 5 MB each. Only the Fonzkart team reviewing your application can open them.</Text>
      </Card>

      <Card title={applying ? 'Password' : 'First password (optional)'}>
        <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password"
          error={problems.password} showError={tried}
          hint={applying ? 'At least 8 characters. You sign in to the Partner app with it once approved.'
            : 'Leave empty and the partner chooses one with "Forgot password" once approved.'} />
        {applying || password ? (
          <TextField label="Password again" value={password2} onChangeText={setPassword2} secureTextEntry autoComplete="new-password" />
        ) : null}
      </Card>

      {tried && firstProblem ? <Notice tone="error" text={firstProblem} /> : null}
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={applying ? 'Send application' : 'Send for approval'} loading={busy} onPress={() => void submit()} />
      <Text style={styles.muted}>
        {applying
          ? 'A Fonzkart Super Admin, Accountant or the Zonal Head of your city checks the documents and approves the application.'
          : 'A Super Admin, an Accountant or the Zonal Head of the city approves it. The partner gets an email when it is approved.'}
      </Text>

      <ListPicker visible={picking} title="City" items={cities.data ?? []} keyOf={c => c.id} labelOf={c => c.name}
        onPick={c => { setCity(c); setPicking(false); }} onClose={() => setPicking(false)} />
    </View>
  );
}

function DocumentRow({ label, file, required, hint, error, onAttach, onRemove }: {
  label: string;
  file: UploadFile | null;
  required?: boolean;
  hint?: string;
  error?: string | null;
  onAttach: () => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.doc, error ? styles.pickError : null]}>
      <View style={styles.docText}>
        <Text style={styles.docLabel}>{label}{required ? ' *' : ''}</Text>
        <Text style={file ? styles.docFile : styles.muted} numberOfLines={1}>{file ? file.name : hint ?? 'Not attached'}</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      {file ? <Button title="Remove" variant="link" onPress={onRemove} /> : <Button title="Attach" variant="secondary" onPress={onAttach} />}
    </View>
  );
}

/** After applying: the code from the email sends the application for review. */
export function PartnerApplicationCode({ id, email, onDone }: { id: string; email: string; onDone: () => void }) {
  const styles = useStyles();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  const confirm = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await partnerApplicationsApi.verify(id, code.trim());
      onDone();
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'That code did not work. Try again.' });
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    setMessage(null);
    try {
      const r = await partnerApplicationsApi.resend(id);
      setMessage({ tone: 'info', text: `A new code is on its way to ${r.email}.` });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not send a new code.' });
    }
  };

  return (
    <Card title="Confirm your email">
      <Text style={styles.body}>We sent a 6-digit code to {email}. Enter it to send your application for review.</Text>
      <TextField label="Code" value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad"
        autoComplete="one-time-code" />
      {message ? <Notice tone={message.tone} text={message.text} /> : null}
      <Button title="Confirm" loading={busy} disabled={code.length !== 6} onPress={() => void confirm()} />
      <Button title="Send a new code" variant="link" onPress={() => void resend()} />
    </Card>
  );
}

const useStyles = makeStyles(colors => ({
  wrap: { gap: spacing.lg },
  label: { fontSize: font.small, color: colors.muted, fontWeight: '600' },
  pick: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.surface },
  pickError: { borderColor: colors.error.border },
  pickText: { fontSize: font.body, color: colors.text },
  pickPlaceholder: { fontSize: font.body, color: colors.muted },
  error: { fontSize: font.small, color: colors.error.text },
  muted: { fontSize: font.small, color: colors.muted },
  body: { fontSize: font.body, color: colors.text },
  doc: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.md },
  docText: { flex: 1, gap: 2 },
  docLabel: { fontSize: font.body, color: colors.text, fontWeight: '600' },
  docFile: { fontSize: font.small, color: colors.greenDark },
}));
