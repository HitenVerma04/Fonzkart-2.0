// Order and payout status as customers and staff see it (lib/order-status.ts): labels, the payout state from the
// order's answers (due / sending / paid / failed via the partner wallet), the tracker steps and the failure reason.
import {
    ORDER_STATUS, deviceAgeLabel, displayPhone, failureReasonOf, isAssignable, isFailed, isPickedUpOrLater, orderRef, parseAnswers,
    payoutMethodLabel, payoutOf, pendingPaymentConfirmOf, pendingPriceConfirmOf, quotedPriceOf, statusLabel, statusTone, telHref,
    trackerSteps, type TrackableOrder,
} from '@/lib/order-status';
import { WALLET_PAYOUT_LABELS, walletEntryLabel, walletEntryShown } from '@/lib/wallet';
import * as core from '../mobile/packages/core/src/orderStatus';

const wallet = (status: string, extra: Record<string, unknown> = {}) => ({ payout: { via: 'wallet', status, amount: 24500, destination: 'a@okaxis', ...extra } });
const order = (status: string, answers: Record<string, unknown> = {}, extra: Partial<TrackableOrder> = {}): TrackableOrder => ({
    status, price: 24500, answers: { paymentMethod: 'upi', ...answers }, ...extra,
});
const step = (o: TrackableOrder, key: string) => trackerSteps(o).find(s => s.key === key);

describe('statuses', () => {
    it.each([
        ['Pending Pickup', 'Order placed', 'To be assigned', 'amber'],
        ['assigned', 'Executive assigned', 'Executive assigned', 'blue'],
        ['pending_verification', 'Under review', 'Approval needed', 'orange'],
        ['picked_up', 'Picked up', 'Picked up', 'purple'],
        ['completed', 'Completed', 'Delivered to hub', 'green'],
        ['Completed', 'Completed', 'Delivered to hub', 'green'], // older rows were capitalised
        ['failed', 'Cancelled', 'Failed', 'red'],
        ['Cancelled', 'Cancelled', 'Cancelled', 'red'],
        ['unpicked', 'Cancelled', 'Not picked up', 'red'],
        ['pending_details', 'Not booked yet', 'Lead: no address yet', 'gray'],
    ])('%s → customer "%s", staff "%s", %s', (status, customer, staff, tone) => {
        expect(statusLabel(status, 'customer')).toBe(customer);
        expect(statusLabel(status)).toBe(staff);
        expect(statusTone(status)).toBe(tone);
    });
    it('an unknown status is shown as it is, in grey', () => {
        expect(statusLabel('weird_state')).toBe('weird_state');
        expect(statusLabel(null)).toBe('Unknown');
        expect(statusTone('weird_state')).toBe('gray');
    });
    it('groups statuses', () => {
        expect(isFailed(' Cancelled ')).toBe(true);
        expect(isFailed('completed')).toBe(false);
        expect(isPickedUpOrLater('COMPLETED')).toBe(true);
        expect(isPickedUpOrLater('assigned')).toBe(false);
        expect(isAssignable('pending pickup')).toBe(true);
        expect(isAssignable('picked_up')).toBe(false);
    });
});

describe('parseAnswers', () => {
    it('takes an object, a JSON string, or nothing', () => {
        expect(parseAnswers({ a: 1 })).toEqual({ a: 1 });
        expect(parseAnswers('{"a":1}')).toEqual({ a: 1 });
        expect(parseAnswers('not json')).toEqual({});
        expect(parseAnswers('[1,2]')).toEqual({});
        expect(parseAnswers([1, 2])).toEqual({});
        expect(parseAnswers(null)).toEqual({});
    });
});

describe('payoutOf: the payout status mapping', () => {
    it('no payout yet: due by the chosen method', () => {
        expect(payoutOf(order('Pending Pickup'))).toEqual({ paid: false, method: 'upi', methodLabel: 'UPI', amount: 24500, wallet: undefined });
    });
    it('falls back to Cash for old orders without a method', () => {
        expect(payoutOf({ price: 100, answers: {} })).toMatchObject({ paid: false, method: 'cash', methodLabel: 'Cash' });
    });
    it.each(['due', 'sending', 'failed'] as const)('wallet payout %s: not paid, wallet state kept', status => {
        const p = payoutOf(order('picked_up', wallet(status, status === 'failed' ? { failureReason: 'BANK_DOWN' } : {})));
        expect(p.paid).toBe(false);
        expect(p.wallet).toEqual({ status, destination: 'a@okaxis', failureReason: status === 'failed' ? 'BANK_DOWN' : null });
        expect(p.amount).toBe(24500);
    });
    it('wallet payout amount wins over the order price while due', () => {
        expect(payoutOf({ price: 30000, answers: wallet('due') }).amount).toBe(24500);
    });
    it('paid: amount, method, reference and time', () => {
        const p = payoutOf(order('picked_up', wallet('paid', { method: 'upi', reference: 'UTR1', paidAt: '2026-12-20T09:15:00Z', paidBy: 'wallet' })));
        expect(p).toMatchObject({ paid: true, method: 'upi', methodLabel: 'UPI', amount: 24500, reference: 'UTR1', paidAt: '2026-12-20T09:15:00Z' });
        expect(p.wallet?.status).toBe('paid');
    });
    it('paid by hand ("Mark paid", no wallet) with an unusable amount falls back to the price', () => {
        const p = payoutOf({ price: 18000, answers: { payout: { status: 'paid', method: 'bank_transfer', amount: 'x' } } });
        expect(p).toMatchObject({ paid: true, amount: 18000, methodLabel: 'Bank transfer', wallet: undefined });
    });
    it('labels every payout method', () => {
        expect(payoutMethodLabel('amazon_voucher')).toBe('Amazon gift card');
        expect(payoutMethodLabel('flipkart_voucher')).toBe('Flipkart gift card');
        expect(payoutMethodLabel('crypto_coin')).toBe('crypto coin');
        expect(payoutMethodLabel(undefined)).toBe('Cash');
    });
    it('staff wallet labels for each payout status', () => {
        expect(WALLET_PAYOUT_LABELS).toEqual({
            sending: 'Sending to the customer', due: 'Fonzkart is transferring it', paid: 'Customer paid', failed: 'Payment failed',
        });
    });
});

describe('trackerSteps', () => {
    it('a new order: placed, the partner step current', () => {
        const steps = trackerSteps(order('Pending Pickup'));
        expect(steps.map(s => [s.key, s.state])).toEqual([
            ['placed', 'done'], ['partner', 'current'], ['executive', 'upcoming'], ['picked_up', 'upcoming'], ['paid', 'upcoming'], ['hub', 'upcoming'],
        ]);
        expect(step(order('Pending Pickup'), 'paid')?.detail).toBe('By UPI');
    });
    it('an assigned executive is named', () => {
        const o = order('assigned', {}, { partnerId: 'p', riderId: 'r', executive: { name: 'Ravi' } });
        expect(step(o, 'executive')).toMatchObject({ state: 'done', detail: 'Ravi' });
        expect(step(o, 'picked_up')?.state).toBe('current');
    });
    it.each(['due', 'sending', 'failed'])('picked up, payout %s: payment is the current step, amount due', status => {
        const o = order('picked_up', wallet(status), { partnerId: 'p', riderId: 'r' });
        expect(step(o, 'picked_up')).toMatchObject({ state: 'done', detail: 'Final price ₹24,500' });
        expect(step(o, 'paid')).toMatchObject({ state: 'current', detail: '₹24,500 due by UPI' });
    });
    it('paid: payment done with the date, the hub is next', () => {
        const o = order('picked_up', wallet('paid', { method: 'upi', paidAt: '2026-12-20T09:15:00Z' }), { partnerId: 'p', riderId: 'r' });
        expect(step(o, 'paid')?.state).toBe('done');
        expect(step(o, 'paid')?.detail).toMatch(/^₹24,500 paid by UPI on /);
        expect(step(o, 'hub')?.state).toBe('current');
    });
    it('completed and handed over: every step done', () => {
        const o = order('completed', { ...wallet('paid', { method: 'upi' }), hubStatus: 'handed_over' }, { partnerId: 'p', riderId: 'r' });
        expect(trackerSteps(o).every(s => s.state === 'done')).toBe(true);
    });
    it('a failed order marks the first open step as failed, and keeps the latest reason', () => {
        const o = order('failed', { failLog: [{ reason: 'first' }, { reason: 'Customer not reachable' }] }, { partnerId: 'p' });
        expect(step(o, 'partner')?.state).toBe('done');
        expect(step(o, 'executive')?.state).toBe('failed');
        expect(failureReasonOf(o)).toBe('Customer not reachable');
        expect(failureReasonOf(order('failed'))).toBeNull();
        expect(failureReasonOf(order('failed', { failLog: [{}] }))).toBeNull();
    });
    it('a price review adds its step: pending, approved, rejected, and a pick-anyway check', () => {
        const review = (decision: string, extra = {}) => ({ priceReview: { quotedPrice: 24500, requestedPrice: 21000, decision, ...extra } });
        expect(step(order('pending_verification', review('pending'), { offeredPrice: 21000 }), 'review')).toMatchObject({
            label: 'Price review', state: 'current', detail: 'Revised offer ₹21,000 (quoted ₹24,500) is waiting for approval',
        });
        expect(step({ ...order('picked_up', review('approved', { approvedPrice: 22000 })), price: 22000 }, 'review')).toMatchObject({
            state: 'done', detail: 'Approved at ₹22,000 (quoted ₹24,500)',
        });
        expect(step(order('assigned', review('rejected')), 'review')?.detail).toBe('The revised offer was not approved; the executive will re-check the device');
        const check = order('pending_verification', { priceReview: { quotedPrice: 24500, requestedPrice: 24500, decision: 'pending', pickAnyway: true } });
        expect(step(check, 'review')).toMatchObject({ label: 'Pickup check', detail: "The executive's check is waiting for a quick approval" });
    });
    it('a quick-booking lead is not placed yet and has no payout method', () => {
        const lead = { status: 'pending_details', price: 24500, answers: {} };
        expect(step(lead, 'placed')).toMatchObject({ state: 'current', detail: 'Add your address and pickup slot to book the pickup' });
        expect(step(lead, 'partner')?.state).toBe('upcoming');
        expect(step(lead, 'paid')?.detail).toBeUndefined();
    });
});

describe('prices and codes kept in the answers', () => {
    it('quotedPriceOf keeps the booked price once a revision replaced it', () => {
        expect(quotedPriceOf({ price: 22000, answers: { quotedPrice: 24500 } })).toBe(24500);
        expect(quotedPriceOf({ price: 22000, answers: {} })).toBe(22000);
    });
    it('a price or payment code is "waiting" only while pending with a price', () => {
        expect(pendingPriceConfirmOf({ answers: { priceConfirm: { status: 'pending', price: 21000, quotedPrice: 24500 } } })?.price).toBe(21000);
        expect(pendingPriceConfirmOf({ answers: { priceConfirm: { status: 'confirmed', price: 21000 } } })).toBeNull();
        expect(pendingPriceConfirmOf({ answers: { priceConfirm: { status: 'pending' } } })).toBeNull();
        expect(pendingPaymentConfirmOf({ answers: { paymentConfirm: { status: 'pending', price: 24500 } } })?.price).toBe(24500);
        expect(pendingPaymentConfirmOf({ answers: {} })).toBeNull();
    });
});

describe('small display helpers', () => {
    it('device age labels', () => {
        expect(deviceAgeLabel('0_3_months')).toBe('0 - 3 Months');
        expect(deviceAgeLabel('no')).toBe('Over 11 months / out of warranty');
        expect(deviceAgeLabel('12_18_months')).toBe('12 18 months');
        expect(deviceAgeLabel('')).toBeUndefined();
    });
    it('phones', () => {
        expect(displayPhone('9876543210')).toBe('+91 9876543210');
        expect(displayPhone('+919876543210')).toBe('+919876543210');
        expect(displayPhone(null)).toBe('');
        expect(telHref('98765 43210')).toBe('tel:+919876543210');
        expect(telHref('+91 98765 43210')).toBe('tel:+919876543210');
    });
    it('staff order IDs', () => {
        expect(orderRef({ orderRef: 'NRWMMKA1' })).toBe('#NRWMMKA1');
        expect(orderRef({ answers: '{"orderRef":"NRWMMKA2"}' })).toBe('#NRWMMKA2');
        expect(orderRef({ orderNumber: 42, answers: 'bad json' })).toBe('#42');
        expect(orderRef({})).toBe('#—');
    });
    it('wallet ledger lines', () => {
        expect(walletEntryLabel({ kind: 'HOLD', orderRef: '#NRWMMKA1' } as never)).toBe('Held for order #NRWMMKA1');
        expect(walletEntryLabel({ kind: 'DEBIT', orderNumber: 7 } as never)).toBe('Customer paid for order #7');
        expect(walletEntryLabel({ kind: 'ADJUSTMENT', amount: -50 } as never)).toBe('Taken by Fonzkart');
        expect(walletEntryShown({ kind: 'HOLD', amount: 0, available: -500 } as never)).toBe(-500);
        expect(walletEntryShown({ kind: 'TOPUP', amount: 1000, available: 1000 } as never)).toBe(1000);
    });
});

describe('the website and the apps agree on order status', () => {
    const samples: TrackableOrder[] = [
        order('Pending Pickup'),
        order('assigned', {}, { partnerId: 'p', riderId: 'r', executive: { name: 'Ravi' } }),
        order('picked_up', wallet('due'), { partnerId: 'p', riderId: 'r' }),
        order('picked_up', wallet('paid', { method: 'upi', paidAt: '2026-12-20T09:15:00Z' })),
        order('failed', { failLog: [{ reason: 'x' }] }),
        order('pending_verification', { priceReview: { quotedPrice: 24500, requestedPrice: 21000, decision: 'pending' } }),
        { status: 'pending_details', price: 100, answers: {} },
    ];
    it.each(samples.map(s => [s.status, s] as const))('%s', (_status, o) => {
        expect(trackerSteps(o)).toEqual(core.trackerSteps(o as never));
        expect(payoutOf(o)).toEqual(core.payoutOf(o as never));
        expect(statusLabel(o.status, 'customer')).toBe(core.statusLabel(o.status, 'customer'));
    });
    it('the same status names', () => expect(ORDER_STATUS).toEqual(core.ORDER_STATUS));
});
