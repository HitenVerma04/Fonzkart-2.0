// City search for the pickers: every city stays listed, and the ones matching what is typed come first, best first.
// A city is found by its name, by another name it is known by (Bengaluru for a city saved as Bangalore: the same
// pairs as the backend's cities/major-cities.json, plus common old names), by any word of its name, and despite a
// small typo.

import { norm } from './norm';

/** Other names, both ways round (a city may be saved under either). */
const OTHER_NAMES: string[][] = [
  ['Delhi', 'New Delhi', 'Delhi NCR'],
  ['Mumbai', 'Bombay'],
  ['Bangalore', 'Bengaluru'],
  ['Hyderabad', 'Secunderabad'],
  ['Chennai', 'Madras'],
  ['Kolkata', 'Calcutta'],
  ['Gurugram', 'Gurgaon'],
  ['Noida', 'Greater Noida'],
  ['Chandigarh', 'Mohali', 'Panchkula'],
  ['Kochi', 'Cochin', 'Ernakulam'],
  ['Thiruvananthapuram', 'Trivandrum'],
  ['Mysuru', 'Mysore'],
  ['Visakhapatnam', 'Vizag'],
  ['Vadodara', 'Baroda'],
  ['Pune', 'Poona'],
  ['Mangaluru', 'Mangalore'],
  ['Belagavi', 'Belgaum'],
  ['Hubballi', 'Hubli'],
  ['Kozhikode', 'Calicut'],
  ['Thrissur', 'Trichur'],
  ['Tiruchirappalli', 'Trichy'],
  ['Thoothukudi', 'Tuticorin'],
  ['Puducherry', 'Pondicherry'],
  ['Prayagraj', 'Allahabad'],
  ['Varanasi', 'Banaras', 'Benares'],
  ['Kanpur', 'Cawnpore'],
  ['Shimla', 'Simla'],
];



const ALIASES = new Map<string, string[]>();
for (const group of OTHER_NAMES) {
  for (const name of group) ALIASES.set(norm(name), group.filter(other => other !== name));
}

/** Other names of a city (none when it has none). */
export const otherNames = (name: string) => ALIASES.get(norm(name)) ?? [];

/** Edit distance, stopping early once it is above max. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const value = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur[j] = value;
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

export type CityMatch = {
  /** Higher is better; 0 is no match. */
  score: number;
  /** The other name that matched (e.g. "Bengaluru" for Bangalore), to show beside the city. */
  via?: string;
  /** Where the typed text sits in the city's own name, to highlight it. */
  highlight?: { start: number; end: number };
};

/** How well a typed search matches a city name. */
export function matchCity(name: string, query: string): CityMatch {
  const q = norm(query);
  if (!q) return { score: 0 };
  const plain = query.trim().toLowerCase();
  const lower = name.toLowerCase();
  const at = plain ? lower.indexOf(plain) : -1;
  const highlight = at >= 0 ? { start: at, end: at + plain.length } : undefined;

  const n = norm(name);
  if (n === q) return { score: 100, highlight };
  if (n.startsWith(q)) return { score: 90, highlight };
  if (lower.split(/[\s-]+/).some(word => norm(word).startsWith(q))) return { score: 80, highlight };
  for (const other of otherNames(name)) {
    const o = norm(other);
    if (o === q || o.startsWith(q)) return { score: 75, via: other };
  }
  if (n.includes(q)) return { score: 60, highlight };
  for (const other of otherNames(name)) if (norm(other).includes(q)) return { score: 55, via: other };
  // A small typo: the start of the name (or another name) within one or two letters of what was typed.
  if (q.length >= 3) {
    const allowed = q.length >= 7 ? 2 : 1;
    for (const [candidate, via] of [[n, undefined], ...otherNames(name).map(o => [norm(o), o] as const)] as const) {
      if (distance(candidate.slice(0, q.length), q, allowed) <= allowed || distance(candidate, q, allowed) <= allowed) {
        return { score: 40, via };
      }
    }
  }
  return { score: 0 };
}
