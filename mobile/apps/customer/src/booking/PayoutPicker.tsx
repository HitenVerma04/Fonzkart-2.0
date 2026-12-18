// "How would you like to be paid?" on the booking page: one card per payout method with its own mark (UPI, a bank,
// Amazon, Flipkart), what it means, and a radio. The instant online methods come first and say so. Being paid in person
// is no longer offered. Marks: assets/payout (the UPI, Amazon and Flipkart marks from Wikimedia Commons, used only to
// name the payout method; the bank and in-person symbols drawn for Fonzkart).
import { Image, Text, View, type ImageSourcePropType } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { PAYMENT_METHODS, type PaymentMethod } from '@fonzkart/core';
import { makeStyles, useColors } from '@fonzkart/ui';
import { Icon, Tap, radii, type, useDesign } from '../design';

const MARKS: Record<PaymentMethod, ImageSourcePropType> = {
  upi: require('../../assets/payout/upi.png'),
  bank_transfer: require('../../assets/payout/bank.png'),
  amazon_voucher: require('../../assets/payout/amazon.png'),
  flipkart_voucher: require('../../assets/payout/flipkart.png'),
  cash: require('../../assets/payout/in-person.png'), // no longer offered (PAYMENT_METHODS)
};
const INSTANT = new Set<PaymentMethod>(['upi', 'bank_transfer']);

export function PayoutPicker({ value, onChange }: { value: PaymentMethod; onChange: (m: PaymentMethod) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {PAYMENT_METHODS.map(m => (
        <PayoutOption key={m.id} id={m.id} label={m.label} detail={m.detail} selected={value === m.id} onPress={() => onChange(m.id)} />
      ))}
    </View>
  );
}

function PayoutOption({ id, label, detail, selected, onPress }: {
  id: PaymentMethod; label: string; detail: string; selected: boolean; onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const d = useDesign();
  return (
    <Tap onPress={onPress} scaleTo={0.98} accessibilityRole="radio" accessibilityState={{ checked: selected }}
      accessibilityLabel={`${label}. ${detail}`}
      style={[styles.option, selected && [styles.optionOn, { boxShadow: d.shadow.sm }]]}>
      <View style={[styles.mark, selected && styles.markOn]}>
        <Image source={MARKS[id]} style={styles.markImage} resizeMode="contain" />
      </View>
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text style={[styles.label, selected && { color: colors.greenDark }]}>{label}</Text>
          {INSTANT.has(id) ? (
            <View style={styles.tag}>
              <Icon name="bolt" color={colors.greenDark} size={11} filled />
              <Text style={styles.tagText}>Instant</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <View style={[styles.radio, selected && styles.radioOn]}>
        {selected ? (
          <Animated.View entering={ZoomIn.duration(160)}>
            <Icon name="check" color={d.onGreen} size={13} strokeWidth={3} />
          </Animated.View>
        ) : null}
      </View>
    </Tap>
  );
}

const useStyles = makeStyles(colors => ({
  list: { gap: 10 },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radii.md, borderWidth: 1.5,
    borderColor: colors.border, backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  mark: {
    width: 52, height: 52, borderRadius: 14, backgroundColor: '#ffffff', borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  markOn: { borderColor: colors.greenBorder },
  markImage: { width: 38, height: 38 },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  label: { ...type.label, fontSize: 15, color: colors.text },
  tag: {
    flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radii.pill,
    backgroundColor: colors.greenTint,
  },
  tagText: { fontSize: 11, lineHeight: 14, fontWeight: '700', color: colors.greenDark },
  detail: { ...type.small, color: colors.muted },
  radio: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
  },
  radioOn: { borderColor: colors.green, backgroundColor: colors.green },
}));
