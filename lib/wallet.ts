// Partner wallet, as the backend returns it (/api/wallet, /api/staff/wallets; the same shapes as the apps'
// mobile/packages/api/src/wallet.ts). Amounts are rupees. Balances are worked out by the backend from its ledger.

export interface WalletSettings {
    minTopUp: number;
    maxTopUp: number;
    topUpsOn: boolean;
    instantPayouts: boolean;
    testMode: boolean;
}

export type WalletEntryKind = 'TOPUP' | 'HOLD' | 'RELEASE' | 'DEBIT' | 'ADJUSTMENT';
export type WalletPayoutStatus = 'sending' | 'due' | 'paid' | 'failed';

export interface WalletPayout {
    id: string;
    orderId: string;
    orderNumber: number | null;
    /** The staff order ID, e.g. "#NRWMMKA1". */
    orderRef?: string | null;
    device: string | null;
    partnerId: string;
    amount: number;
    method: string;
    destination: string;
    mode: 'razorpayx' | 'manual';
    status: WalletPayoutStatus;
    attempts: number;
    utr: string | null;
    failureReason: string | null;
    paidBy: string | null;
    createdAt: string | null;
    paidAt: string | null;
}

export interface WalletEntry {
    id: string;
    kind: WalletEntryKind;
    available: number;
    held: number;
    amount: number;
    orderId: string | null;
    orderNumber: number | null;
    /** The staff order ID, e.g. "#NRWMMKA1". */
    orderRef?: string | null;
    device: string | null;
    note: string | null;
    createdAt: string | null;
    createdBy?: string | null;
    payout?: WalletPayout;
}

export interface WalletTopUp {
    id: string;
    amount: number;
    status: 'created' | 'paid' | 'failed';
    method: string | null;
    failureReason: string | null;
    createdAt: string | null;
    paidAt: string | null;
    checkoutUrl: string | null;
}

export interface Wallet {
    partnerId: string;
    available: number;
    held: number;
    instantPay: boolean;
    holds: { orderId: string; orderNumber: number | null; orderRef?: string | null; device: string | null; amount: number }[];
    entries: WalletEntry[];
    topUps: WalletTopUp[];
    payouts: WalletPayout[];
    settings: WalletSettings;
    partner?: { id: string; name: string; email: string; phone: string | null };
}

export interface WalletPartnerRow {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    available: number;
    held: number;
    heldOrders: number;
    lastEntryAt: string | null;
    instantPay: boolean;
}

export interface WalletsOverview {
    partners: WalletPartnerRow[];
    totals: { available: number; held: number };
    openPayouts: number;
    settings: WalletSettings;
}

export interface WalletPayoutForAdmin extends WalletPayout {
    partnerName: string | null;
    customerName: string | null;
    details?: { upiId: string | null; bankAccount: string | null; ifsc: string | null; accountName: string | null };
}

/** What the checkout page needs to open Razorpay Checkout for a top-up. */
export interface TopUpCheckout {
    id: string;
    status: 'created' | 'paid' | 'failed';
    amount: number;
    amountPaise: number;
    currency: string;
    keyId: string;
    razorpayOrderId: string | null;
    testMode: boolean;
    partnerName: string | null;
    email: string | null;
    phone: string | null;
}

/** The Partner app's wallet screen, opened from the checkout page when the payment is done. */
export const PARTNER_APP_WALLET_LINK = 'fonzkart-partner://partner/wallet';

export function walletEntryLabel(e: WalletEntry): string {
    const order = e.orderRef ? `order ${e.orderRef}` : e.orderNumber ? `order #${e.orderNumber}` : 'an order';
    switch (e.kind) {
        case 'TOPUP': return 'Money added';
        case 'HOLD': return `Held for ${order}`;
        case 'RELEASE': return `Released from ${order}`;
        case 'DEBIT': return `Customer paid for ${order}`;
        case 'ADJUSTMENT': return e.amount >= 0 ? 'Added by Fonzkart' : 'Taken by Fonzkart';
        default: return e.kind;
    }
}

/** Holds and releases only move money aside and back: what they change is the available balance. */
export const walletEntryShown = (e: WalletEntry) => (e.kind === 'HOLD' || e.kind === 'RELEASE' ? e.available : e.amount);

export const WALLET_PAYOUT_LABELS: Record<WalletPayoutStatus, string> = {
    sending: 'Sending to the customer',
    due: 'Fonzkart is transferring it',
    paid: 'Customer paid',
    failed: 'Payment failed',
};

export const inr = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
