// The New Year theme's drawings as plain SVG path data, worked out once: the city along the horizon, with a temple, a
// church and a mosque blended in quietly among its towers; the year as lit numerals; fireworks; and the string of
// little lights that cards wear. The apps have the same file (mobile/packages/core/src/newYear.ts);
// __tests__/new-year.test.ts keeps the two alike.

/** The year being welcomed: from November the coming one. */
export function newYear(now: Date = new Date()): number {
    return now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0);
}

const f1 = (n: number) => String(Math.round(n * 10) / 10);
const f2 = (n: number) => String(Math.round(n * 100) / 100);

/** The same scatter on every start, so nothing jumps between renders. */
function dice(seed: number) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// ---- The city ----

/** How tall the city is drawn. */
export const CITY_HEIGHT = 64;

export type City = {
    /** The hazy row of towers behind. */
    far: string;
    /** The row in front. */
    near: string;
    /** Its aerials and cables: thin lines in the same colour. */
    lines: string;
    /** Lit windows, in two sets so one can glimmer while the other rests. */
    windows: [string, string];
    /** Which of the buildings below stand in it, from the left. */
    stands: BuildingId[];
};

type BuildingId = 'temple' | 'church' | 'mosque' | 'gate' | 'bridge';
type Building = { width: number; body: string; lines?: string; windows?: string };

// Buildings with a shape of their own, standing on the ground: x from the left edge, y up from the ground (so upwards is
// negative). Every part runs the same way round, or overlapping parts would cancel out and leave holes.
const BUILDINGS: Record<BuildingId, Building> = {
    temple: {
        width: 46,
        body: 'M0 0V-3H46V0ZM2 -3V-5.5H44V-3ZM4 -5.5V-15H20V-5.5ZM2.5 -15H21.5L19 -18.2H5ZM6 -18.2H18L15.8 -21.2H8.2ZM9 -21.2H15L12 -26.5Z'
            + 'M19.5 -5.5V-15C19.7 -27 25 -36.5 28.6 -41H34.4C38 -36.5 43.3 -27 43.5 -15V-5.5Z'
            + 'M17.8 -15C18 -21 20 -25.8 22 -28.5C24 -25 24.6 -20 24.6 -15ZM38.4 -15C38.4 -20 39 -25 41 -28.5C43 -25.8 45 -21 45.2 -15Z'
            + 'M29.1 -40.7A1.7 1.7 0 0 1 29.1 -44.1H33.9A1.7 1.7 0 0 1 33.9 -40.7ZM31.5 -50.4C31.8 -48.7 33.5 -48.1 33.5 -46.3A2 2 0 0 1 29.5 -46.3C29.5 -48.1 31.2 -48.7 31.5 -50.4Z'
            + 'M34.3 -42V-57.4H35.1V-42ZM35.1 -57.4L43 -54.9L35.1 -52.4Z',
        windows: 'M10.5 -5.5V-9.5H13.5V-5.5ZM30.2 -5.5V-10H32.8V-5.5Z',
    },
    church: {
        width: 42,
        body: 'M2 0V-13.5L14.5 -21.5V0ZM27.5 0V-21.5L40 -13.5V0ZM14.5 0V-30.2H27.5V0ZM13.5 -30.2V-31.8H28.5V-30.2ZM14.8 -31.8L21 -50L27.2 -31.8Z'
            + 'M13.2 -31.5L14.4 -37.5L15.6 -31.5ZM26.4 -31.5L27.6 -37.5L28.8 -31.5ZM0.8 -12.5L2.1 -19L3.4 -12.5ZM38.6 -12.5L39.9 -19L41.2 -12.5Z'
            + 'M20.4 -49V-58.5H21.6V-49ZM18 -55V-56.2H24V-55Z',
        windows: 'M7 -4V-8.5H9V-4ZM33 -4V-8.5H35V-4ZM19.8 -14.5V-18H22.2V-14.5Z',
    },
    mosque: {
        width: 50,
        body: 'M7.5 0V-15H42.5V0ZM6.5 -15V-16.6H43.5V-15ZM16.5 -16.6V-20H33.5V-16.6Z'
            + 'M16.5 -20C12.5 -28 19 -33.5 22.6 -37C24 -38.4 24.7 -39.8 25 -42C25.3 -39.8 26 -38.4 27.4 -37C31 -33.5 37.5 -28 33.5 -20Z'
            + 'M8.9 -16.6C7.2 -20.5 9.8 -22.4 11.1 -24C11.5 -24.5 11.7 -25.1 11.8 -26C11.9 -25.1 12.1 -24.5 12.5 -24C13.8 -22.4 16.4 -20.5 14.7 -16.6Z'
            + 'M35.3 -16.6C33.6 -20.5 36.2 -22.4 37.5 -24C37.9 -24.5 38.1 -25.1 38.2 -26C38.3 -25.1 38.5 -24.5 38.9 -24C40.2 -22.4 42.8 -20.5 41.1 -16.6Z'
            + 'M1.3 0V-38H4.7V0ZM0.3 -17.5V-19.2H5.7V-17.5ZM0.3 -30.5V-32.2H5.7V-30.5ZM1 -38C0.1 -41 2.2 -42.2 2.7 -43.6L3 -46.5L3.3 -43.6C3.8 -42.2 5.9 -41 5 -38Z'
            + 'M45.3 0V-38H48.7V0ZM44.3 -17.5V-19.2H49.7V-17.5ZM44.3 -30.5V-32.2H49.7V-30.5ZM45 -38C44.1 -41 46.2 -42.2 46.7 -43.6L47 -46.5L47.3 -43.6C47.8 -42.2 49.9 -41 49 -38Z'
            + 'M24.6 -41V-46H25.4V-41ZM27.87 -47.18A3.2 3.2 0 1 1 25.31 -51.79A2.65 2.65 0 1 0 27.87 -47.18Z',
        windows: 'M23.6 -3V-8H26.4V-3ZM13 -3V-6.5H15V-3ZM35 -3V-6.5H37V-3Z',
    },
    // India Gate, Delhi
    gate: {
        width: 25,
        body: 'M2.5 0V-27H22.5V0H17.1V-15A4.6 4.6 0 0 0 7.9 -15V0ZM1 -26.8V-29.2H24V-26.8ZM5 -29V-31.6H20V-29ZM8 -31.4V-33.6H17V-31.4Z',
    },
    // the Bandra-Worli Sea Link, Mumbai: a pylon and its fan of cables down to the deck
    bridge: {
        width: 92,
        body: 'M0 -6.6V-9H92V-6.6ZM14 0V-9H16V0ZM76 0V-9H78V0ZM44.7 -52H47.3L47.9 -26L52.5 -9L50.5 0H47.8L49.4 -9L46 -23L42.6 -9L44.2 0H41.5L39.5 -9L44.1 -26Z',
        lines: Array.from({ length: 9 }, (_, i) => `M46 ${-48 + i * 1.5}L${f1(38 - i * 4.6)} -9M46 ${-48 + i * 1.5}L${f1(54 + i * 4.6)} -9`).join(''),
    },
};

/** A building's path (absolute commands only) moved to stand at x, drawn at `scale`. */
function put(path: string, x: number, scale: number): string {
    return path.replace(/([MLHVCA])([^MLHVCAZ]+)/g, (_, command: string, list: string) => {
        const n = list.trim().split(/\s+/).map(Number);
        const across = (v: number) => f1(x + v * scale);
        const down = (v: number) => f1(CITY_HEIGHT + v * scale);
        if (command === 'H') return `H${across(n[0]!)}`;
        if (command === 'V') return `V${down(n[0]!)}`;
        if (command === 'A') return `A${f2(n[0]! * scale)} ${f2(n[1]! * scale)} ${n[2]} ${n[3]} ${n[4]} ${across(n[5]!)} ${down(n[6]!)}`;
        return command + n.map((v, i) => (i % 2 ? down(v) : across(v))).join(' ');
    });
}

const box = (x: number, top: number, w: number, base = CITY_HEIGHT) => `M${f1(x)} ${f1(base)}V${f1(top)}H${f1(x + w)}V${f1(base)}Z`;

// Where those buildings stand (x) and how large, quietly among the towers. A temple, a church and a mosque always stand
// together, alike in size, and are on any phone; a wide screen has room for the bridge and the gate, and then they all
// come round again.
const ROUND = 760;
type Place = { x: number; id: BuildingId; scale: number };
const TOGETHER: Place[] = [{ x: 24, id: 'temple', scale: 0.72 }, { x: 98, id: 'church', scale: 0.72 }, { x: 168, id: 'mosque', scale: 0.72 }];
const TOGETHER_WIDTH = 212; // with a little room after the last
const APART: Place[] = [{ x: 400, id: 'bridge', scale: 0.95 }, { x: 600, id: 'gate', scale: 0.9 }];

/** The city for a screen `width` wide. `clear` is where the year stands: only low roofs there. */
export function city(width: number, clear?: { from: number; to: number }, seed = 27): City {
    const next = dice(seed);
    const inClear = (from: number, to: number) => !!clear && from < clear.to && to > clear.from;
    const near = [box(-6, CITY_HEIGHT - 2.4, width + 12)]; // the ground, so no sky shows between low roofs
    const lines: string[] = [];
    const windows: [string[], string[]] = [[], []];

    const stands: { id: BuildingId; from: number; to: number }[] = [];
    const stand = (group: Place[], start: number, fit = 1) => {
        const placed = group.map(p => ({ id: p.id, scale: p.scale * fit, from: start + p.x * fit, to: start + (p.x + BUILDINGS[p.id].width * p.scale) * fit }));
        if (placed.some(p => p.to > width || inClear(p.from - 3, p.to + 3))) return; // all of the group, or none
        for (const { id, scale, from, to } of placed) {
            const building = BUILDINGS[id];
            near.push(put(building.body, from, scale));
            if (building.lines) lines.push(put(building.lines, from, scale));
            if (building.windows) windows[0].push(put(building.windows, from, scale));
            stands.push({ id, from, to });
        }
    };
    const room = Math.min(width, clear ? clear.from : width);
    for (let start = 0; start < width; start += ROUND) {
        stand(TOGETHER, start, start ? 1 : Math.min(1, room / TOGETHER_WIDTH)); // a little smaller on a very narrow phone
        for (const place of APART) stand([place], start);
    }

    const far: string[] = [];
    for (let x = -6; x < width + 6;) {
        const w = 12 + next() * 18;
        const top = CITY_HEIGHT - (20 + next() * 24);
        far.push(box(x, top, w));
        if (next() < 0.25) far.push(box(x + w * 0.3, top - 4, w * 0.4, top + 1));
        x += w + (next() < 0.3 ? 2 + next() * 6 : 0);
    }

    for (let x = -4; x < width + 4;) {
        const here = stands.find(s => x >= s.from - 1 && x < s.to);
        if (here) {
            x = here.to + 0.6;
            continue;
        }
        const space = Math.min(...stands.filter(s => s.from > x).map(s => s.from - x), Infinity);
        const w = Math.min(11 + next() * 13, space - 0.6); // up to the next of those buildings
        if (w < 5) {
            x += Math.max(w, 1);
            continue;
        }
        const low = inClear(x, x + w);
        const top = CITY_HEIGHT - (low ? 5 + next() * 4 : 14 + next() ** 1.3 * 30);
        const roof = next();
        near.push(box(x, top, w));
        if (!low) {
            if (roof < 0.28) near.push(box(x + w * 0.22, top - 3, w * 0.56, top + 1)); // a stepped top
            else if (roof < 0.46) near.push(`M${f1(x)} ${f1(top + 0.5)}L${f1(x + w)} ${f1(top - w * 0.35)}V${f1(top + 0.5)}Z`); // a slanted one
            else if (roof < 0.62) lines.push(`M${f1(x + w / 2)} ${f1(top)}V${f1(top - 5 - next() * 5)}`); // an aerial
            // lit windows: a loose grid, most of them dark
            const columns = Math.floor((w - 3) / 3.4);
            const left = x + (w - (columns * 3.4 - 1.8)) / 2;
            for (let row = top + 4; row < CITY_HEIGHT - 5; row += 4.2) {
                for (let c = 0; c < columns; c++) {
                    if (next() < 0.34) windows[next() < 0.5 ? 0 : 1].push(`M${f1(left + c * 3.4)} ${f1(row)}h1.6v2h-1.6z`);
                }
            }
        }
        x += w + (next() < 0.35 ? 1.5 + next() * 3 : 0.6);
    }
    return { far: far.join(''), near: near.join(''), lines: lines.join(''), windows: [windows[0].join(''), windows[1].join('')], stands: stands.map(s => s.id) };
}

// ---- The year ----

/** Each numeral as one pen line in a box 20 wide and 30 tall, to be drawn as a lit tube. */
export const NUMERAL = { width: 20, height: 30, gap: 7 };
const NUMERALS = [
    'M10 1C4.5 1 1.5 6 1.5 15S4.5 29 10 29 18.5 24 18.5 15 15.5 1 10 1Z',
    'M5 6.5 11.5 1V29',
    'M2 8.5C2 4 5.5 1 10 1S18 4 18 8.3C18 15 2 20 2 29H18.5',
    'M2.5 1H17.5L9.5 11.5C15 11.5 18.5 15 18.5 20S15 29 9.8 29C6 29 3 27.5 1.5 24.5',
    'M14 29V1L1.5 20.5H18.5',
    'M17 1H4.5L3 13.5C5 12 7.3 11.3 9.8 11.3 15 11.3 18.5 15 18.5 20S15 29 9.8 29C6 29 3 27.5 1.5 24.5',
    'M15.5 1C7.5 4 1.5 11.5 1.5 20 1.5 25.5 5 29 10 29S18.5 25.5 18.5 20.3 15 11.8 10 11.8 1.5 15.2 1.5 20',
    'M1.5 1H18.5L7.5 29',
    'M10 13.5C5.8 13.5 3 11 3 7.2S5.8 1 10 1 17 3.5 17 7.2 14.2 13.5 10 13.5C5 13.5 1.5 16.5 1.5 21.2S5 29 10 29 18.5 25.9 18.5 21.2 15 13.5 10 13.5Z',
    'M4.5 29C12.5 26 18.5 18.5 18.5 10 18.5 4.5 15 1 10 1S1.5 4.5 1.5 9.7 5 18.2 10 18.2 18.5 14.8 18.5 10',
];

/** The year's numerals, each a pen line with its place from the left; and how wide they stand together. */
export function yearSign(year: number): { digits: { x: number; path: string }[]; width: number } {
    const digits = String(year).split('').map((d, i) => ({ x: i * (NUMERAL.width + NUMERAL.gap), path: NUMERALS[Number(d)] ?? '' }));
    return { digits, width: digits.length * (NUMERAL.width + NUMERAL.gap) - NUMERAL.gap };
}

// ---- Fireworks ----

export type Burst = {
    /** The sparks' trails: thin, tapering back towards the middle. */
    trails: string;
    /** The sparks themselves, at the trails' ends. */
    sparks: string;
    /** Glitter left hanging where the trails were. */
    glitter: string;
};

/**
 * A firework in a box from -50 to 50. Its sparks sit evenly over a ball, as in a real shell, so it reads as round
 * rather than as a flat star: those thrown sideways reach far, those coming towards you hardly move. A 'peony' keeps
 * its round shape and bright sparks; a 'willow' is all long trails that bend over and hang.
 */
export function burst(seed: number, kind: 'peony' | 'willow' = 'peony', count = kind === 'willow' ? 58 : 72): Burst {
    const next = dice(seed);
    const turn = next() * Math.PI * 2;
    const willow = kind === 'willow';
    const trails: string[] = [];
    const sparks: string[] = [];
    const glitter: string[] = [];
    const dot = (x: number, y: number, r: number) => `M${f2(x - r)} ${f2(y)}a${f2(r)} ${f2(r)} 0 1 0 ${f2(r * 2)} 0a${f2(r)} ${f2(r)} 0 1 0 -${f2(r * 2)} 0Z`;
    for (let i = 0; i < count; i++) {
        const y = 1 - ((i + 0.5) / count) * 2;
        const around = turn + i * 2.39996; // the golden angle: an even spread over the ball
        const across = Math.sqrt(1 - y * y) * Math.cos(around);
        const depth = Math.sqrt(1 - y * y) * Math.sin(around); // towards you when positive
        const flat = Math.hypot(across, y);
        if (flat < 0.3) continue; // coming straight at you: only a dot in the middle
        const reach = (willow ? 38 : 43) * (0.86 + next() * 0.2);
        const drop = willow ? 9 + flat * 5 : 2.4 * flat;
        const lift = willow ? 6 : 0; // so the hanging trails still sit in the middle of the box
        const ex = across * reach;
        const ey = y * reach * (willow ? 0.82 : 1) + drop - lift;
        const from = willow ? 0.12 : 0.42 + next() * 0.12;
        const sx = ex * from;
        const sy = (y * reach - lift) * from;
        const mx = ex * 0.72;
        const my = (y * reach * (willow ? 0.94 : 1) - lift) * 0.72 + drop * (willow ? 0.08 : 0.3);
        const w = (willow ? 0.2 : 0.24) + (depth + 1) * (willow ? 0.1 : 0.14);
        const nx = (-y / flat) * w;
        const ny = (across / flat) * w;
        trails.push(`M${f2(sx)} ${f2(sy)}Q${f2(mx + nx * 0.7)} ${f2(my + ny * 0.7)} ${f2(ex + nx)} ${f2(ey + ny)}L${f2(ex - nx)} ${f2(ey - ny)}Q${f2(mx - nx * 0.7)} ${f2(my - ny * 0.7)} ${f2(sx)} ${f2(sy)}Z`);
        sparks.push(dot(ex, ey, willow ? w * 1.1 : w * 1.7));
        for (let g = willow ? 2 : 1; g > 0; g--) {
            if (next() > 0.75) continue;
            const at = 0.5 + next() * 0.55;
            glitter.push(dot(ex * at + (next() - 0.5) * 4, ey * at + (next() - 0.5) * 4, 0.28 + next() * 0.3));
        }
    }
    return { trails: trails.join(''), sparks: sparks.join(''), glitter: glitter.join('') };
}

// ---- A string of little lights ----

export type LightString = { wire: string; bulbs: { x: number; y: number }[] };

/**
 * A wire hung along the top of something `width` wide, from `inset` at each end, in shallow loops with a bulb every
 * so often. y counts down from the edge it hangs on.
 */
export function lightString(width: number, inset: number, { loop = 84, sag = 6, every = 21 }: { loop?: number; sag?: number; every?: number } = {}): LightString {
    const span = width - inset * 2;
    if (span <= 0) return { wire: '', bulbs: [] };
    const loops = Math.max(1, Math.round(span / loop));
    const each = span / loops;
    const per = Math.max(2, Math.round(each / every));
    let wire = `M${f1(inset)} 0`;
    const bulbs: LightString['bulbs'] = [];
    for (let l = 0; l < loops; l++) {
        const x = inset + l * each;
        wire += `Q${f1(x + each / 2)} ${f1(sag * 2)} ${f1(x + each)} 0`;
        for (let b = 0; b < per; b++) {
            const t = (b + 0.5) / per;
            bulbs.push({ x: Math.round((x + each * t) * 10) / 10, y: Math.round(4 * sag * t * (1 - t) * 10) / 10 });
        }
    }
    return { wire, bulbs };
}
