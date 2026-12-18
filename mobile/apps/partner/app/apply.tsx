// Becoming a Fonzkart partner: the business fills in its details and attaches its certificate of incorporation (and its
// GSTIN and GST certificate when it has GST), confirms its email with a code, and waits for approval by a Super
// Admin, an Accountant or the Zonal Head of its city. Then it signs in on the start screen with that email.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { PartnerApplicationCode, PartnerApplicationForm } from '@fonzkart/staff';
import { Button, Card, Notice, font, spacing, makeStyles, useColors } from '@fonzkart/ui';
import { pickDocument } from '../src/pickDocument';

export default function Apply() {
  const styles = useStyles();
  const router = useRouter();
  const [sent, setSent] = useState<{ id: string; email: string } | null>(null);
  const [done, setDone] = useState(false);

  return (
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {done ? (
        <Card title="Application sent">
          <Notice tone="success" text="Thank you. Your application and documents are with the Fonzkart team." />
          <Text style={styles.body}>
            We will email {sent?.email} when it is approved, usually within two working days. Then sign in here with that
            email and the password you chose.
          </Text>
          <Button title="Back to sign in" onPress={() => router.replace('/')} />
        </Card>
      ) : sent ? (
        <PartnerApplicationCode id={sent.id} email={sent.email} onDone={() => setDone(true)} />
      ) : (
        <>
          <Text style={styles.intro}>
            Buy used phones, tablets and laptops in your area with Fonzkart. Tell us about your business and attach your
            certificate of incorporation. We check it and email you when your partner account is ready.
          </Text>
          <PartnerApplicationForm mode="apply" pickDocument={pickDocument} onSubmitted={setSent} />
        </>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles(colors => ({
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  intro: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  body: { fontSize: font.body, color: colors.text, lineHeight: 22 },
}));
