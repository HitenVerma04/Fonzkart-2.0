// Line icons in the launch scene's doodle style: grey pen strokes with round ends and one green accent each.
import Svg, { Path } from 'react-native-svg';
import { INK } from '../launch/scene';

/** Each icon: pen strokes on a 24 × 24 grid; the second list is drawn in green. */
const ICONS = {
  bell: [['M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2.2H4.4z'], ['M10 21a2.1 2.1 0 0 0 4 0']],
  user: [['M12 4.4a3.7 3.7 0 1 1-.1 0z', 'M4.8 19.8c1.3-3.6 4-5.3 7.2-5.3s5.9 1.7 7.2 5.3'], []],
  logout: [['M13.5 4.5H7A1.6 1.6 0 0 0 5.4 6v12A1.6 1.6 0 0 0 7 19.5h6.5'], ['M10.5 12h9.3', 'M16.8 8.8 20 12l-3.2 3.2']],
  box: [['M12 3.4 19.6 7.5v9L12 20.6l-7.6-4.1v-9z', 'M4.4 7.5 12 11.6l7.6-4.1', 'M12 11.6v9'], ['M8.2 5.5l7.6 4.1']],
  hub: [['M3.4 10.2 12 5l8.6 5.2v9.4H3.4z', 'M9 19.6v-5.4h6v5.4'], ['M9 16.8h6']],
  check: [[], ['M5 12.6l4.4 4.4L19.2 7.4']],
  cross: [['M6.6 6.6l10.8 10.8', 'M17.4 6.6 6.6 17.4'], []],
  clock: [['M12 3.8a8.2 8.2 0 1 1-.1 0z'], ['M12 7.6V12l3.1 2']],
  pin: [['M12 21.2s-6.6-6-6.6-11.2a6.6 6.6 0 0 1 13.2 0c0 5.2-6.6 11.2-6.6 11.2z'], ['M12 7.7a2.3 2.3 0 1 1-.1 0z']],
  wallet: [['M4.6 7.4h13.2a2 2 0 0 1 2 2v8.2a2 2 0 0 1-2 2H4.6A1.6 1.6 0 0 1 3 18V6.4a1.6 1.6 0 0 1 1.6-1.6h11.6v2.6'], ['M15.4 13.5h4.4']],
  tag: [['M3.6 12.6V4.4h8.2l8.8 8.8-8.2 8.2z'], ['M8.2 7.6a1.4 1.4 0 1 1-.1 0z']],
  team: [['M9 5.2a3.1 3.1 0 1 1-.1 0z', 'M3.2 18.8c1-3 3.2-4.4 5.8-4.4s4.8 1.4 5.8 4.4'], ['M15.8 6a2.6 2.6 0 1 1-.1 0z', 'M16.6 13.4c2.1.2 3.6 1.5 4.3 3.9']],
  chevron: [['M9.5 6l6 6-6 6'], []],
  phone: [['M7.6 3.4h8.8a1.6 1.6 0 0 1 1.6 1.6v14a1.6 1.6 0 0 1-1.6 1.6H7.6A1.6 1.6 0 0 1 6 19V5a1.6 1.6 0 0 1 1.6-1.6z'], ['M10.4 17.6h3.2']],
  laptop: [['M5.4 5.6h13.2v9.2H5.4z', 'M2.8 18.4h18.4l-1.6-3.6H4.4z'], ['M10.6 16.6h2.8']],
  tablet: [['M5.6 3.4h12.8a1.6 1.6 0 0 1 1.6 1.6v14a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 19V5a1.6 1.6 0 0 1 1.6-1.6z'], ['M10.6 17.8h2.8']],
  watch: [['M8 7.2h8v9.6H8z', 'M9.2 7.2l.9-3.6h3.8l.9 3.6', 'M9.2 16.8l.9 3.6h3.8l.9-3.6'], ['M12 9.8V12l1.4 1']],
  help: [['M12 3.8a8.2 8.2 0 1 1-.1 0z'], ['M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8v.4', 'M12 16.9v.2']],
  inbox: [['M3.6 13.2 6.2 5.4h11.6l2.6 7.8v5.4H3.6z'], ['M3.6 13.2h4.6l1.4 2.4h4.8l1.4-2.4h4.6']],
} satisfies Record<string, [string[], string[]]>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color = INK.ink, accent = INK.green, width = 1.8 }: {
  name: IconName;
  size?: number;
  color?: string;
  accent?: string;
  width?: number;
}) {
  const [lines, green] = ICONS[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {lines.map((d, i) => <Path key={`l${i}`} d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />)}
      {green.map((d, i) => <Path key={`g${i}`} d={d} fill="none" stroke={accent} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />)}
    </Svg>
  );
}

/** The icon for a device name: laptops, tablets and watches by their names, phones otherwise. */
export function deviceIcon(device: string): IconName {
  if (/macbook|laptop|notebook|thinkpad|zenbook|vivobook|ideapad|chromebook/i.test(device)) return 'laptop';
  if (/ipad|\btab\b|tablet|galaxy tab|pad\b/i.test(device)) return 'tablet';
  if (/watch/i.test(device)) return 'watch';
  return 'phone';
}
