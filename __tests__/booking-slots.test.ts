// Pickup slot generation and booking validation. The website keeps these rules inline in components/sell/FinalQuote.tsx
// (covered end to end in e2e/scheduling.spec.ts); the same rules as pure functions live in the shared package the apps
// use (mobile/packages/core/src/booking.ts, imported read-only here), so they are unit-tested from there.
import {
    PAYMENT_METHODS, PICKUP_SLOTS, availableSlots, bookingAnswers, bookingProblems, expressAvailable, pickupDays, splitDevice,
    type BookingDetails,
} from '../mobile/packages/core/src/booking';

// Local time, so the tests mean the same on any machine. 21 Dec 2026 is a Monday.
const at = (day: number, hour: number, minute = 0, month = 11, year = 2026) => new Date(year, month, day, hour, minute);
const MORNING = '10:00 AM - 02:00 PM';
const AFTERNOON = '03:00 PM - 07:00 PM';

describe('pickupDays', () => {
    it('four days from today before 4 PM', () => {
        const days = pickupDays(at(21, 15, 59));
        expect(days.map(d => [d.weekday, d.date, d.isToday])).toEqual([['Mon', 21, true], ['Tue', 22, false], ['Wed', 23, false], ['Thu', 24, false]]);
        expect(days.map(d => d.index)).toEqual([0, 1, 2, 3]);
    });
    it('from tomorrow at 4 PM and later', () => {
        expect(pickupDays(at(21, 16)).map(d => d.date)).toEqual([22, 23, 24, 25]);
        expect(pickupDays(at(21, 23, 59))[0].isToday).toBe(false);
    });
    it('across the month and year end', () => {
        expect(pickupDays(at(30, 18)).map(d => d.date)).toEqual([31, 1, 2, 3]);
        expect(pickupDays(at(31, 18)).map(d => [d.weekday, d.date])).toEqual([['Fri', 1], ['Sat', 2], ['Sun', 3], ['Mon', 4]]);
        expect(pickupDays(at(28, 9, 0, 1, 2028)).map(d => d.date)).toEqual([28, 29, 1, 2]); // leap February
    });
    it('sends each day as an ISO timestamp of that day', () => {
        const days = pickupDays(at(21, 9));
        expect(new Date(days[2].iso).getDate()).toBe(23);
    });
});

describe('availableSlots', () => {
    it.each([
        [9, 0, [MORNING, AFTERNOON]],
        [10, 59, [MORNING, AFTERNOON]],
        [11, 0, [AFTERNOON]],
        [15, 59, [AFTERNOON]],
    ])('today at %i:%i', (hour, minute, slots) => {
        const now = at(21, hour, minute);
        expect(availableSlots(pickupDays(now)[0], now)).toEqual(slots);
    });
    it('any later day has both slots, whatever the time', () => {
        const now = at(21, 15, 59);
        expect(availableSlots(pickupDays(now)[1], now)).toEqual([...PICKUP_SLOTS]);
    });
    it('no day chosen: both slots', () => expect(availableSlots(undefined, at(21, 15))).toEqual([...PICKUP_SLOTS]));
});

describe('expressAvailable', () => {
    it.each([[9, 59, false], [10, 0, true], [15, 59, true], [16, 0, false], [23, 0, false]])('%i:%i → %s', (h, m, open) => {
        expect(expressAvailable(at(21, h, m))).toBe(open);
    });
});

describe('bookingProblems and bookingAnswers', () => {
    const base: BookingDetails = {
        phone: '98765 43210', address: '12, 4th Cross, Koramangala', pincode: '560034', location: null, detectedAddress: '',
        day: pickupDays(at(21, 9))[1], slot: MORNING, isExpress: false, paymentMethod: 'upi', upiId: 'asha@okaxis',
        bankAccount: '', bankIfsc: '', bankAccountName: '',
    };
    it('a complete booking has nothing missing', () => expect(bookingProblems(base)).toEqual([]));
    it('lists what is missing, in the website\'s order', () => {
        expect(bookingProblems({ ...base, phone: '', address: ' ', pincode: '012345', slot: '', upiId: '' })).toEqual([
            'Enter your 10-digit mobile number.',
            'Enter your pickup address or use your location.',
            'Indian pincodes do not start with 0.',
            'Choose a pickup time.',
            'Enter your UPI ID, like name@okbank.',
        ]);
    });
    it('a pinned location stands in for the address; express for the slot', () => {
        expect(bookingProblems({ ...base, address: '', location: { lat: 12.9, lng: 77.6 } })).toEqual([]);
        expect(bookingProblems({ ...base, slot: '', isExpress: true })).toEqual([]);
    });
    it('bank transfer needs its three fields; vouchers need none', () => {
        expect(bookingProblems({ ...base, paymentMethod: 'bank_transfer' })).toHaveLength(3);
        expect(bookingProblems({ ...base, paymentMethod: 'amazon_voucher', upiId: '' })).toEqual([]);
    });
    it('the answers carry the booking, cleaned, and only the chosen payout details', () => {
        const answers = bookingAnswers({ physical_condition: 'good' }, {
            ...base, paymentMethod: 'bank_transfer', bankAccount: ' 123456789 ', bankIfsc: 'sbin0001234', bankAccountName: ' Asha ',
        });
        expect(answers).toMatchObject({
            physical_condition: 'good', phone: '9876543210', scheduledSlot: MORNING, isExpress: false, paymentMethod: 'bank_transfer',
            bankAccount: '123456789', bankIfsc: 'SBIN0001234', bankAccountName: 'Asha', upiId: undefined,
        });
        expect(answers.scheduledDate).toBe(base.day!.iso);
        expect(bookingAnswers({}, { ...base, isExpress: true }).scheduledSlot).toBe('');
    });
    it('online payout first; being paid in cash is no longer offered', () => {
        expect(PAYMENT_METHODS.map(m => m.id)).toEqual(['upi', 'bank_transfer', 'amazon_voucher', 'flipkart_voucher']);
    });
    it('splits an order\'s device into model and variant', () => {
        expect(splitDevice('Apple iPhone 13 (4 GB / 128 GB)')).toEqual({ model: 'Apple iPhone 13', variant: '4 GB / 128 GB' });
        expect(splitDevice('Galaxy Z Fold (2021) (12 GB / 256 GB)')).toEqual({ model: 'Galaxy Z Fold (2021)', variant: '12 GB / 256 GB' });
        expect(splitDevice('No variant')).toBeNull();
    });
});
