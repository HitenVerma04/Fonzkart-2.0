// Where Fonzkart works today. The app and the website list every active city; the ones below are live, every other one
// is shown as "coming soon", except the next ones: "coming up next". To open a city, or change which come next, change it
// here (and in the website's lib/cities.ts).

/** The cities Fonzkart serves today, by the name customers know. */
export const LIVE_CITIES = ['Bengaluru'];

/** The cities opening next, shown as "coming up next" (always listed, in this order). */
export const NEXT_CITIES = ['Chennai', 'Coimbatore', 'Madurai'];

/** Other spellings in the city list, by the name to show. */
const SHOWN_AS: Record<string, string> = { bangalore: 'Bengaluru', bengaluru: 'Bengaluru', gurgaon: 'Gurugram', bombay: 'Mumbai' };

/** Shown until the city list arrives (or when it cannot be loaded). */
export const FALLBACK_CITIES = ['Bengaluru', 'Hyderabad', 'Chennai', 'Mumbai', 'Pune', 'Delhi', 'Kolkata', 'Ahmedabad', 'Kochi', 'Jaipur'];

export type ServedCity = { name: string; live: boolean; next: boolean };

export function cityName(name: string): string {
  const trimmed = name.trim();
  return SHOWN_AS[trimmed.toLowerCase()] ?? trimmed;
}

export function isLiveCity(name: string): boolean {
  return LIVE_CITIES.includes(cityName(name));
}

/** The cities to show: live ones first, then the next ones, then the rest A to Z, each once. */
export function servedCities(names: readonly string[] | undefined): ServedCity[] {
  const seen = new Set<string>();
  const all: ServedCity[] = [];
  for (const raw of [...LIVE_CITIES, ...NEXT_CITIES, ...(names?.length ? names : FALLBACK_CITIES)]) {
    const name = cityName(raw);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const live = isLiveCity(name);
    all.push({ name, live, next: !live && NEXT_CITIES.includes(name) });
  }
  const soon = all.filter(c => !c.live && !c.next).sort((a, b) => a.name.localeCompare(b.name));
  return [...all.filter(c => c.live), ...NEXT_CITIES.flatMap(n => all.filter(c => c.next && c.name === n)), ...soon];
}
