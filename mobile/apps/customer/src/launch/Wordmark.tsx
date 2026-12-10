// FONZKART in the brand's heavy capitals, drawn as vectors so it stays sharp at any size: "Fonz" in ink and "kart" in
// green, as on the website. O, N, Z, K, A and T are the outlines of the print logo (mobile/brand/print); F and R are
// drawn to match them (same stems, bars and height), a plain F and R so the name reads at a glance. For the Winter
// theme, fresh snow lies on top of the letters.
import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

const FONZ = [
  'M106,752H228V793H158.5V819H221V855H158.5V911.5H106Z', // F
  'M238,831.75a90.25,83.75 0 1,0 180.5,0a90.25,83.75 0 1,0 -180.5,0ZM292.5,831.75a36,39.75 0 1,0 72,0a36,39.75 0 1,0 -72,0Z', // O
  'M429,752V911.5H481.5V840L542,911.5H586.5V752H534V823L473,752Z', // N
  'M599,752V793H668.5L598.5,877V911.5H744V869H669L740,785V752Z', // Z
];
const KART = [
  'M751,752V911.5H803.5V873L815,859L855,911.5H920L851,822L914,752H855L803.5,808V752Z', // K
  'M960,752L890.3,911.5H945L957,883H1015L1027,911.5H1083.5L1013,752ZM986.5,806L1000.5,845H972Z', // A
  'M1095,752H1170C1210,752 1236,776 1236,806C1236,830 1224,847 1205,855L1238,911.5H1179L1149,862H1147.5V911.5H1095Z'
    + 'M1147.5,792H1165C1177,792 1184,799 1184,807C1184,816 1177,823 1165,823H1147.5Z', // R
  'M1251,752V793.5H1298V911.5H1352V793.5H1399V752Z', // T
];
const BOX = { x: 106, y: 748, width: 1293, height: 167.5 }; // the O overshoots the other letters a little
const SNOW_ROOM = 30; // above the letters, for the snow on them

/** The wordmark's width against its height. */
export const WORDMARK_RATIO = BOX.width / BOX.height;

/** How tall the wordmark is drawn at `width`, with room above for snow when there is some. */
export function wordmarkHeight(width: number, snow = false) {
  return (width * (BOX.height + (snow ? SNOW_ROOM : 0))) / BOX.width;
}

// Snow lying on the letters' tops for the Winter theme: each top as a stretch of x with the height of the letter's
// edge along it. The O and the R's bowl are curved, so the snow follows them.
const O_TOP = (x: number) => 831.75 - 83.75 * Math.sqrt(Math.max(0, 1 - ((x - 328.25) / 90.25) ** 2));
const R_TOP = (x: number) => (x <= 1170 ? 752 : 752 + 12 * ((x - 1170) / 43) ** 2);
const FLAT = () => 752;
const TOPS: [number, number, (x: number) => number][] = [
  [106, 228, FLAT], [266, 390, O_TOP], [429, 473, FLAT], [534, 586.5, FLAT], [599, 740, FLAT],
  [751, 803.5, FLAT], [855, 914, FLAT], [960, 1013, FLAT], [1095, 1213, R_TOP], [1251, 1399, FLAT],
];

function snowOn([from, to, edge]: (typeof TOPS)[number], seed: number): string {
  let s = seed;
  const next = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const start = from - 5;
  const end = to + 5;
  const drips = [0.2 + next() * 0.2, 0.55 + next() * 0.3].map(at => ({ at: start + at * (end - start), size: 7 + next() * 9, wide: 5 + next() * 4 }));
  const top: string[] = [];
  const under: string[] = [];
  for (let x = start; x <= end + 0.01; x += 4) {
    const taper = Math.max(0, Math.min(1, (x - start) / 14, (end - x) / 14));
    const lump = 13 + 5 * Math.sin(x * 0.07 + seed) + 3 * Math.sin(x * 0.19 + seed * 2);
    const hang = drips.reduce((sum, d) => sum + d.size * Math.exp(-(((x - d.at) / d.wide) ** 2)), 0);
    const y = edge(Math.min(Math.max(x, from), to));
    top.push(`${x.toFixed(1)} ${(y - lump * taper).toFixed(1)}`);
    under.unshift(`${x.toFixed(1)} ${(y + (4 + hang) * taper).toFixed(1)}`);
  }
  return `M${top.join('L')}L${under.join('L')}Z`;
}

const SNOW = TOPS.map((top, i) => snowOn(top, i + 3)).join('');

export const Wordmark = memo(function Wordmark({ width, dark, snow = false }: { width: number; dark: boolean; snow?: boolean }) {
  const ink = dark ? '#f9fafb' : '#0f172a';
  const green = dark ? '#1fb35c' : '#159c4f';
  const room = snow ? SNOW_ROOM : 0;
  return (
    <Svg width={width} height={wordmarkHeight(width, snow)} viewBox={`${BOX.x} ${BOX.y - room} ${BOX.width} ${BOX.height + room}`}>
      {/* One path per letter: K's leg runs under A's foot, which a single even-odd path would cut out. */}
      {FONZ.map(d => <Path key={d} d={d} fill={ink} fillRule="evenodd" />)}
      {KART.map(d => <Path key={d} d={d} fill={green} fillRule="evenodd" />)}
      {snow ? (
        <>
          {/* an ice-blue edge under the snow, so it shows on the white letters too */}
          <Path d={SNOW} fill="#38bdf8" opacity={0.75} transform="translate(0 5)" />
          <Path d={SNOW} fill="#ffffff" />
        </>
      ) : null}
    </Svg>
  );
});
