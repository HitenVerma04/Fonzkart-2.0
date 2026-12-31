// The New Year theme's drawings (lib/new-year.ts): the year it welcomes, the city with its temple, church and mosque, the
// numerals, the fireworks and the string of lights. The apps have the same file; both must draw the same.
import * as web from '@/lib/new-year';
import * as core from '../mobile/packages/core/src/newYear';

const PHONES = [280, 320, 344, 360, 375, 390, 412, 430];
const SCREENS = [...PHONES, 600, 768, 1024, 1366, 1920, 2560];
// Where the year stands, as the apps' and the website's skylines leave room for it: at the right.
const yearAt = (width: number) => ({ from: width - 140, to: width - 16 });

describe('the year', () => {
    it.each([
        ['2026-10-31T12:00:00', 2026], ['2026-11-01T12:00:00', 2027], ['2026-12-31T23:59:59', 2027], ['2027-01-01T00:00:01', 2027], ['2027-02-15T12:00:00', 2027],
    ])('%s welcomes %i', (now, year) => {
        expect(web.newYear(new Date(now))).toBe(year);
    });

    it('is written with one numeral per digit, side by side', () => {
        const { digits, width } = web.yearSign(2027);
        expect(digits).toHaveLength(4);
        expect(digits.every(d => d.path.startsWith('M'))).toBe(true);
        expect(digits.map(d => d.x)).toEqual([0, 27, 54, 81]);
        expect(width).toBe(101);
        expect(web.yearSign(1234567890).digits.every(d => d.path)).toBe(true); // every numeral can be drawn
    });
});

describe('the city', () => {
    const PLACES = ['temple', 'church', 'mosque'];

    it.each(SCREENS)('%i px: temple, church and mosque stand together', width => {
        const stands = web.city(width, yearAt(width)).stands as string[];
        expect(stands.slice(0, 3)).toEqual(PLACES);
        const count = (id: string) => stands.filter(s => s === id).length;
        expect([count('church'), count('mosque')]).toEqual([count('temple'), count('temple')]);
    });

    it('is drawn in full: no broken numbers in any path', () => {
        for (const width of SCREENS) {
            const c = web.city(width, yearAt(width));
            for (const path of [c.far, c.near, ...c.windows]) expect(path).toMatch(/^M[MLHVCAZhvz\d .-]+$/);
            expect(c.lines).toMatch(/^(M[MLV\d .-]+)?$/); // a narrow city may have no aerial
        }
    });

    it('does not change between renders', () => {
        expect(web.city(390, yearAt(390))).toEqual(web.city(390, yearAt(390)));
    });
});

describe('fireworks and lights', () => {
    it.each(['peony', 'willow'] as const)('a %s stays near its box', kind => {
        const b = web.burst(5, kind);
        for (const path of [b.trails, b.sparks, b.glitter]) expect(path).not.toMatch(/NaN|Infinity|undefined/);
        const starts = [...b.sparks.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].flatMap(m => [Number(m[1]), Number(m[2])]);
        expect(starts.length).toBeGreaterThan(60);
        expect(Math.max(...starts.map(Math.abs))).toBeLessThan(60);
    });

    it('hangs the bulbs between the two ends of the wire', () => {
        const { wire, bulbs } = web.lightString(350, 24);
        expect(wire).toMatch(/^M24 0Q/);
        expect(bulbs.length).toBeGreaterThan(8);
        expect(bulbs.every(b => b.x > 24 && b.x < 326 && b.y > 0 && b.y <= 6)).toBe(true);
        expect(web.lightString(40, 24)).toEqual({ wire: '', bulbs: [] }); // too narrow for a string
    });
});

it('the apps draw exactly the same', () => {
    expect(core.CITY_HEIGHT).toBe(web.CITY_HEIGHT);
    expect(core.NUMERAL).toEqual(web.NUMERAL);
    for (const width of SCREENS) {
        expect(core.city(width, yearAt(width))).toEqual(web.city(width, yearAt(width)));
        expect(core.city(width)).toEqual(web.city(width));
        expect(core.lightString(width, 20)).toEqual(web.lightString(width, 20));
    }
    for (const seed of [3, 5, 11]) for (const kind of ['peony', 'willow'] as const) expect(core.burst(seed, kind)).toEqual(web.burst(seed, kind));
    for (const year of [2027, 2028, 2031, 2045, 2069]) expect(core.yearSign(year)).toEqual(web.yearSign(year));
    const now = new Date('2026-12-27T12:00:00');
    expect(core.newYear(now)).toBe(web.newYear(now));
});
