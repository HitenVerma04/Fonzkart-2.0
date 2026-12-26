// My Orders (app/orders, components/orders/OrderCard + OrderStepper): the tracker and the payment status as the
// backend reports the order and its payout. The mock backend's orders come from e2e/fixtures/orders.json and are
// changed between reloads, as the live backend would after a RazorpayX webhook.
import type { Page } from '@playwright/test';
import { test, expect } from './support/test';
import { orderFor, setOrders } from './support/mock';

/** Opens My Orders and the first sell order's details. */
async function openOrder(page: Page) {
    await page.goto('/orders');
    await expect(page.getByRole('heading', { name: 'My Orders' })).toBeVisible();
    await page.getByRole('heading', { name: 'Apple iPhone 13 (128 GB)' }).click();
    await expect(page.getByText('Payment Status')).toBeVisible();
}

const paymentStatus = (page: Page) => page.getByText('Payment Status').locator('xpath=following-sibling::span');
const trackerStep = (page: Page, label: string) => page.getByRole('listitem').filter({ has: page.getByText(label, { exact: true }) });

test.describe('payout status on My Orders', () => {
    test('signed out: My Orders sends the visitor to sign in', async ({ page }) => {
        await page.goto('/orders');
        await expect(page).toHaveURL(/\/login/);
    });

    test('no orders yet: an empty state with a way to sell', async ({ page, customer }) => {
        await setOrders(customer.id, []);
        await page.goto('/orders');
        await expect(page.getByText('No orders yet')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Sell Now' })).toHaveAttribute('href', '/sell');
    });

    test('a new order: placed, payment by UPI still to come', async ({ page, customer }) => {
        await setOrders(customer.id, [orderFor('placed')]);
        await openOrder(page);
        await expect(page.getByText('Order placed', { exact: true }).first()).toBeVisible();
        await expect(paymentStatus(page)).toHaveText('Pending — ₹24,500 by UPI');
        await expect(trackerStep(page, 'Payment')).toContainText('By UPI');
        await expect(page.getByText('Payout Method')).toBeVisible();
        await expect(page.getByText('upi (e2e.customer@okaxis)')).toBeVisible();
    });

    test('executive assigned: the tracker names them and shows their number', async ({ page, customer }) => {
        await setOrders(customer.id, [orderFor('assigned')]);
        await openOrder(page);
        await expect(page.getByText('Executive assigned').first()).toBeVisible();
        await expect(page.getByText('Your pickup executive:')).toBeVisible();
        await expect(page.getByRole('link', { name: '+919000000001' })).toHaveAttribute('href', 'tel:+919000000001');
        await expect(trackerStep(page, 'Executive assigned')).toContainText('Ravi Kumar');
    });

    test('due → sending → paid as the backend updates the payout', async ({ page, customer }) => {
        await setOrders(customer.id, [orderFor('payout-due')]);
        await openOrder(page);
        await expect(page.getByText('Picked up', { exact: true }).first()).toBeVisible();
        await expect(paymentStatus(page)).toHaveText('Pending — ₹24,500 by UPI');
        await expect(trackerStep(page, 'Payment')).toContainText('₹24,500 due by UPI');
        await expect(trackerStep(page, 'Picked up')).toContainText('Final price ₹24,500');
        // The sale invoice is there once the device is picked up.
        await expect(page.getByRole('link', { name: /Download sale invoice/ })).toHaveAttribute('href', /\/invoice\/order\/e2e-order-1\?as=customer/);

        await setOrders(customer.id, [orderFor('payout-sending')]);
        await openOrder(page);
        await expect(paymentStatus(page)).toHaveText('On its way — ₹24,500 by UPI');
        await expect(trackerStep(page, 'Payment')).toContainText('₹24,500 due by UPI');

        await setOrders(customer.id, [orderFor('payout-paid')]);
        await openOrder(page);
        await expect(paymentStatus(page)).toHaveText(/^Paid ₹24,500 by UPI on /);
        await expect(trackerStep(page, 'Payment')).toContainText(/₹24,500 paid by UPI on 20\/12\/2026/);
        // The next step (hub) is now the current one.
        await expect(trackerStep(page, 'Delivered to hub')).toBeVisible();
    });

    test('a failed payout shows as delayed, without the bank\'s error', async ({ page, customer }) => {
        // Staff retry a failed transfer; the customer is told it is delayed, never the bank\'s error.
        await setOrders(customer.id, [orderFor('payout-failed')]);
        await openOrder(page);
        await expect(paymentStatus(page)).toHaveText(/^Delayed — ₹24,500 by UPI\. Our team is retrying it/);
        await expect(page.getByText(/BENEFICIARY_BANK_DOWN|Beneficiary bank/)).toHaveCount(0);
    });

    test('a completed order: paid and delivered to the hub', async ({ page, customer }) => {
        await setOrders(customer.id, [orderFor('completed-paid')]);
        await openOrder(page);
        await expect(page.getByText('Completed', { exact: true })).toBeVisible();
        await expect(paymentStatus(page)).toHaveText(/^Paid ₹24,500 by UPI/);
        // The executive's details are no longer shown once the order is done.
        await expect(page.getByText('Your pickup executive:')).toHaveCount(0);
    });

    test('a cancelled pickup shows the reason and no payment is due', async ({ page, customer }) => {
        await setOrders(customer.id, [orderFor('order-failed')]);
        await openOrder(page);
        await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
        await expect(page.getByText('This pickup was cancelled.')).toBeVisible();
        await expect(page.getByText(/Reason: Customer not reachable at the address/)).toBeVisible();
        await expect(paymentStatus(page)).toHaveText('Not applicable');
    });

    test('a revised price under review shows both prices', async ({ page, customer }) => {
        await setOrders(customer.id, [orderFor('price-review')]);
        await page.goto('/orders');
        await expect(page.getByText('Revised Offer')).toBeVisible();
        await expect(page.getByText('₹21,000').first()).toBeVisible();
        await page.getByRole('heading', { name: 'Apple iPhone 13 (128 GB)' }).click();
        await expect(trackerStep(page, 'Price review')).toContainText('Revised offer ₹21,000 (quoted ₹24,500) is waiting for approval');
    });

    test('an express order is labelled as express', async ({ page, customer }) => {
        await setOrders(customer.id, [orderFor('express')]);
        await page.goto('/orders');
        await expect(page.getByText(/Express Pickup \(3 Hours\)/)).toBeVisible();
    });
});
