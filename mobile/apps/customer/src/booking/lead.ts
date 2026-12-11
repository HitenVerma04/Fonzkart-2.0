// Booking a pickup from the offer: as soon as we have the customer's email (their account) and mobile, the order is
// saved as a lead (status pending_details, on the admin Leads screen), and the app goes straight on to the details
// screen (name, address, slot, payout), which books the pickup. A customer who stops there stays a lead.
import type { PlaceOrderInput, PlacedOrder } from '@fonzkart/api';
import type { QuoteDraft } from '../quoteDraft';

/** The lead: the device, its answers and the mobile number, without address or slot. */
export function leadInput(draft: QuoteDraft, pincode: string, phone: string): PlaceOrderInput {
  return {
    device: draft.modelName,
    variant: draft.variantName,
    address: '',
    pincode,
    location: null,
    answers: { ...draft.answers, phone, draft: true },
  };
}

/** The details screen for a lead saved from the offer (it shows the quote's device and picture). */
export function detailsRoute(placed: PlacedOrder, draft: QuoteDraft, pincode: string) {
  return {
    pathname: '/book' as const,
    params: {
      orderId: placed.id,
      device: `${draft.modelName} (${draft.variantName})`,
      price: String(placed.price),
      pincode,
      fromQuote: '1',
    },
  };
}

/** The mobile number on the account (stored as +91XXXXXXXXXX), as 10 digits. */
export const accountPhone = (phone: string | null | undefined) => (phone ?? '').replace(/\D/g, '').slice(-10);
