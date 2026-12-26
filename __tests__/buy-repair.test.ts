// Buy store and repair helpers (lib/buyRepair.ts): grades, prices and ranges as shown to customers.
import { DEVICE_GRADES, REPAIR_ISSUES, REPAIR_SLOTS, gradeLabel, inr, inrRange, issueLabel, pictureSrc } from '@/lib/buyRepair';
import { cityName, isLiveCity, servedCities } from '@/lib/cities';

describe('prices', () => {
    it('inr uses Indian grouping', () => {
        expect(inr(0)).toBe('₹0');
        expect(inr(32999)).toBe('₹32,999');
        expect(inr(150000)).toBe('₹1,50,000');
    });
    it('inrRange shows a range only when the top is higher', () => {
        expect(inrRange(7000, 10000)).toBe('₹7,000 – ₹10,000');
        expect(inrRange(7000, 7000)).toBe('₹7,000');
        expect(inrRange(7000, 5000)).toBe('₹7,000');
        expect(inrRange(7000, null)).toBe('₹7,000');
        expect(inrRange(7000)).toBe('₹7,000');
    });
});

describe('labels', () => {
    it('grades, best first', () => {
        expect(DEVICE_GRADES.map(g => g.id)).toEqual(['superb', 'good', 'fair']);
        expect(gradeLabel('good')).toBe('Good');
        expect(gradeLabel('mint')).toBe('mint');
    });
    it('repair issues and slots', () => {
        expect(issueLabel('screen')).toBe('Screen replacement');
        expect(issueLabel('unknown')).toBe('unknown');
        expect(REPAIR_ISSUES).toHaveLength(6);
        expect(REPAIR_SLOTS.map(s => s.id)).toEqual(['morning', 'afternoon', 'evening']);
    });
    it('pictureSrc', () => {
        expect(pictureSrc('/uploads/a.png')).toBe('/uploads/a.png');
        expect(pictureSrc(null)).toBeNull();
        expect(pictureSrc('')).toBeNull();
    });
});

describe('served cities', () => {
    it('names and live cities', () => {
        expect(cityName('  Pune ')).toBe('Pune');
        expect(isLiveCity('Bengaluru')).toBe(true);
        expect(isLiveCity('Atlantis')).toBe(false);
        // Live first, then the next cities in their order, then the rest A to Z, each once.
        const cities = servedCities(['Pune', 'Agra', 'Bengaluru', 'Chennai']);
        expect(cities.map(c => [c.name, c.live, c.next])).toEqual([
            ['Bengaluru', true, false], ['Chennai', false, true], ['Coimbatore', false, true], ['Madurai', false, true],
            ['Agra', false, false], ['Pune', false, false],
        ]);
        expect(servedCities(undefined).length).toBeGreaterThan(4);
    });
});
