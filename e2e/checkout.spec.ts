// The sell booking checkout (components/sell/FinalQuote.tsx): pickup address and pincode, service area, how the
// customer is paid, and placing the order. Every backend call goes to the mock backend.
import { test, expect } from './support/test';
import { callsFor, setUserState, userState } from './support/mock';
import {
    addressBox, confirmOrder, continueToSchedule, fillAddress, freezeClock, ist, pincodeBox, slot, toFinalOffer, toPayment, toSchedule,
} from './support/booking';
import serviceArea from './fixtures/service-area.json';

test.beforeEach(async ({ page }) => {
    // 9:30 AM on a Monday: both of today's slots are open.
    await freezeClock(page, ist('2026-12-21T09:30:00'));
});

test.describe('pickup address and service area', () => {
    test('Continue needs an address (or a pinned location) and a valid pincode', async ({ page, customer }) => {
        await toFinalOffer(page);
        await page.getByRole('button', { name: /Book Free Pickup/ }).click();
        await expect(continueToSchedule(page)).toBeDisabled();

        await addressBox(page).fill('12, 4th Cross, Koramangala');
        await expect(continueToSchedule(page)).toBeEnabled();

        // No pincode: pressing on shows what is missing and stays on the page.
        await continueToSchedule(page).click();
        await expect(page.getByText('Enter the 6-digit pincode.')).toBeVisible();

        await pincodeBox(page).fill('5600');
        await expect(page.getByText('A pincode has 6 digits; this has 4.')).toBeVisible();
        await pincodeBox(page).fill('012345');
        await expect(page.getByText('Indian pincodes do not start with 0.')).toBeVisible();
        // Only digits are kept.
        await pincodeBox(page).fill('56-ab0');
        await expect(pincodeBox(page)).toHaveValue('560');
        await pincodeBox(page).fill('560034');
        await expect(page.getByRole('heading', { name: 'Pickup Location' })).toBeVisible();
        expect((await callsFor(customer.id)).filter(c => c.path === '/api/cities/pincode-availability')).toHaveLength(0);

        await continueToSchedule(page).click();
        await expect(page.getByRole('heading', { name: 'Schedule Pickup' })).toBeVisible();
    });

    test('a pincode message waits until the field is left', async ({ page }) => {
        await toFinalOffer(page);
        await page.getByRole('button', { name: /Book Free Pickup/ }).click();
        await pincodeBox(page).fill('56');
        await expect(page.getByText(/A pincode has 6 digits/)).toHaveCount(0);
        await addressBox(page).click();
        await expect(page.getByText('A pincode has 6 digits; this has 2.')).toBeVisible();
    });

    test('an unserved pincode offers to notify the customer and records the request', async ({ page, customer }) => {
        await toFinalOffer(page);
        await fillAddress(page, serviceArea.unservedExample);
        await continueToSchedule(page).click();

        await expect(page.getByRole('heading', { name: 'Area Not Serviceable' })).toBeVisible();
        await expect(page.getByText(serviceArea.unservedExample, { exact: true })).toBeVisible();
        const send = page.getByRole('button', { name: 'Send Request' });
        await expect(send).toBeDisabled();
        await page.getByPlaceholder('9876543210').fill('98765abc');
        await expect(send).toBeDisabled(); // only digits are kept: 5 so far
        await page.getByPlaceholder('9876543210').fill('9876543210');
        await send.click();
        await expect(page.getByText('Request Received!')).toBeVisible();
        await page.getByRole('button', { name: 'Done' }).click();
        await expect(page.getByRole('heading', { name: 'Pickup Location' })).toBeVisible();

        const { serviceRequests } = await userState(customer.id);
        expect(serviceRequests).toEqual([expect.objectContaining({ pincode: serviceArea.unservedExample, phone: '9876543210' })]);
    });

    test('"Change Pincode" closes the notice and a served pincode then goes through', async ({ page }) => {
        await toFinalOffer(page);
        await fillAddress(page, serviceArea.unservedExample);
        await continueToSchedule(page).click();
        await page.getByRole('button', { name: 'Change Pincode' }).click();
        await expect(page.getByRole('heading', { name: 'Area Not Serviceable' })).toHaveCount(0);
        await pincodeBox(page).fill(serviceArea.servedPincodes[0]);
        await continueToSchedule(page).click();
        await expect(page.getByRole('heading', { name: 'Schedule Pickup' })).toBeVisible();
    });

    test('when the service-area check itself fails, the booking carries on (documented fallback)', async ({ page }) => {
        await toFinalOffer(page);
        await fillAddress(page, serviceArea.availabilityErrorPincode);
        await continueToSchedule(page).click();
        await expect(page.getByRole('heading', { name: 'Schedule Pickup' })).toBeVisible();
    });

    test.describe('with the browser location', () => {
        test.use({ geolocation: { latitude: 12.9352, longitude: 77.6245 }, permissions: ['geolocation'] });

        test('"Detect My Location" fills the address and pincode from the map lookup', async ({ page }) => {
            await toFinalOffer(page);
            await page.getByRole('button', { name: /Book Free Pickup/ }).click();
            await page.getByRole('button', { name: 'Detect My Location' }).click();
            await expect(page.getByRole('button', { name: 'Location Captured' })).toBeVisible();
            await expect(addressBox(page)).toHaveValue(/E2E Test Street, Koramangala/);
            await expect(pincodeBox(page)).toHaveValue('560034');
            await continueToSchedule(page).click();
            await expect(page.getByRole('heading', { name: 'Schedule Pickup' })).toBeVisible();
        });
    });
});

test.describe('how the customer is paid', () => {
    test('UPI ID is required and must look like name@bank', async ({ page, customer }) => {
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, '10:00 AM - 02:00 PM').click();
        await toPayment(page).click();

        await confirmOrder(page).click();
        await expect(page.getByText('Enter your UPI ID, like name@okbank.')).toBeVisible();
        await page.getByPlaceholder('username@bank').fill('not a upi');
        await expect(page.getByText('Check the UPI ID, like name@okbank.')).toBeVisible();
        expect((await callsFor(customer.id)).filter(c => c.method === 'POST' && c.path === '/api/orders')).toHaveLength(0);
    });

    test('bank transfer needs the holder name, a 9-18 digit account and a valid IFSC', async ({ page, customer }) => {
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, '03:00 PM - 07:00 PM').click();
        await toPayment(page).click();
        await page.getByRole('button', { name: /Bank Account Transfer/ }).click();
        await confirmOrder(page).click();
        await expect(page.getByText("Enter the account holder's name.")).toBeVisible();
        await expect(page.getByText('Enter the account number.')).toBeVisible();
        await expect(page.getByText('Enter the IFSC code.')).toBeVisible();

        await page.getByPlaceholder('Enter full name').fill('A');
        await page.getByPlaceholder('Enter account number').fill('12ab34');
        await expect(page.getByPlaceholder('Enter account number')).toHaveValue('1234');
        await page.getByPlaceholder('SBIN0012345').fill('sbin1234567');
        await expect(page.getByText("Enter the account holder's name with at least 2 letters.")).toBeVisible();
        await expect(page.getByText('An account number has 9 to 18 digits.')).toBeVisible();
        await expect(page.getByText(/Check the IFSC/)).toBeVisible();

        await page.getByPlaceholder('Enter full name').fill('Asha Tester');
        await page.getByPlaceholder('Enter account number').fill('123456789012');
        await page.getByPlaceholder('SBIN0012345').fill('sbin0001234');
        await expect(page.getByPlaceholder('SBIN0012345')).toHaveValue('SBIN0001234');
        await confirmOrder(page).click();
        await expect(page).toHaveURL(/\/orders$/);

        const posted = (await callsFor(customer.id)).find(c => c.method === 'POST' && c.path === '/api/orders');
        expect(posted?.body.answers).toMatchObject({
            paymentMethod: 'bank_transfer', bankAccount: '123456789012', bankIfsc: 'SBIN0001234', bankAccountName: 'Asha Tester',
        });
        expect(posted?.body.answers.upiId).toBeUndefined();
    });

    test('a gift voucher needs no payout details', async ({ page, customer }) => {
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, '10:00 AM - 02:00 PM').click();
        await toPayment(page).click();
        await page.getByRole('button', { name: /Amazon Pay Gift Voucher/ }).click();
        await confirmOrder(page).click();
        await expect(page).toHaveURL(/\/orders$/);
        const posted = (await callsFor(customer.id)).find(c => c.method === 'POST' && c.path === '/api/orders');
        expect(posted?.body.answers).toMatchObject({ paymentMethod: 'amazon_voucher' });
        expect(posted?.body.answers.upiId).toBeUndefined();
    });

    test('the payout page never offers to be paid in cash', async ({ page }) => {
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, '10:00 AM - 02:00 PM').click();
        await toPayment(page).click();
        await expect(page.getByRole('heading', { name: 'Choose How You Get Paid' })).toBeVisible();
        await expect(page.getByRole('main').getByText(/\bcash\b/i)).toHaveCount(0);
    });
});

test.describe('placing the order', () => {
    test('happy path: books the pickup, sends the answers and shows the order', async ({ page, customer }) => {
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, '10:00 AM - 02:00 PM').click();
        await toPayment(page).click();
        await page.getByPlaceholder('username@bank').fill('asha.tester@okaxis');
        await confirmOrder(page).click();
        await expect(page).toHaveURL(/\/orders$/);

        const posted = (await callsFor(customer.id)).find(c => c.method === 'POST' && c.path === '/api/orders');
        expect(posted?.body).toMatchObject({
            device: 'Apple iPhone 13',
            variant: '4 GB / 128 GB',
            address: '12, 4th Cross, Koramangala 5th Block, Bengaluru',
            pincode: '560034',
            answers: {
                deviceCategory: 'smartphone', paymentMethod: 'upi', upiId: 'asha.tester@okaxis',
                scheduledSlot: '10:00 AM - 02:00 PM', isExpress: false, icloud_lock: 'not_locked',
                functional_issues: ['battery_health_high'],
            },
        });

        await expect(page.getByRole('heading', { name: 'My Orders' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Apple iPhone 13 (4 GB / 128 GB)' })).toBeVisible();
        await expect(page.getByText('Order placed', { exact: true })).toBeVisible();
    });

    test('a guest is asked to sign up, with required fields and email/phone formats checked', async ({ page }) => {
        // No `customer` fixture: not signed in.
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, '10:00 AM - 02:00 PM').click();
        await toPayment(page).click();
        await page.getByPlaceholder('username@bank').fill('guest@okaxis');
        await confirmOrder(page).click();

        await expect(page.getByRole('heading', { name: 'Confirm Your Pickup' })).toBeVisible();
        const submit = page.getByRole('button', { name: 'Confirm Pickup & Complete' });
        await expect(submit).toBeDisabled(); // name and a 10-digit mobile first
        await page.getByPlaceholder('e.g. Rahul Sharma').fill('Guest Tester');
        await page.getByPlaceholder('9876543210').fill('98-76-54');
        await expect(page.getByPlaceholder('9876543210')).toHaveValue('987654');
        await expect(submit).toBeDisabled();
        await page.getByPlaceholder('9876543210').fill('9876543210');
        await expect(submit).toBeEnabled();

        const email = page.getByPlaceholder('name@example.com');
        await email.fill('not-an-email');
        await page.getByPlaceholder('••••••••').fill('secret123');
        await submit.click();
        // The browser refuses the form: the email is not an address, so nothing is sent.
        expect(await email.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).toBe(true);
        await expect(page.getByRole('heading', { name: 'Confirm Your Pickup' })).toBeVisible();

        await page.getByRole('button', { name: 'Sign In', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
        await expect(page.getByPlaceholder('e.g. Rahul Sharma')).toHaveCount(0);
    });

    test('a refused booking keeps the customer on the page and says why', async ({ page, customer }) => {
        await setUserState(customer.id, { failPlaceOrder: 'Invalid: this pickup slot is no longer available' });
        await toFinalOffer(page);
        await toSchedule(page);
        await slot(page, '10:00 AM - 02:00 PM').click();
        await toPayment(page).click();
        await page.getByPlaceholder('username@bank').fill('asha.tester@okaxis');
        await confirmOrder(page).click();
        await expect(page.getByText(/no longer available/)).toBeVisible();
        await expect(page).not.toHaveURL(/\/login/);
    });
});
