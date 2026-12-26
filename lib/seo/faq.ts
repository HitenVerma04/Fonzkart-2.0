// The questions on the model landing pages. The same list is shown on the page and sent as FAQPage JSON-LD, so the
// two never differ. Every answer states only what the service does today (see the refund, cancellation and about
// pages); payouts are online only, by UPI or bank transfer.
import { inr } from './site';

export type FaqItem = { question: string; answer: string };

export function sellModelFaq(input: { deviceName: string; maxValue: number | null; bestVariant: string | null }): FaqItem[] {
    const { deviceName, maxValue, bestVariant } = input;
    const priceAnswer = maxValue
        ? `Up to ${inr(maxValue)}${bestVariant ? ` for the ${bestVariant} variant` : ''}, when it is in like-new condition, works fully and comes with its box and bill. Your exact price depends on the storage, the condition, how old it is and what comes with it. Answer a few questions to see your quote.`
        : `Answer a few questions about your ${deviceName} to see your quote. The price depends on the storage, the condition, how old it is and what comes with it.`;
    return [
        { question: `How much can I get for my ${deviceName}?`, answer: priceAnswer },
        {
            question: 'How is the final price decided?',
            answer: 'Our executive checks the phone at your door. If it matches your answers, you get the price you were quoted. If something is different, the executive shows you a revised price; you can accept it, or say no and keep your phone at no charge.',
        },
        {
            question: 'How do I get paid?',
            answer: 'Online, by UPI or bank transfer, as soon as the phone has been checked and before the executive leaves with it.',
        },
        {
            question: 'Is pickup free?',
            answer: 'Yes. Pickup at your door is free in the areas we serve. Enter your pincode while booking to check that we pick up near you.',
        },
        {
            question: `What should I do before I hand over my ${deviceName}?`,
            answer: 'Back up your data, sign out of your Apple ID or Google account (turn off Find My on an iPhone), and take out your SIM and memory card. Then reset the phone to factory settings.',
        },
        {
            question: 'Does a missing box, bill or charger matter?',
            answer: 'A little. The best price assumes the box and bill are there; without them the quote takes off a small amount and shows you how much.',
        },
    ];
}

export function refurbishedModelFaq(input: { deviceName: string; warrantyMonths: number[]; grades: string[] }): FaqItem[] {
    const { deviceName, warrantyMonths, grades } = input;
    const months = [...new Set(warrantyMonths.filter(m => m > 0))].sort((a, b) => a - b);
    const warranty = months.length === 0
        ? 'Each listing shows its warranty before you order.'
        : months.length === 1
            ? `Every ${deviceName} listed here comes with a ${months[0]}-month warranty from Fonzkart.`
            : `Between ${months[0]} and ${months[months.length - 1]} months, depending on the phone; each listing shows its warranty before you order.`;
    return [
        {
            question: `What condition is a refurbished ${deviceName} in?`,
            answer: `Each phone is checked and graded before it is listed${grades.length ? ` (${grades.join(', ')})` : ''}. The grade tells you how it looks; every grade works fully.`,
        },
        { question: 'Does it come with a warranty?', answer: warranty },
        {
            question: 'How do I pay?',
            answer: 'You pay when the phone is delivered to your door. We call you before delivery.',
        },
        {
            question: 'What is the difference between the grades?',
            answer: 'Superb looks like new with no visible marks. Good has light marks you may notice up close. Fair shows visible signs of use. All of them work perfectly.',
        },
    ];
}
