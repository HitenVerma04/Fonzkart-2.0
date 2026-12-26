// The valuation questionnaire's pure parts: which questions a device gets (lib/device-traits.ts + lib/data.ts), the
// device name sent for the quote (lib/device-name.ts), and the parity with the apps' questionnaire rules. The price
// itself is worked out by the backend's pricing engine (actions/orders.ts → /api/orders/quote), not in the website.
import { batteryCycleBand, deviceTraits, shownFor, sideKeyOf } from '@/lib/device-traits';
import { deviceName } from '@/lib/device-name';
import { questionnaireSteps } from '@/lib/data';
import * as core from '../mobile/packages/core/src/questionnaire';

type Item = { id: string; label?: string; showFor?: string; options?: Item[]; sections?: Item[] };

/** The phone steps a device is asked, as ChecklistWizard filters them (steps, sections and options by showFor). */
function stepsFor(name: string): Item[] {
    const traits = deviceTraits(name);
    const keep = (list?: Item[]) => list?.filter(i => shownFor(i.showFor, traits));
    return keep(questionnaireSteps.smartphone as Item[])!.map(step => ({
        ...step,
        options: keep(step.options),
        sections: keep(step.sections)?.map(sec => ({ ...sec, options: keep(sec.options) })),
    }));
}

describe('deviceName (what the quote and the order are booked under)', () => {
    it.each([
        ['Apple', 'iPhone 15', 'Apple iPhone 15'],
        ['OnePlus', 'OnePlus Nord 4', 'OnePlus Nord 4'],
        ['oneplus', 'OnePlus 11', 'OnePlus 11'],
        ['Samsung', 'Samsung', 'Samsung'],
        ['', 'Galaxy S23', 'Galaxy S23'],
        ['Google', '', 'Google'],
        [' Apple ', ' iPhone 13 ', 'Apple iPhone 13'],
    ])('%j + %j → %j', (brand, model, name) => expect(deviceName(brand, model)).toBe(name));
});

describe('deviceTraits and sideKeyOf', () => {
    it.each([
        ['Apple iPhone 13', 'ring_switch'],
        ['Apple iPhone 15', 'ring_switch'],
        ['Apple iPhone 15 Pro', 'action_button'],
        ['Apple iPhone 16e', 'action_button'],
        ['Apple iPhone Air', 'action_button'],
        ['Apple iPhone XR', 'ring_switch'],
        ['OnePlus 11', 'alert_slider'],
        ['OnePlus 15', 'plus_key'],
        ['OnePlus Nord CE 4', null],
        ['OnePlus 10T', null],
        ['Samsung Galaxy S21', null],
    ])('%s → %s', (name, key) => expect(sideKeyOf(name)).toBe(key));

    it('iPhones are Apple; folds are found by name, not by a word inside another', () => {
        expect(deviceTraits('Apple iPhone 13')).toEqual({ apple: true, foldable: false, sideKey: 'ring_switch' });
        expect(deviceTraits('Samsung Galaxy Z Flip 8').foldable).toBe(true);
        expect(deviceTraits('Motorola Razr 50').foldable).toBe(true);
        expect(deviceTraits('OnePlus Open').foldable).toBe(true);
        expect(deviceTraits('Samsung Galaxy S21 Unfolded Edition').foldable).toBe(false);
    });

    it('shownFor', () => {
        const iphone = deviceTraits('Apple iPhone 15 Pro');
        const pixel = deviceTraits('Google Pixel 9');
        expect(shownFor(undefined, pixel)).toBe(true);
        expect(shownFor('apple', iphone)).toBe(true);
        expect(shownFor('apple', pixel)).toBe(false);
        expect(shownFor('android', pixel)).toBe(true);
        expect(shownFor('action_button', iphone)).toBe(true);
        expect(shownFor('ring_switch', iphone)).toBe(false);
        expect(shownFor('something_new', pixel)).toBe(true);
    });

    it('laptop battery cycles fall into bands', () => {
        expect([0, 299, 300, 599, 600, 999, 1000, 5000].map(batteryCycleBand))
            .toEqual(['under_300', 'under_300', '300_599', '300_599', '600_999', '600_999', '1000_plus', '1000_plus']);
    });
});

describe('the questions each phone is asked', () => {
    const ids = (name: string) => stepsFor(name).map(s => s.id);
    it('an Android phone: no iCloud lock, no fold check', () => {
        expect(ids('Samsung Galaxy S21')).toEqual(['physical_condition', 'body_condition', 'functional_issues', 'device_details']);
    });
    it('an iPhone: the iCloud lock, which stops the sale when locked', () => {
        expect(ids('Apple iPhone 13')).toContain('icloud_lock');
        const lock = stepsFor('Apple iPhone 13').find(s => s.id === 'icloud_lock')!;
        expect((lock.options as (Item & { stopsSale?: string })[]).find(o => o.id === 'locked')?.stopsSale).toMatch(/still locked to an Apple ID/);
    });
    it('a folding phone: the fold check', () => expect(ids('Samsung Galaxy Z Fold 8')).toContain('fold_check'));
    it('exactly one side key option, named for that phone', () => {
        const sideKeys = (name: string) => stepsFor(name).find(s => s.id === 'functional_issues')!.options!.filter(o => o.id === 'silent_button').map(o => o.label);
        expect(sideKeys('Apple iPhone 13')).toEqual(['Ring / Silent Switch']);
        expect(sideKeys('Apple iPhone 16')).toEqual(['Action Button']);
        expect(sideKeys('OnePlus 11')).toEqual(['Alert Slider']);
        expect(sideKeys('Samsung Galaxy S21')).toEqual([]);
    });
    it('every phone keeps the plain Battery problem in the data (the iPhone swaps it for battery health on screen)', () => {
        expect(stepsFor('Samsung Galaxy S21').find(s => s.id === 'functional_issues')!.options!.some(o => o.id === 'battery')).toBe(true);
    });
    it('the device details step asks where it was bought, accessories and age', () => {
        const details = stepsFor('Samsung Galaxy S21').find(s => s.id === 'device_details')!;
        expect(details.sections!.map(s => s.id)).toEqual(['purchase_location', 'accessories', 'warranty']);
    });
});

describe('the website and the apps pick the same questions', () => {
    it.each(['Apple iPhone 13', 'Apple iPhone 15 Pro', 'Apple iPhone Air', 'Samsung Galaxy Z Flip 8', 'OnePlus 11', 'OnePlus 15', 'OnePlus Nord CE 4', 'Google Pixel 9'])(
        '%s', name => {
            expect(deviceTraits(name)).toEqual(core.deviceTraits(name));
            expect(sideKeyOf(name)).toBe(core.sideKeyOf(name));
        },
    );
    it('battery health: the iPhone must pick exactly one', () => {
        expect(core.ONE_OF).toEqual([['battery_health_low', 'battery_health_high']]);
        expect(core.toggleOption(['battery_health_low', 'wifi'], 'battery_health_high')).toEqual(['wifi', 'battery_health_high']);
        expect(core.toggleOption(['battery_health_high'], 'battery_health_high')).toEqual(['battery_health_high']);
        expect(core.toggleOption(['wifi'], 'wifi')).toEqual([]);
    });
});
