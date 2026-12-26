// "How it works": the four steps of selling as cards with moving 3D pictures, side by side in a row that scrolls.
import { ScrollView, View } from 'react-native';
import { IconCard, makeStyles, type Icon3DName } from '@fonzkart/ui';
import { SectionHeader } from '../design';
import { SnowCapped } from '../festive/Winter';
import { GRID_GAP, PAGE_PADDING, useTileWidth } from '../grid';

const STEPS: { icon: Icon3DName; title: string; note: string }[] = [
  { icon: 'phone', title: 'Get your price', note: 'Answer a few questions and see it at once' },
  { icon: 'scooter', title: 'Free pickup', note: 'Pick a time. We come to your door' },
  { icon: 'inspect', title: 'Quick check', note: 'Your device is checked in front of you' },
  { icon: 'wallet', title: 'Paid online', note: 'Straight to your UPI or bank account' },
];

export function HowItWorks({ winter }: { winter: boolean }) {
  const styles = useStyles();
  // A little under half the page each, so the next card shows at the edge.
  const width = Math.round(useTileWidth(2) * 0.94);
  return (
    <View style={styles.block}>
      <SectionHeader big title="How it works" subtitle="Sell in four easy steps" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={[styles.row, winter && styles.rowWinter]}>
        {STEPS.map((s, i) => (
          <SnowCapped key={s.icon} seed={50 + i} radius={22} glints={0}>
            <IconCard icon={s.icon} label={`Step ${i + 1}`} title={s.title} note={s.note} style={[styles.card, { width }]} />
          </SnowCapped>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  block: { gap: 12 },
  scroll: { marginHorizontal: -PAGE_PADDING },
  row: { gap: GRID_GAP, paddingHorizontal: PAGE_PADDING, paddingTop: 2, paddingBottom: 14 },
  // room above the cards for their snow (the row scrolls, so it would be cut off)
  rowWinter: { paddingTop: 11 },
  card: { flexGrow: 1, flexBasis: 'auto' },
}));
