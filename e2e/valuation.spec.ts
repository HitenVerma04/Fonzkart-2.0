// Device valuation: brand → model → variant → condition questionnaire → final offer (components/sell/*).
// The offer is the mock backend's quote (e2e/mock-backend/pricing.cjs), so each test knows the exact price to expect.
import { test, expect } from './support/test';
import { answerPhone, continueButton, continueStep, finalOffer, openSell, option, pickDevice, stepTitle } from './support/sell';
import { callsFor } from './support/mock';
import { quote } from './mock-backend/pricing.cjs';

test.describe('device valuation', () => {
    test('happy path: Android phone, max value, questionnaire, exact offer', async ({ page, customer }) => {
        await openSell(page);
        await pickDevice(page, 'Samsung', 'Galaxy S21', '8 GB / 256 GB');

        // The max value is the variant's base price, before any question.
        await expect(page.getByText('Samsung Galaxy S21 (8 GB / 256 GB)')).toBeVisible();
        await expect(page.getByText('₹20,000')).toBeVisible();

        await answerPhone(page, { screen: 'Good', issues: ['WiFi'] });
        const expected = quote('Samsung Galaxy S21', '8 GB / 256 GB', {
            physical_condition: 'good', body_condition: 'flawless', functional_issues: ['wifi'],
            accessories: ['charger', 'box'], purchase_location: 'india', warranty: 'no',
        });
        expect(expected).toBe(17400);
        expect(await finalOffer(page)).toBe(expected);
        await expect(page.getByRole('heading', { name: 'Best Price for your Samsung Galaxy S21' })).toBeVisible();

        // The website asked the backend for the quote with exactly the answers given.
        const quoteCall = (await callsFor(customer.id)).find(c => c.path === '/api/orders/quote');
        expect(quoteCall?.body).toMatchObject({
            device: 'Samsung Galaxy S21',
            variant: '8 GB / 256 GB',
            answers: { physical_condition: 'good', body_condition: 'flawless', functional_issues: ['wifi'], warranty: 'no' },
        });
    });

    test('going back and changing answers changes the price', async ({ page }) => {
        await openSell(page);
        await pickDevice(page, 'OnePlus', 'OnePlus 11', '8 GB / 128 GB');
        await answerPhone(page);
        const first = await finalOffer(page);
        expect(first).toBe(22000);

        await page.getByRole('button', { name: 'Recalculate Value' }).click();
        await stepTitle(page, 'Tell us more about your device');
        await option(page, 'Below Average').click();
        await continueStep(page);
        await option(page, 'Average').click();
        await continueStep(page);
        await stepTitle(page, 'Functional Problems');
        await option(page, 'Speaker').click();
        await option(page, 'Charging Port').click();
        await continueStep(page);
        await option(page, 'Purchased in India').click();
        await option(page, 'No warranty').click();
        await continueStep(page);

        const second = await finalOffer(page);
        expect(second).toBe(quote('OnePlus 11', '8 GB / 128 GB', {
            physical_condition: 'below_average', body_condition: 'average', functional_issues: ['speaker', 'charging_port'],
            accessories: [], purchase_location: 'india', warranty: 'no',
        }));
        expect(second).toBeLessThan(first);
    });

    test('the browser Back button walks back through the steps and a new variant gives a new max value', async ({ page }) => {
        await openSell(page);
        await pickDevice(page, 'Samsung', 'Galaxy S21', '8 GB / 128 GB');
        await expect(page.getByText('₹18,000')).toBeVisible();

        await page.goBack();
        await expect(page.getByRole('heading', { name: 'Select Variant' })).toBeVisible();
        await page.getByRole('button').filter({ hasText: /^8 GB \/ 256 GB$/ }).click();
        await expect(page.getByText('₹20,000')).toBeVisible();
    });

    test('every single-choice question is required before Continue', async ({ page }) => {
        await openSell(page);
        await pickDevice(page, 'Samsung', 'Galaxy S21', '8 GB / 128 GB');
        await page.getByRole('button', { name: 'Get Exact Value' }).click();

        await stepTitle(page, 'Tell us more about your device');
        await expect(continueButton(page)).toBeDisabled();
        await option(page, 'Good').click();
        await expect(continueButton(page)).toBeEnabled();
        await continueStep(page);

        await stepTitle(page, 'Body Condition');
        await expect(continueButton(page)).toBeDisabled();
        await option(page, 'Flawless').click();
        await continueStep(page);

        // Functional problems are optional on an Android phone.
        await stepTitle(page, 'Functional Problems');
        await expect(continueButton(page)).toBeEnabled();
        await continueStep(page);

        // Device details: where it was bought and its age are both required; accessories are not.
        await stepTitle(page, 'Device Details');
        await expect(continueButton(page)).toBeDisabled();
        await option(page, 'Purchased in India').click();
        await expect(continueButton(page)).toBeDisabled();
        await option(page, '3 - 6 Months').click();
        await expect(continueButton(page)).toBeEnabled();
    });

    test('battery health is asked only for an iPhone, and one choice is required', async ({ page }) => {
        await openSell(page);
        await pickDevice(page, 'Apple', 'iPhone 13', '128 GB');
        await page.getByRole('button', { name: 'Get Exact Value' }).click();
        await option(page, 'Flawless').click();
        await continueStep(page);
        await option(page, 'Flawless').click();
        await continueStep(page);

        await stepTitle(page, 'iCloud / Apple ID Lock');
        await option(page, 'Not locked').click();
        await continueStep(page);

        await stepTitle(page, 'Functional Problems');
        await expect(page.getByText('Choose your battery health (one is required).')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Battery', exact: true })).toHaveCount(0); // replaced by the two battery health choices
        await expect(continueButton(page)).toBeDisabled();

        // Exactly one of the two: picking the other replaces the first.
        await option(page, 'Battery Health < 85%').click();
        await expect(continueButton(page)).toBeEnabled();
        await option(page, 'Battery Health > 85%').click();
        await expect(continueButton(page)).toBeEnabled();
        // The summary beside the questions lists only the latest choice.
        await expect(page.getByRole('listitem').filter({ hasText: 'Battery Health > 85%' })).toHaveCount(1);
        await expect(page.getByRole('listitem').filter({ hasText: 'Battery Health < 85%' })).toHaveCount(0);
    });

    test('an Android phone keeps the plain Battery problem and no battery health question', async ({ page }) => {
        await openSell(page);
        await pickDevice(page, 'Samsung', 'Galaxy S21', '8 GB / 128 GB');
        await page.getByRole('button', { name: 'Get Exact Value' }).click();
        await option(page, 'Flawless').click();
        await continueStep(page);
        await option(page, 'Flawless').click();
        await continueStep(page);
        await stepTitle(page, 'Functional Problems');
        await expect(page.getByRole('button', { name: 'Battery', exact: true })).toBeVisible();
        await expect(page.getByText(/Battery Health [<>] 85%/)).toHaveCount(0);
        await expect(page.getByText('iCloud / Apple ID Lock')).toHaveCount(0);
    });

    test('an iPhone still locked to iCloud cannot continue', async ({ page }) => {
        await openSell(page);
        await pickDevice(page, 'Apple', 'iPhone 13', '128 GB');
        await page.getByRole('button', { name: 'Get Exact Value' }).click();
        await option(page, 'Flawless').click();
        await continueStep(page);
        await option(page, 'Flawless').click();
        await continueStep(page);
        await option(page, 'Still locked').click();
        const stop = page.getByRole('alert').filter({ hasText: 'still locked to an Apple ID' });
        await expect(stop).toBeVisible();
        await expect(continueButton(page)).toBeDisabled();
        await option(page, 'Not locked').click();
        await expect(stop).toHaveCount(0);
        await expect(continueButton(page)).toBeEnabled();
    });

    test('a battery health below 85% lowers an iPhone offer', async ({ page }) => {
        await openSell(page);
        await pickDevice(page, 'Apple', 'iPhone 13', '256 GB');
        await answerPhone(page, { batteryHealth: 'Battery Health < 85%' }, { apple: true });
        expect(await finalOffer(page)).toBe(quote('Apple iPhone 13', '4 GB / 256 GB', {
            physical_condition: 'flawless', body_condition: 'flawless', functional_issues: ['battery_health_low'],
            accessories: ['charger', 'box'], purchase_location: 'india', warranty: 'no',
        }));
    });

    test('a folding phone with one variant skips the variant step and asks the fold check', async ({ page }) => {
        await openSell(page);
        await page.getByRole('button', { name: /Samsung$/ }).click();
        await page.getByRole('button').filter({ hasText: /^Galaxy Z Flip 8$/ }).click();
        // One variant: chosen for the customer, straight to the max value.
        await expect(page.getByRole('heading', { name: 'Your Device Value' })).toBeVisible();
        await expect(page.getByText('₹52,000')).toBeVisible();
        await page.getByRole('button', { name: 'Get Exact Value' }).click();
        await option(page, 'Flawless').click();
        await continueStep(page);
        await option(page, 'Flawless').click();
        await continueStep(page);
        await stepTitle(page, 'Fold & Flip Check');
        await expect(continueButton(page)).toBeDisabled();
        await option(page, 'Working fine').click();
        await expect(continueButton(page)).toBeDisabled();
        await option(page, 'Loose or does not open properly').click();
        await expect(continueButton(page)).toBeEnabled();
    });

    test('model search narrows the list and says when nothing matches', async ({ page }) => {
        await openSell(page);
        await page.getByRole('button', { name: /Apple$/ }).click();
        const search = page.getByPlaceholder('Search your model (e.g. iPhone 13, S23)...');
        await search.fill('pro');
        await expect(page.getByRole('button').filter({ hasText: /^iPhone 13 Pro$/ })).toBeVisible();
        await expect(page.getByRole('button').filter({ hasText: /^iPhone 13$/ })).toHaveCount(0);
        await search.fill('nokia 3310');
        await expect(page.getByText('No models found')).toBeVisible();
    });
});
