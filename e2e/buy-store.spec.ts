// The Buy store (app/buy, components/buy/BuyStore.tsx): what is listed, filters, the price to pay, and the cash on
// delivery checkout with its field checks. The multi-item screen guard cart (components/shop/CartCheckout.tsx) is
// not on the site yet (/screen-guard/cart redirects); its cart logic is covered by the Jest component test.
import { test, expect } from './support/test';
import { callsFor, userState } from './support/mock';
import store from './fixtures/buy-store.json';

const card = (page: import('@playwright/test').Page, name: string) => page.getByRole('article').filter({ has: page.getByRole('heading', { name }) });

test.describe('buy store', () => {
    test('lists only active devices in stock, with discounts and low-stock notes', async ({ page }) => {
        await page.goto('/buy');
        await expect(page.getByRole('heading', { name: 'Buy refurbished' })).toBeVisible();
        await expect(page.getByRole('article')).toHaveCount(3);
        await expect(page.getByRole('heading', { name: 'Hidden Phone' })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Sold Out Phone' })).toHaveCount(0);

        const iphone = card(page, 'Apple iPhone 13');
        await expect(iphone).toContainText('₹32,999');
        await expect(iphone).toContainText('₹49,900');
        await expect(iphone).toContainText('33% off'); // floor((49900 - 32999) / 49900 * 100)
        await expect(card(page, 'Samsung Galaxy S21')).toContainText('Only 2 left');
        // Selling at MRP: no discount badge and no struck-out price.
        await expect(card(page, 'OnePlus 11')).not.toContainText('% off');
        await expect(card(page, 'OnePlus 11')).toContainText('In stock');
    });

    test('filters by condition and brand, and says when nothing matches', async ({ page }) => {
        await page.goto('/buy');
        await page.getByRole('button', { name: 'Good', exact: true }).click();
        await expect(page.getByRole('article')).toHaveCount(1);
        await expect(page.getByText('Light marks you may notice up close.')).toBeVisible();
        await page.getByRole('combobox', { name: 'Brand' }).selectOption('Apple');
        await expect(page.getByText('No devices match. Try another condition or brand.')).toBeVisible();
        await page.getByRole('button', { name: 'All conditions' }).click();
        await expect(page.getByRole('article')).toHaveCount(1);
        await expect(card(page, 'Apple iPhone 13')).toBeVisible();
    });

    test('signed out: Buy now asks to sign in', async ({ page }) => {
        await page.goto('/buy');
        await card(page, 'OnePlus 11').getByRole('button', { name: 'Buy now' }).click();
        const dialog = page.getByRole('dialog', { name: 'Buy OnePlus 11' });
        await expect(dialog.getByText('Sign in to order this device.')).toBeVisible();
        await expect(dialog.getByRole('link', { name: 'Sign in to continue' })).toHaveAttribute('href', '/login');
    });

    test('checkout: every field is required and checked; closing drops the item', async ({ page, customer }) => {
        await page.goto('/buy');
        await card(page, 'Samsung Galaxy S21').getByRole('button', { name: 'Buy now' }).click();
        const dialog = page.getByRole('dialog', { name: 'Buy Samsung Galaxy S21' });
        await expect(dialog.getByText('To pay on delivery')).toBeVisible();
        await expect(dialog).toContainText('₹18,499');

        // The signed-in name is filled in; clear it to see every message.
        await dialog.getByPlaceholder('Full name').fill('');
        await dialog.getByRole('button', { name: 'Place order · cash on delivery' }).click();
        await expect(dialog.getByText('Enter your name.')).toBeVisible();
        await expect(dialog.getByText('Enter your 10-digit mobile number.')).toBeVisible();
        await expect(dialog.getByText('Enter your full address.')).toBeVisible();
        await expect(dialog.getByText('Enter the 6-digit pincode.')).toBeVisible();

        await dialog.getByPlaceholder('Full name').fill('Asha Tester');
        await dialog.getByPlaceholder('10-digit mobile number').fill('5123456789');
        await expect(dialog.getByText('Indian mobile numbers start with 6, 7, 8 or 9.')).toBeVisible();
        await dialog.getByPlaceholder('10-digit mobile number').fill('9999999999');
        await expect(dialog.getByText('Enter a real mobile number.')).toBeVisible();
        // A pasted +91 number is cleaned to its 10 digits.
        await dialog.getByPlaceholder('10-digit mobile number').fill('+91 98765 43210');
        await expect(dialog.getByPlaceholder('10-digit mobile number')).toHaveValue('9876543210');
        await dialog.getByPlaceholder('House / flat, street, area').fill('Flat 2');
        await expect(dialog.getByText('Add the house number, street and area so we can find you.')).toBeVisible();

        expect((await callsFor(customer.id)).filter(c => c.path === '/api/buy/orders' && c.method === 'POST')).toHaveLength(0);

        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test('checkout happy path: order placed for the listed price', async ({ page, customer }) => {
        await page.goto('/buy');
        await card(page, 'Apple iPhone 13').getByRole('button', { name: 'Buy now' }).click();
        const dialog = page.getByRole('dialog', { name: 'Buy Apple iPhone 13' });
        await dialog.getByPlaceholder('Full name').fill('Asha Tester');
        await dialog.getByPlaceholder('10-digit mobile number').fill('9876543210');
        await dialog.getByPlaceholder('House / flat, street, area').fill('12, 4th Cross, Koramangala 5th Block');
        await dialog.getByPlaceholder('6-digit pincode').fill('560034');
        await dialog.getByRole('button', { name: 'Place order · cash on delivery' }).click();

        await expect(dialog.getByRole('heading', { name: 'Order placed' })).toBeVisible();
        await expect(dialog).toContainText('₹32,999 · cash on delivery');
        await expect(dialog.getByRole('link', { name: 'See my orders' })).toHaveAttribute('href', '/orders');
        const { buyOrders } = await userState(customer.id);
        expect(buyOrders).toEqual([expect.objectContaining({ deviceId: 'rf-iphone-13', phone: '9876543210', pincode: '560034', price: 32999 })]);
    });

    // `customer` signs the browser in.
    test('checkout: the backend refusing the order shows its reason', async ({ page, customer }) => {
        expect(customer.id).toBeTruthy();
        await page.goto('/buy');
        await card(page, 'OnePlus 11').getByRole('button', { name: 'Buy now' }).click();
        const dialog = page.getByRole('dialog', { name: 'Buy OnePlus 11' });
        await dialog.getByPlaceholder('Full name').fill('Asha Tester');
        await dialog.getByPlaceholder('10-digit mobile number').fill('9876543210');
        await dialog.getByPlaceholder('House / flat, street, area').fill('12, 4th Cross, Koramangala 5th Block');
        await dialog.getByPlaceholder('6-digit pincode').fill(store.refusedPincode);
        await dialog.getByRole('button', { name: 'Place order · cash on delivery' }).click();
        await expect(dialog.getByText('We do not deliver to this pincode yet.')).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Place order · cash on delivery' })).toBeEnabled();
    });

    test('the screen guard cart is not open yet: /screen-guard/cart goes to the coming-soon page', async ({ page }) => {
        await page.goto('/screen-guard/cart');
        await expect(page).toHaveURL(/\/screen-guard$/);
    });
});
