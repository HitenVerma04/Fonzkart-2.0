// Where Fonzkart works today, as in the apps (mobile/packages/core/src/cities.ts). Every active city is listed; the
// ones below are live, the next ones are "coming up next" and every other one is "coming soon". To open a city, or
// change which come next, change it here and in the apps.

export const LIVE_CITIES = ['Bengaluru'];

/** The cities opening next, shown as "coming up next" (always listed, in this order). */
export const NEXT_CITIES = ['Chennai', 'Coimbatore', 'Madurai'];

const SHOWN_AS: Record<string, string> = { bangalore: 'Bengaluru', bengaluru: 'Bengaluru', gurgaon: 'Gurugram', bombay: 'Mumbai' };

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
