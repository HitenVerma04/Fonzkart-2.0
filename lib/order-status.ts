// The order lifecycle as every screen shows it: the statuses stored in "Order".status, their names, the customer
// tracker steps and the payout state. Pure functions only, so client components and server code share them and
// the customer tracker, the executive's list and the admin panel can never disagree about where an order is.
//
//   Pending Pickup ──(executive assigned)──> assigned ──(price unchanged)──> picked_up ──> completed (at the hub)
//                                               │   ↑
//                          (price changed)      ▼   │ (rejected: re-check)
//                                     pending_verification ──(approved)──> picked_up
//   Any status before completed can become failed; staff may restore a failed order.
//
// Data kept in the order's `answers` JSON (besides the customer's evaluation answers):
//   priceReview   { quotedPrice, requestedPrice, requestedAt, decision: 'pending'|'approved'|'rejected',
//                   decidedAt?, decidedBy?, approvedPrice?, reason? }   the latest price review
//   quotedPrice   the price quoted at booking, kept once an approved revision replaced Order.price
//   payout        { status: 'paid', method, amount, reference?, paidAt, paidBy }   set by "Mark paid"
//   hubStatus, hubHandoverAt, hubReceivedBy, failLog, restoreLog, adminRejectionLog (unchanged)

export const ORDER_STATUS = {
    PENDING: 'Pending Pickup',
    ASSIGNED: 'assigned',
    PRICE_REVIEW: 'pending_verification',
    PICKED_UP: 'picked_up',
    COMPLETED: 'completed',
    FAILED: 'failed',
} as const;

const S = ORDER_STATUS;

/** Statuses in which a partner or executive may still be (re)assigned: before the device is collected. */
export const ASSIGNABLE_STATUSES: string[] = [S.PENDING, S.ASSIGNED];

/** Older rows used capitalised statuses ('Completed', 'Cancelled'); compare case-insensitively. */
export const normalizeStatus = (status: string | null | undefined) => (status || '').trim().toLowerCase();

export const isCompleted = (status: string | null | undefined) => normalizeStatus(status) === S.COMPLETED;
export const isFailed = (status: string | null | undefined) => ['failed', 'cancelled', 'unpicked'].includes(normalizeStatus(status));
export const isPickedUpOrLater = (status: string | null | undefined) => [S.PICKED_UP, S.COMPLETED].includes(normalizeStatus(status) as any);
export const isAssignable = (status: string | null | undefined) => ASSIGNABLE_STATUSES.map(normalizeStatus).includes(normalizeStatus(status));

export function parseAnswers(raw: unknown): Record<string, any> {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, any>;
    if (typeof raw === 'string') {
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
            return {};
        }
    }
    return {};
}

export type Tone = 'amber' | 'blue' | 'orange' | 'purple' | 'green' | 'red' | 'gray';

const LABELS: Record<string, { staff: string; customer: string; tone: Tone }> = {
    [normalizeStatus(S.PENDING)]: { staff: 'To be assigned', customer: 'Order placed', tone: 'amber' },
    [S.ASSIGNED]: { staff: 'Executive assigned', customer: 'Executive assigned', tone: 'blue' },
    [S.PRICE_REVIEW]: { staff: 'Approval needed', customer: 'Under review', tone: 'orange' },
    [S.PICKED_UP]: { staff: 'Picked up', customer: 'Picked up', tone: 'purple' },
    [S.COMPLETED]: { staff: 'Delivered to hub', customer: 'Completed', tone: 'green' },
    [S.FAILED]: { staff: 'Failed', customer: 'Cancelled', tone: 'red' },
    cancelled: { staff: 'Cancelled', customer: 'Cancelled', tone: 'red' },
    unpicked: { staff: 'Not picked up', customer: 'Cancelled', tone: 'red' },
    // App quick booking: email and mobile given, address and slot not yet (staff see it on the Leads screen).
    pending_details: { staff: 'Lead: no address yet', customer: 'Not booked yet', tone: 'gray' },
};

export function statusLabel(status: string | null | undefined, audience: 'staff' | 'customer' = 'staff'): string {
    const entry = LABELS[normalizeStatus(status)];
    return entry ? entry[audience] : (status || 'Unknown');
}

export function statusTone(status: string | null | undefined): Tone {
    return LABELS[normalizeStatus(status)]?.tone ?? 'gray';
}

/** Tailwind classes for a status badge, shared by every list. */
export const TONE_BADGE: Record<Tone, string> = {
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    blue: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
    orange: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
    purple: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
    green: 'bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300',
    red: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
    gray: 'bg-muted text-muted-foreground',
};

// ------------------------------------------------------------------------------------------------ answers

/** The "Device age" answer (stored under the key "warranty") as the questionnaire shows it. */
const DEVICE_AGE_LABELS: Record<string, string> = {
    '0_3_months': '0 - 3 Months',
    '3_6_months': '3 - 6 Months',
    '6_11_months': '6 - 11 Months',
    no: 'Over 11 months / out of warranty',
};

export const deviceAgeLabel = (value: unknown): string | undefined =>
    value ? DEVICE_AGE_LABELS[String(value)] ?? String(value).replace(/_/g, ' ') : undefined;

// ------------------------------------------------------------------------------------------------ payouts

export const PAYOUT_METHOD_LABELS: Record<string, string> = {
    cash: 'Cash',
    upi: 'UPI',
    bank_transfer: 'Bank transfer',
    amazon_voucher: 'Amazon gift card',
    flipkart_voucher: 'Flipkart gift card',
};

export const payoutMethodLabel = (method: string | null | undefined) =>
    PAYOUT_METHOD_LABELS[method || ''] || (method ? method.replace(/_/g, ' ') : 'Cash');

/** "Mark paid" for this payment method: what to enter, and whether it may be left out (only orders paid in person). */
export function payoutReferenceHelp(method: string | null | undefined): { label: string; message: string; required: boolean } {
    if (method === 'amazon_voucher' || method === 'flipkart_voucher') {
        return { label: 'Gift card order ID', message: 'The order ID of the gift card you sent, never the gift card code.', required: true };
    }
    if (!method || method === 'cash') {
        return { label: 'Reference (optional)', message: 'This order was paid in person. Add a note if you need one.', required: false };
    }
    return { label: 'Transaction ID (UTR)', message: 'The transaction ID your bank or UPI app shows for this transfer.', required: true };
}

export type PayoutInfo = {
    paid: boolean;
    method: string;
    methodLabel: string;
    amount: number;
    reference?: string | null;
    paidAt?: string | null;
    paidBy?: string | null;
    /**
     * Paid from the partner wallet (Fonzkart sends the money, nobody marks it paid by hand): 'sending' (RazorpayX),
     * 'due' (an admin transfers it), 'failed' (an admin retries) or 'paid'. Absent for every other order.
     */
    wallet?: { status: 'sending' | 'due' | 'failed' | 'paid'; destination: string | null; failureReason: string | null };
};

/** The payout for an order: recorded payment if "Mark paid" was used, otherwise what is due and how. */
export function payoutOf(order: { price: number; answers?: unknown }): PayoutInfo {
    const answers = parseAnswers(order.answers);
    const recorded = answers.payout && typeof answers.payout === 'object' ? answers.payout : null;
    const wallet = recorded?.via === 'wallet'
        ? { status: recorded.status, destination: recorded.destination || null, failureReason: recorded.failureReason || null }
        : undefined;
    if (recorded?.status === 'paid') {
        return {
            paid: true,
            method: recorded.method,
            methodLabel: payoutMethodLabel(recorded.method),
            amount: Number(recorded.amount) || order.price,
            reference: recorded.reference || null,
            paidAt: recorded.paidAt || null,
            paidBy: recorded.paidBy || null,
            wallet,
        };
    }
    const method = answers.paymentMethod || 'cash';
    return {
        paid: false, method, methodLabel: payoutMethodLabel(method),
        amount: wallet ? Number(recorded.amount) || order.price : order.price, wallet,
    };
}

// ------------------------------------------------------------------------------------------------ price review

export type PriceReview = {
    quotedPrice: number;
    requestedPrice: number;
    /** The system's price for the executive's checked answers (the executive typed another price). */
    systemPrice?: number;
    requestedAt?: string;
    decision: 'pending' | 'approved' | 'rejected';
    decidedAt?: string;
    decidedBy?: string;
    approvedPrice?: number;
    reason?: string;
    /**
     * Pick anyway (Partner app): something did not match at the pickup and the executive asked to take the device
     * all the same. `issues` are what the app found, `note` the executive's reason; `skipCustomerCode`: the customer
     * could not give the code for the new price.
     */
    pickAnyway?: boolean;
    skipCustomerCode?: boolean;
    issues?: string[];
    note?: string;
};

export function priceReviewOf(order: { answers?: unknown }): PriceReview | null {
    const review = parseAnswers(order.answers).priceReview;
    return review && typeof review === 'object' ? review as PriceReview : null;
}

/**
 * A changed price waiting for the customer's code (the backend's PriceCodes): the customer got the price and a code by
 * email, and the executive enters the code to pick the device up. Null when none is waiting. As in the apps.
 */
export type PriceConfirm = {
    status: 'pending' | 'confirmed';
    price: number;
    quotedPrice: number;
    sentAt?: string;
    expiresAt?: string;
    sentTo?: string;
    emailed?: boolean;
    attempts?: number;
};

export function pendingPriceConfirmOf(order: { answers?: unknown }): PriceConfirm | null {
    const confirm = parseAnswers(order.answers).priceConfirm as PriceConfirm | undefined;
    return confirm && typeof confirm === 'object' && confirm.status === 'pending' && typeof confirm.price === 'number' ? confirm : null;
}

/**
 * Paying the customer from the partner wallet, waiting for the partner's code (the server's PriceCodes payment code):
 * the partner got the amount and a code by email, and the executive enters it; then the wallet pays the customer and
 * the device is picked up. Null when none is waiting.
 */
export type PaymentConfirm = {
    status: 'pending' | 'confirmed';
    price: number;
    sentAt?: string;
    expiresAt?: string;
    /** The partner's email, masked: "p***@gmail.com" */
    sentTo?: string;
    emailed?: boolean;
    attempts?: number;
};

export function pendingPaymentConfirmOf(order: { answers?: unknown }): PaymentConfirm | null {
    const confirm = parseAnswers(order.answers).paymentConfirm as PaymentConfirm | undefined;
    return confirm && typeof confirm === 'object' && confirm.status === 'pending' && typeof confirm.price === 'number' ? confirm : null;
}

/** The price quoted when the order was placed (Order.price is replaced when a revised price is approved). */
export function quotedPriceOf(order: { price: number; answers?: unknown }): number {
    const answers = parseAnswers(order.answers);
    return typeof answers.quotedPrice === 'number' ? answers.quotedPrice : order.price;
}

// ------------------------------------------------------------------------------------------------ tracker

export type TrackerStepState = 'done' | 'current' | 'upcoming' | 'failed';
export type TrackerStep = { key: string; label: string; state: TrackerStepState; detail?: string };

export type TrackableOrder = {
    status: string;
    price: number;
    offeredPrice?: number | null;
    partnerId?: string | null;
    riderId?: string | null;
    answers?: unknown;
    executive?: { name?: string | null } | null;
};

export const rupees = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;

/**
 * The customer tracker (also shown in the admin panel's order details): one step per stage, each done or not done
 * from the stored data, the first open step is "current" — or "failed" when the order failed there.
 */
export function trackerSteps(order: TrackableOrder): TrackerStep[] {
    const status = normalizeStatus(order.status);
    const failed = isFailed(status);
    const answers = parseAnswers(order.answers);
    const review = priceReviewOf(order);
    const payout = payoutOf(order);
    const pickedUp = isPickedUpOrLater(status);
    // A quick-booking lead without its address and slot yet: not placed, so nothing after it is done either.
    const lead = status === 'pending_details';

    const steps: Array<{ key: string; label: string; done: boolean; detail?: string }> = [
        {
            key: 'placed', label: 'Order placed', done: !lead,
            detail: lead ? 'Add your address and pickup slot to book the pickup' : undefined,
        },
        {
            key: 'partner', label: 'Partner assigned',
            done: !!order.partnerId || !!order.riderId || (status !== normalizeStatus(S.PENDING) && !failed && !lead),
        },
        {
            key: 'executive', label: 'Executive assigned',
            done: !!order.riderId || pickedUp || status === S.PRICE_REVIEW,
            detail: order.executive?.name ? order.executive.name : undefined,
        },
    ];

    if (status === S.PRICE_REVIEW || review) {
        const quoted = review?.quotedPrice ?? quotedPriceOf(order);
        let detail: string | undefined;
        let done = false;
        const requested = review?.requestedPrice ?? order.offeredPrice ?? order.price;
        // The executive asked to pick up anyway at the quoted price: a check to approve, not a new price.
        const checkOnly = !!review?.pickAnyway && requested === quoted;
        if (status === S.PRICE_REVIEW) {
            detail = checkOnly ? 'The executive\'s check is waiting for a quick approval'
                : `Revised offer ${rupees(requested)} (quoted ${rupees(quoted)}) is waiting for approval`;
        } else if (review?.decision === 'approved') {
            done = true;
            detail = checkOnly && (review.approvedPrice ?? order.price) === quoted ? `Approved at ${rupees(quoted)}`
                : `Approved at ${rupees(review.approvedPrice ?? order.price)} (quoted ${rupees(quoted)})`;
        } else if (review?.decision === 'rejected') {
            detail = checkOnly ? 'The executive will check the device again'
                : 'The revised offer was not approved; the executive will re-check the device';
        }
        steps.push({ key: 'review', label: checkOnly ? 'Pickup check' : 'Price review', done: done || pickedUp, detail });
    }

    steps.push(
        {
            key: 'picked_up', label: 'Picked up', done: pickedUp,
            detail: pickedUp ? `Final price ${rupees(order.price)}` : undefined,
        },
        {
            key: 'paid', label: 'Payment', done: payout.paid,
            detail: payout.paid
                ? `${rupees(payout.amount)} paid by ${payout.methodLabel}${payout.paidAt ? ` on ${new Date(payout.paidAt).toLocaleDateString('en-IN')}` : ''}`
                : pickedUp ? `${rupees(payout.amount)} due by ${payout.methodLabel}`
                    // A lead has no payout method yet (the customer chooses it when booking).
                    : lead ? undefined : `By ${payout.methodLabel}`,
        },
        { key: 'hub', label: 'Delivered to hub', done: status === S.COMPLETED || answers.hubStatus === 'handed_over' },
    );

    const firstOpen = steps.findIndex(s => !s.done);
    return steps.map((s, i) => ({
        key: s.key,
        label: s.label,
        detail: s.detail,
        state: s.done ? 'done' : i === firstOpen ? (failed ? 'failed' : 'current') : 'upcoming',
    }));
}

/** The reason recorded when the order last failed, if any. */
export function failureReasonOf(order: { answers?: unknown }): string | null {
    const log = parseAnswers(order.answers).failLog;
    return Array.isArray(log) && log.length > 0 ? String(log[log.length - 1]?.reason || '') || null : null;
}

// ------------------------------------------------------------------------------------------------ phone numbers

/** Customers' booking numbers are stored as 10 digits, account and executive numbers with "+91": show either once. */
export function displayPhone(phone: string | null | undefined): string {
    const p = (phone || '').trim();
    if (!p) return '';
    return p.startsWith('+') ? p : `+91 ${p}`;
}

/** A tel: link for the same numbers. */
export function telHref(phone: string | null | undefined): string {
    const p = (phone || '').replace(/[^\d+]/g, '');
    return `tel:${p.startsWith('+') ? p : `+91${p}`}`;
}

// ------------------------------------------------------------------------------------------------ order ID

/**
 * The order ID staff see: #NRWM + device letter + state + that device's running number in that state (#NRWMMKA1 is
 * the first mobile picked up in Karnataka). The backend gives it once (OrderRefs) and keeps it in the order's answers
 * as "orderRef"; some lists send it ready as `orderRef`. Older orders without one show their number. Customers never
 * see it. The same as orderRef() in mobile/packages/core.
 */
export function orderRef(o: { orderNumber?: number | null; orderRef?: string | null; answers?: unknown }): string {
    if (o.orderRef) return o.orderRef.startsWith('#') ? o.orderRef : `#${o.orderRef}`;
    let answers = o.answers;
    if (typeof answers === 'string') {
        try {
            answers = JSON.parse(answers);
        } catch {
            answers = null;
        }
    }
    const stored = answers && typeof answers === 'object' ? (answers as Record<string, unknown>).orderRef : undefined;
    if (typeof stored === 'string' && stored) return `#${stored}`;
    return o.orderNumber != null ? `#${o.orderNumber}` : '#—';
}
