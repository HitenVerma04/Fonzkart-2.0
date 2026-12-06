// The ONZKA₹T letters as vector shapes, so the launch animation can move each one on its own. Same outlines as the
// print logo (mobile/brand/print/make_print_logo.py), in the coordinates of mobile/brand/fonzkart_wordmark.png
// (1408 × 346): `box` is the letter's x, y, width and height there, and `d` its outline (drawn with `box` as viewBox).
// "Fonz" is ink and "kart" green, as on the website: the F-phone and O N Z in ink, K A ₹ T in the brand green.

export const WORDMARK_SIZE = { width: 1408, height: 346 };
/** The F-phone at the start of the wordmark: fonzkart_f_icon.png, cut from the same artwork at this box. */
export const PHONE_BOX = { x: 0, y: 0, width: 192, height: 346 };

export type Letter = { id: string; kart: boolean; box: [number, number, number, number]; d: string };

// The print logo draws the letters 655 units lower (it stacks them under the cart); the paths keep those numbers and
// the boxes say where they sit, so the outlines are exactly the print logo's.
const Y = 655;
const box = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => [x0, y0 - Y, x1 - x0, y1 - y0];

export const LETTERS: Letter[] = [
  {
    id: 'O', kart: false, box: box(238, 748, 418.5, 915.5),
    d: 'M238,831.75a90.25,83.75 0 1,0 180.5,0a90.25,83.75 0 1,0 -180.5,0Z M292.5,831.75a36,39.75 0 1,0 72,0a36,39.75 0 1,0 -72,0Z',
  },
  { id: 'N', kart: false, box: box(429, 752, 586.5, 911.5), d: 'M429,752V911.5H481.5V840L542,911.5H586.5V752H534V823L473,752Z' },
  { id: 'Z', kart: false, box: box(598.5, 752, 744, 911.5), d: 'M599,752V793H668.5L598.5,877V911.5H744V869H669L740,785V752Z' },
  { id: 'K', kart: true, box: box(751, 752, 920, 911.5), d: 'M751,752V911.5H803.5V873L815,859L855,911.5H920L851,822L914,752H855L803.5,808V752Z' },
  {
    id: 'A', kart: true, box: box(890.3, 752, 1083.5, 911.5),
    d: 'M960,752L890.3,911.5H945L957,883H1015L1027,911.5H1083.5L1013,752Z M986.5,806L1000.5,845H972Z',
  },
  {
    id: '₹', kart: true, box: box(1095, 752, 1236.5, 911.5),
    d: 'M1095,752H1236.5V777H1214L1215.5,783H1236.5V808.5H1222C1221,833 1207,849 1189,855L1224,911.5H1167L1135,862H1095V821H1149'
      + 'C1158,821 1164,815 1164.5,808.5H1095V782.5H1159.5Q1157,777 1148,777H1095Z',
  },
  { id: 'T', kart: true, box: box(1251, 752, 1399, 911.5), d: 'M1251,752V793.5H1298V911.5H1352V793.5H1399V752Z' },
];

/** The viewBox for a letter: its box in the print logo's own coordinates. */
export function letterViewBox(letter: Letter) {
  const [x, y, w, h] = letter.box;
  return `${x} ${y + Y} ${w} ${h}`;
}

export const INK = { light: '#0f172a', dark: '#f8fafc' };
export const KART_GREEN = '#159c4f';
