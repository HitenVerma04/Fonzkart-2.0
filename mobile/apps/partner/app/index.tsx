// Sign-in: the Fonzkart Partner card with the two ways in (a partner account by email or phone, or a field
// executive's phone number) over a still wall of the launch intro's doodles.
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi, executiveApi, setAuthToken } from '@fonzkart/api';
import { cleanPhone, emailOrPhoneProblem, passwordProblem, phoneProblem } from '@fonzkart/core';
import { Button, Loading, Notice, TextField, font, radius, spacing, makeStyles, useColors } from '@fonzkart/ui';
import { STAFF_ELSEWHERE, usePartnerSession } from '../src/session';
import { ScreenDoodles } from '../src/ui/Home';

type Mode = 'account' | 'rider';

const WORDMARK = require('../../../brand/fonzkart_wordmark.png');
const WORDMARK_RATIO = 346 / 1408;

export default function Start() {
  const styles = useStyles();
  const { session, signIn } = usePartnerSession();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('account');
  const [id, setId] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [onboardingId, setOnboardingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Pressed the button with a mistake: the fields say what is wrong.
  const [tried, setTried] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  if (session.status === 'loading') return <Loading />;
  if (session.status === 'executive') return <Redirect href="/rider" />;
  if (session.status === 'partner') return <Redirect href="/partner" />;

  const run = async (task: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    try {
      setError(await task());
    } catch (e) {
      setError(e instanceof Error && !/network|fetch/i.test(e.message) ? e.message : 'Could not reach Fonzkart. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  };

  // Partner or field-executive account (the website's sign-in).
  const accountSignIn = () => run(async () => {
    const outcome = await authApi.signIn(id, password);
    if (outcome.kind === 'error') return outcome.message;
    if (outcome.kind === 'verifyEmail') return 'Verify your email on the Fonzkart website first, then sign in here.';
    setAuthToken(outcome.token);
    const user = await authApi.session();
    if (user?.role === 'PARTNER') await signIn('partner', outcome.token);
    else if (user?.role === 'FIELD_EXECUTIVE') await signIn('executive', outcome.token);
    else return STAFF_ELSEWHERE;
    return null;
  });

  // Field executive phone login; the first time, the executive sets a password.
  const riderPhone = `+91${phone}`;
  const riderSignIn = () => run(async () => {
    const response = await executiveApi.login(riderPhone, password || undefined);
    const body = response.data ?? {};
    if (body.needsOnboarding && body.id) {
      setOnboardingId(body.id);
      setTried(false); // a new question: nothing is wrong with it yet
      return null;
    }
    if (body.error) return body.error;
    if (response.authToken) {
      await signIn('executive', response.authToken);
      return null;
    }
    return 'Unexpected answer from the server. Please try again.';
  });
  const setFirstPassword = () => run(async () => {
    if (newPassword.length < 6) return 'Choose a password of at least 6 characters.';
    const response = await executiveApi.onboard(onboardingId!, newPassword);
    if (response.data?.error) return response.data.error;
    if (!response.authToken) return 'Unexpected answer from the server. Please try again.';
    await signIn('executive', response.authToken);
    return null;
  });

  const wordW = Math.min(180, width * 0.46);

  return (
    <View style={styles.safe}>
      <ScreenDoodles salt={303} count={48} strength={0.6} />
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <View style={styles.page}>
        <View style={styles.brand}>
          <Image source={WORDMARK} style={{ width: wordW, height: wordW * WORDMARK_RATIO }} resizeMode="contain"
            accessibilityLabel="Fonzkart" />
          <Text style={styles.app}>PARTNER</Text>
          <Text style={styles.tagline}>Pickups, payouts and your team, in one place.</Text>
        </View>
        {session.notice ? <Notice text={session.notice} /> : null}
        <View style={styles.switch} accessibilityRole="tablist">
          {([['account', 'Partner account'], ['rider', 'Field executive']] as const).map(([m, label]) => (
            <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
              onPress={() => { setMode(m); setError(null); setOnboardingId(null); setTried(false); }}
              style={[styles.switchHalf, mode === m && styles.switchOn]}>
              <Text style={[styles.switchText, mode === m && styles.switchTextOn]} numberOfLines={1}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {mode === 'account' ? (
          <>
            <TextField label="Email or phone number" value={id} onChangeText={setId} autoCapitalize="none" autoCorrect={false}
              placeholder="Email or 10-digit number" textContentType="username" error={emailOrPhoneProblem(id)} showError={tried} />
            <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password"
              error={password ? null : 'Enter your password.'} showError={tried}
              onSubmitEditing={() => { setTried(true); if (!emailOrPhoneProblem(id) && password) void accountSignIn(); }} />
            <Button title="Sign in" loading={busy} onPress={() => { setTried(true); if (!emailOrPhoneProblem(id) && password) void accountSignIn(); }} />
          </>
        ) : onboardingId ? (
          <>
            <Notice text="Welcome! This is your first sign-in. Choose a password for your account." />
            <TextField key="new-password" label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry
              textContentType="newPassword" hint="At least 6 characters." error={passwordProblem(newPassword)} showError={tried} />
            <Button title="Set password and continue" loading={busy}
              onPress={() => { setTried(true); if (!passwordProblem(newPassword)) void setFirstPassword(); }} />
          </>
        ) : (
          <>
            <TextField label="Mobile number" value={phone} onChangeText={t => setPhone(cleanPhone(t))} error={phoneProblem(phone)} showError={tried}
              keyboardType="phone-pad" prefix="+91" placeholder="Registered number" />
            <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password"
              hint="First time? Leave it empty to set your password." onSubmitEditing={() => { setTried(true); if (!phoneProblem(phone)) void riderSignIn(); }} />
            <Button title="Continue" loading={busy} onPress={() => { setTried(true); if (!phoneProblem(phone)) void riderSignIn(); }} />
          </>
        )}
        {error ? <Notice tone="error" text={error} /> : null}
        {mode === 'account' ? (
          <View style={styles.apply}>
            <Text style={styles.applyText}>New to Fonzkart? Apply with your business documents.</Text>
            <Button title="Become a partner" variant="secondary" onPress={() => router.push('/apply')} />
          </View>
        ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingBottom: spacing.xxl },
  page: {
    padding: spacing.lg, gap: spacing.md, maxWidth: 480, alignSelf: 'center',
    width: '92%', backgroundColor: colors.surface, borderRadius: radius.lg + 8, borderWidth: 1, borderColor: colors.border,
  },
  brand: { alignItems: 'center', gap: 6, marginBottom: spacing.xs },
  tagline: { fontSize: font.small, color: colors.muted, textAlign: 'center' },
  switch: { flexDirection: 'row', backgroundColor: colors.placeholder, borderRadius: radius.pill, padding: 4 },
  switchHalf: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm + 1, borderRadius: radius.pill },
  switchOn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  switchText: { fontSize: font.small, fontWeight: '700', color: colors.muted },
  switchTextOn: { color: colors.navy },
  apply: { marginTop: spacing.sm, gap: spacing.sm, alignItems: 'stretch' },
  applyText: { fontSize: font.small, color: colors.muted, textAlign: 'center' },
  app: { fontSize: 12, fontWeight: '800', color: colors.green, letterSpacing: 6 },
}));
