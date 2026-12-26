// Steps of the sell flow (components/sell/SellWizard.tsx and its steps) as small helpers, by role and visible text.
import { expect, type Page } from '@playwright/test';

export async function openSell(page: Page) {
    await page.goto('/sell?category=smartphone');
    await expect(page.getByRole('heading', { name: 'Select your Brand' })).toBeVisible();
}

/** Brand → model → variant, ending on "Your Device Value" (the max value). `variant` as the button shows it. */
export async function pickDevice(page: Page, brand: string, model: string, variant?: string) {
    await page.getByRole('button', { name: new RegExp(`${brand}$`) }).click();
    await expect(page.getByRole('heading', { name: 'Select Model' })).toBeVisible();
    await page.getByRole('button').filter({ hasText: new RegExp(`^${escape(model)}$`) }).click();
    if (variant) {
        await expect(page.getByRole('heading', { name: 'Select Variant' })).toBeVisible();
        await page.getByRole('button').filter({ hasText: new RegExp(`^${escape(variant)}$`) }).click();
    }
    await expect(page.getByRole('heading', { name: 'Your Device Value' })).toBeVisible();
}

export const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** An answer button of the current step, by its label (the description that follows is ignored). */
export const option = (page: Page, label: string) =>
    page.getByRole('button', { name: new RegExp(`^${escape(label)}(\\s|$)`) });

export const continueButton = (page: Page) => page.getByRole('button', { name: 'Continue', exact: true });

/**
 * Presses Continue and waits until the step's answers have left the page. The questions slide out before the next ones
 * slide in (AnimatePresence mode="wait") while the heading changes at once, so without this wait a click on
 * "Flawless" could land on the old step's button of the same name.
 */
export async function continueStep(page: Page) {
    const firstAnswer = await page.getByRole('main').getByRole('button').first().elementHandle();
    await continueButton(page).click();
    await firstAnswer?.waitForElementState('hidden');
}

export async function stepTitle(page: Page, title: string) {
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^${escape(title)}`) })).toBeVisible();
}

export type PhoneAnswers = {
    screen?: string;
    body?: string;
    issues?: string[];
    /** iPhones only: 'Battery Health < 85%' or 'Battery Health > 85%'. */
    batteryHealth?: string;
    /** iPhones only. */
    icloud?: 'Not locked' | 'Still locked';
    purchase?: string;
    accessories?: string[];
    age?: string;
};

export const DEFAULT_ANSWERS: Required<Omit<PhoneAnswers, 'batteryHealth' | 'icloud'>> = {
    screen: 'Flawless',
    body: 'Flawless',
    issues: [],
    purchase: 'Purchased in India',
    accessories: ['Original Charger', 'Original Box'],
    age: 'No warranty',
};

/** Answers every step of a phone's questionnaire and ends on the final offer. */
export async function answerPhone(page: Page, answers: PhoneAnswers = {}, { apple = false } = {}) {
    const a = { ...DEFAULT_ANSWERS, ...answers };
    await page.getByRole('button', { name: 'Get Exact Value' }).click();

    await stepTitle(page, 'Tell us more about your device');
    await option(page, a.screen).click();
    await continueStep(page);

    await stepTitle(page, 'Body Condition');
    await option(page, a.body).click();
    await continueStep(page);

    if (apple) {
        await stepTitle(page, 'iCloud / Apple ID Lock');
        await option(page, answers.icloud ?? 'Not locked').click();
        await continueStep(page);
    }

    await stepTitle(page, 'Functional Problems');
    if (apple) await option(page, answers.batteryHealth ?? 'Battery Health > 85%').click();
    for (const issue of a.issues) await option(page, issue).click();
    await continueStep(page);

    await stepTitle(page, 'Device Details');
    await option(page, a.purchase).click();
    for (const item of a.accessories) await option(page, item).click();
    await option(page, a.age).click();
    await continueStep(page);

    await expect(page.getByText('Your Final Offer')).toBeVisible();
}

/** The final offer as a number, once it has loaded. */
export async function finalOffer(page: Page): Promise<number> {
    const price = page.getByText(/^₹[\d,]+$/).first();
    await expect(price).toBeVisible();
    return Number((await price.innerText()).replace(/[^\d]/g, ''));
}
