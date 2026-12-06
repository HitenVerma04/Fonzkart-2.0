// FONZKART in the brand's heavy capitals, drawn as vectors so it stays sharp at any size: "Fonz" in ink and "kart" in
// green, as on the website. O, N, Z, K, A and T are the outlines of the print logo (mobile/brand/print); F and R are
// drawn to match them (same stems, bars and height), a plain F and R so the name reads at a glance.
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

/** The wordmark's width against its height. */
export const WORDMARK_RATIO = BOX.width / BOX.height;

export const Wordmark = memo(function Wordmark({ width, dark }: { width: number; dark: boolean }) {
  const ink = dark ? '#f9fafb' : '#0f172a';
  const green = dark ? '#1fb35c' : '#159c4f';
  return (
    <Svg width={width} height={width / WORDMARK_RATIO} viewBox={`${BOX.x} ${BOX.y} ${BOX.width} ${BOX.height}`}>
      {/* One path per letter: K's leg runs under A's foot, which a single even-odd path would cut out. */}
      {FONZ.map(d => <Path key={d} d={d} fill={ink} fillRule="evenodd" />)}
      {KART.map(d => <Path key={d} d={d} fill={green} fillRule="evenodd" />)}
    </Svg>
  );
});
