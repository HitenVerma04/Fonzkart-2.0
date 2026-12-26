// The booking steps after the final offer (components/sell/FinalQuote.tsx): address → schedule → how you get paid.
import { expect, type Page } from '@playwright/test';
import { answerPhone, openSell, pickDevice } from './sell';

/** A fixed moment in India (the tests run with timezoneId Asia/Kolkata). 2026-12-21 is a Monday. */
export const ist = (isoLocal: string) => new Date(`${isoLocal}+05:30`);

/** Freezes the page's clock (timers keep running, so animations still finish). Call before the first page.goto. */
export async function freezeClock(page: Page, at: Date) {
    await page.clock.setFixedTime(at);
}

/** From the sell page to the final offer of an iPhone 13 128 GB with the default answers. */
export async function toFinalOffer(page: Page) {
    await openSell(page);
    await pickDevice(page, 'Apple', 'iPhone 13', '128 GB');
    await answerPhone(page, {}, { apple: true });
}

export const addressBox = (page: Page) => page.getByPlaceholder('House No, Street Area, Landmark, City, Pincode...');
export const pincodeBox = (page: Page) => page.getByPlaceholder('e.g. 560032');
export const continueToSchedule = (page: Page) => page.getByRole('button', { name: 'Continue to Schedule' });
export const toPayment = (page: Page) => page.getByRole('button', { name: 'Choose How You Get Paid' });
export const confirmOrder = (page: Page) => page.getByRole('button', { name: 'Confirm & Complete Order' });
export const slot = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true });
export const day = (page: Page, weekday: string, date: number) => page.getByRole('button', { name: `${weekday} ${date}`, exact: true });

export async function fillAddress(page: Page, pincode: string, address = '12, 4th Cross, Koramangala 5th Block, Bengaluru') {
    await page.getByRole('button', { name: /Book Free Pickup/ }).click();
    await expect(page.getByRole('heading', { name: 'Pickup Location' })).toBeVisible();
    await addressBox(page).fill(address);
    await pincodeBox(page).fill(pincode);
}

export async function toSchedule(page: Page, pincode = '560034') {
    await fillAddress(page, pincode);
    await continueToSchedule(page).click();
    await expect(page.getByRole('heading', { name: 'Schedule Pickup' })).toBeVisible();
}
