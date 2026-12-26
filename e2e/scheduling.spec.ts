// Pickup scheduling (FinalQuote's schedule step): four pickup days, today's slots closing at 11 AM and 4 PM, express
// pickup between 10 AM and 4 PM, the choice kept when going back and forth, and changing it before booking. The
// browser's clock is frozen at a known moment in India for each test.
import { test, expect } from './support/test';
import { callsFor } from './support/mock';
import { confirmOrder, day, freezeClock, ist, slot, toFinalOffer, toPayment, toSchedule } from './support/booking';

const MORNING = '10:00 AM - 02:00 PM';
const AFTERNOON = '03:00 PM - 07:00 PM';

const cases = [
    { at: '2026-12-21T09:30:00', firstDay: ['Mon', 21], today: [MORNING, AFTERNOON], express: false, note: 'Express pickup starts at 10 AM.' },
    { at: '2026-12-21T10:59:00', firstDay: ['Mon', 21], today: [MORNING, AFTERNOON], express: true },
    { at: '2026-12-21T11:00:00', firstDay: ['Mon', 21], today: [AFTERNOON], express: true },
    { at: '2026-12-21T15:59:00', firstDay: ['Mon', 21], today: [AFTERNOON], express: true },
    { at: '2026-12-21T16:00:00', firstDay: ['Tue', 22], today: null, express: false, note: 'Orders after 4 PM not valid for today.' },
    { at: '2026-12-31T18:00:00', firstDay: ['Fri', 1], today: null, express: false }, // across the year end
] as const;

test.describe('pickup slots by the time of day', () => {
    for (const c of cases) {
        test(`at ${c.at.slice(11, 16)} on ${c.at.slice(0, 10)}`, async ({ page }) => {
            await freezeClock(page, ist(c.at));
            await toFinalOffer(page);
            await toSchedule(page);

            // Four days, the first one selected.
            const [weekday, date] = c.firstDay;
            await expect(day(page, weekday, date)).toBeVisible();
            await expect(page.getByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ })).toHaveCount(4);

            if (c.today) {
                // Today: a slot that has closed is not offered at all.
                for (const s of [MORNING, AFTERNOON]) {
                    await expect(slot(page, s)).toHaveCount(c.today.includes(s as never) ? 1 : 0);
                }
                // Any later day has both.
                await page.getByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ }).nth(1).click();
            }
            await expect(slot(page, MORNING)).toBeVisible();
            await expect(slot(page, AFTERNOON)).toBeVisible();

            if (c.express) {
                await expect(page.getByText('Pickup within 3 hours')).toBeVisible();
            } else {
                await expect(page.getByText('UNAVAILABLE')).toBeVisible();
                if ('note' in c) await expect(page.getByText(c.note)).toBeVisible();
            }
        });
    }
});

test.describe('choosing and changing the pickup', () => {
    test('"Choose How You Get Paid" waits for a slot or express pickup', async ({ page }) => {
        await freezeClock(page, ist('2026-12-21T12:00:00'));
        await toFinalOffer(page);
        await toSchedule(page);
        await expect(toPayment(page)).toBeDisabled();
        await slot(page, AFTERNOON).click();
        await expect(toPayment(page)).toBeEnabled();
    });

    test('express pickup replaces the slot, and turning it off asks for a slot again', async ({ page }) => {
        await freezeClock(page, ist('2026-12-21T12:00:00'));
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, AFTERNOON).click();
        await page.getByText('Express Pickup', { exact: true }).click();
        await expect(page.getByText('SELECTED', { exact: true })).toBeVisible();
        await expect(toPayment(page)).toBeEnabled();
        // Turning express off: the earlier slot was cleared, so a slot is needed again.
        await page.getByText('Express Pickup', { exact: true }).click();
        await expect(page.getByText('SELECTED', { exact: true })).toHaveCount(0);
        await expect(toPayment(page)).toBeDisabled();
    });

    test('express pickup cannot be chosen outside 10 AM to 4 PM', async ({ page }) => {
        await freezeClock(page, ist('2026-12-21T17:30:00'));
        await toFinalOffer(page);
        await toSchedule(page);
        await page.getByText('Express Pickup', { exact: true }).click();
        await expect(page.getByText('SELECTED', { exact: true })).toHaveCount(0);
        await expect(toPayment(page)).toBeDisabled();
    });

    test('the chosen day and slot are kept when going to payment and back', async ({ page, customer }) => {
        await freezeClock(page, ist('2026-12-21T09:30:00'));
        await toFinalOffer(page);
        await toSchedule(page);
        await day(page, 'Wed', 23).click();
        await slot(page, AFTERNOON).click();
        await toPayment(page).click();
        await expect(page.getByRole('heading', { name: 'Choose How You Get Paid' })).toBeVisible();

        await page.getByRole('button', { name: 'Back' }).click();
        await expect(page.getByRole('heading', { name: 'Schedule Pickup' })).toBeVisible();
        await expect(toPayment(page)).toBeEnabled(); // still has its slot
        await expect(day(page, 'Wed', 23)).toHaveClass(/bg-primary text-primary-foreground/);
        await expect(slot(page, AFTERNOON)).toHaveClass(/border-primary bg-primary\/10/);

        await toPayment(page).click();
        await page.getByPlaceholder('username@bank').fill('asha.tester@okaxis');
        await confirmOrder(page).click();
        await expect(page).toHaveURL(/\/orders$/);
        const posted = (await callsFor(customer.id)).find(c => c.method === 'POST' && c.path === '/api/orders');
        expect(posted?.body.answers.scheduledSlot).toBe(AFTERNOON);
        expect(new Date(posted?.body.answers.scheduledDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })).toBe('2026-12-23');

        // The order page shows the booked pickup.
        await expect(page.getByText('Wed, Dec 23')).toBeVisible();
        await expect(page.getByText('03:00 PM', { exact: true })).toBeVisible();
    });

    test('rescheduling before confirming: a new day and slot replace the first choice', async ({ page, customer }) => {
        await freezeClock(page, ist('2026-12-21T09:30:00'));
        await toFinalOffer(page);
        await toSchedule(page);
        await day(page, 'Tue', 22).click();
        await slot(page, MORNING).click();
        await toPayment(page).click();
        await page.getByPlaceholder('username@bank').fill('asha.tester@okaxis');

        await page.getByRole('button', { name: 'Back' }).click();
        await day(page, 'Thu', 24).click();
        await slot(page, AFTERNOON).click();
        await toPayment(page).click();
        // The UPI ID typed before is still there.
        await expect(page.getByPlaceholder('username@bank')).toHaveValue('asha.tester@okaxis');
        await confirmOrder(page).click();
        await expect(page).toHaveURL(/\/orders$/);

        const posted = (await callsFor(customer.id)).filter(c => c.method === 'POST' && c.path === '/api/orders');
        expect(posted).toHaveLength(1);
        expect(posted[0].body.answers.scheduledSlot).toBe(AFTERNOON);
        expect(new Date(posted[0].body.answers.scheduledDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })).toBe('2026-12-24');
    });

    test('an express booking is sent without a slot and shown as express', async ({ page, customer }) => {
        await freezeClock(page, ist('2026-12-21T12:00:00'));
        await toFinalOffer(page);
        await toSchedule(page);
        await page.getByText('Express Pickup', { exact: true }).click();
        await toPayment(page).click();
        await page.getByPlaceholder('username@bank').fill('asha.tester@okaxis');
        await confirmOrder(page).click();
        await expect(page).toHaveURL(/\/orders$/);
        const posted = (await callsFor(customer.id)).find(c => c.method === 'POST' && c.path === '/api/orders');
        expect(posted?.body.answers).toMatchObject({ isExpress: true, scheduledSlot: '' });
        await expect(page.getByText(/Express Pickup \(3 Hours\)/)).toBeVisible();
    });
});
