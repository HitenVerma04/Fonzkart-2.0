import { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { authApi } from '@fonzkart/api';
import { cleanPhone, emailProblem, nameProblem, passwordProblem, phoneProblem } from '@fonzkart/core';
import { Logo, makeStyles } from '@fonzkart/ui';
import { networkMessage, useAuthOutcome } from '../../src/authFlow';
import { prefillSignIn } from '../../src/signInPrefill';
import { Appear, Button, Notice, Page, TextField, type, useDesign } from '../../src/design';

/** The server's answer when the email or phone number already has an account: which one it was. */
function alreadyUsed(error: string | null): 'email' | 'phone' | 'either' | null {
  if (!error || !/already (registered|exists)/i.test(error)) return null;
  if (/^email/i.test(error)) return 'email';
  if (/^phone number already/i.test(error)) return 'phone';
  return 'either';
}

export default function SignUp() {
  const styles = useStyles();
  const d = useDesign();
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const handle = useAuthOutcome(returnTo);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Same fields and checks as the website's sign-up form (10-digit phone; the server adds +91).
  const errors = { name: nameProblem(name), email: emailProblem(email), phone: phoneProblem(phone), password: passwordProblem(password) };
  const firstProblem = errors.name ?? errors.email ?? errors.phone ?? errors.password;
  // Pressed "Create account" with something wrong: every field says what.
  const [tried, setTried] = useState(false);

  // Already has an account (made before, say, and the app reinstalled since): sign in from here, the address filled in.
  const used = alreadyUsed(error);
  const signInInstead = () => {
    prefillSignIn(used === 'phone' ? phone : email || phone);
    router.replace({ pathname: '/account/sign-in', params: { returnTo: returnTo ?? '' } });
  };
  const usedText = used === 'email'
    ? `${email} already has a Fonzkart account. Sign in with it and your orders and details are all there.`
    : used === 'phone'
      ? `+91 ${phone} already has a Fonzkart account. Sign in with it and your orders and details are all there.`
      : 'This email or phone number already has a Fonzkart account. Sign in with it and your orders and details are all there.';

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      setError(await handle(await authApi.signUp({ name, email, phone, password })));
    } catch (e) {
      setError(networkMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <Appear style={styles.hero}>
        <View style={[styles.disc, { boxShadow: d.shadow.green }]}><Logo variant="f" height={52} /></View>
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>Sell your devices in minutes and get paid at your door.</Text>
      </Appear>
      <Appear index={1} style={styles.form}>
        <TextField label="Full name" value={name} onChangeText={setName} placeholder="John Doe" autoComplete="name" textContentType="name"
          error={errors.name} showError={tried} />
        <TextField
          label="Email"
          value={email}
          onChangeText={text => { setEmail(text.trim()); if (used) setError(null); }}
          error={errors.email}
          showError={tried}
          placeholder="john@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
        />
        <TextField
          label="Phone number"
          prefix="+91"
          value={phone}
          onChangeText={text => { setPhone(cleanPhone(text)); if (used) setError(null); }}
          error={errors.phone}
          showError={tried}
          placeholder="9876543210"
          keyboardType="phone-pad"
          maxLength={14}
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          error={errors.password}
          showError={tried}
          hint="At least 6 characters."
          textContentType="newPassword"
        />
        <Text style={styles.hint}>We'll email you a 6-digit code to confirm your address.</Text>
        {used ? (
          <View style={styles.used}>
            <Text style={styles.usedTitle}>You already have an account</Text>
            <Text style={styles.usedText}>{usedText}</Text>
            <Button title="Sign in instead" onPress={signInInstead} />
            <Button title="Forgot your password?" variant="link"
              onPress={() => {
                prefillSignIn(used === 'phone' ? '' : email);
                router.push({ pathname: '/account/forgot', params: { returnTo: returnTo ?? '' } });
              }} />
          </View>
        ) : (
          <>
            {error ? <Notice tone="error" text={error} /> : null}
            <Button title="Create account" loading={busy} onPress={() => { setTried(true); if (!firstProblem) void submit(); }} />
          </>
        )}
      </Appear>
      {used ? null : (
        <Appear index={2} style={styles.links}>
          <Text style={styles.hint}>Already have an account?</Text>
          <Button title="Sign in" variant="link"
            onPress={() => { prefillSignIn(email); router.replace({ pathname: '/account/sign-in', params: { returnTo: returnTo ?? '' } }); }} />
        </Appear>
      )}
    </Page>
  );
}

const useStyles = makeStyles(colors => ({
  hero: { alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 6 },
  disc: { width: 92, height: 92, borderRadius: 46, backgroundColor: colors.greenTint, borderWidth: 1, borderColor: colors.greenBorder, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  title: { ...type.title, color: colors.navy, textAlign: 'center' },
  subtitle: { ...type.body, color: colors.muted, textAlign: 'center' },
  form: { gap: 16 },
  hint: { ...type.small, color: colors.muted },
  used: {
    gap: 10, padding: 16, borderRadius: 18, backgroundColor: colors.greenSoft, borderWidth: 1, borderColor: colors.greenBorder,
  },
  usedTitle: { ...type.heading, color: colors.navy },
  usedText: { ...type.body, color: colors.text },
  links: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
}));
