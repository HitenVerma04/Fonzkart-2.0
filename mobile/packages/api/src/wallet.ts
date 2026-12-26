// Partner wallet (backend /api/wallet, /api/staff/wallets). A partner adds money with Razorpay (the Partner app opens
// the checkout page in the browser); when instant pay is on, the price of a pickup is held when an executive is
// assigned and taken when the device is picked up, and Fonzkart pays the customer online (UPI / IMPS through
// RazorpayX, or an admin transfers it by hand). Admins see every wallet and the customer payouts in the Admin app.
// Amounts are rupees.
import { useQuery } from '@tanstack/react-query';
import { ApiError, request } from './client';

export interface WalletSettings {
  minTopUp: number;
  maxTopUp: number;
  /** Razorpay keys are set: money can be added online. */
  topUpsOn: boolean;
  /** RazorpayX is set up: customers are paid instantly (otherwise an admin transfers by hand). */
  instantPayouts: boolean;
  /** Razorpay test keys: no real money moves. */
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
  /** Masked: "UPI ra***@okhdfcbank", "A/c ••••6789 · HDFC0001234". */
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
  /** Change to the money the partner can spend. */
  available: number;
  /** Change to the money held for pickups. */
  held: number;
  /** Change to the whole wallet (available + held): a top-up adds, a pickup spends, holds are 0. */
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
  /** Open it to pay (only while the top-up is not paid). */
  checkoutUrl: string | null;
}

export interface WalletHold {
  orderId: string;
  orderNumber: number | null;
  /** The staff order ID, e.g. "#NRWMMKA1". */
  orderRef?: string | null;
  device: string | null;
  amount: number;
}

export interface Wallet {
  partnerId: string;
  available: number;
  held: number;
  instantPay: boolean;
  holds: WalletHold[];
  entries: WalletEntry[];
  topUps: WalletTopUp[];
  payouts: WalletPayout[];
  settings: WalletSettings;
  /** Admin view of one partner's wallet. */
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

/** A payout as admins see it: with the customer's full details, to transfer by hand. */
export interface WalletPayoutForAdmin extends WalletPayout {
  partnerName: string | null;
  customerName: string | null;
  details?: { upiId: string | null; bankAccount: string | null; ifsc: string | null; accountName: string | null };
}

const enc = encodeURIComponent;
type Done = { success?: boolean; error?: string };

export const walletApi = {
  mine: async (signal?: AbortSignal) => (await request<Wallet>('GET', '/api/wallet', { signal })).data,
  startTopUp: async (amount: number) => (await request<WalletTopUp>('POST', '/api/wallet/topups', { body: { amount } })).data,
  topUp: async (id: string) => (await request<WalletTopUp>('GET', `/api/wallet/topups/${enc(id)}`)).data,

  overview: async (signal?: AbortSignal) => (await request<WalletsOverview>('GET', '/api/staff/wallets', { signal })).data,
  partner: async (partnerId: string, signal?: AbortSignal) =>
    (await request<Wallet>('GET', `/api/staff/wallets/${enc(partnerId)}`, { signal })).data,
  setInstantPay: async (partnerId: string, on: boolean) =>
    (await request<Done>('POST', `/api/staff/wallets/${enc(partnerId)}/instant-pay`, { body: { on } })).data ?? {},
  /** amount: rupees to add (positive) or take (negative); note: why. */
  adjust: async (partnerId: string, amount: number, note: string) =>
    (await request<Done>('POST', `/api/staff/wallets/${enc(partnerId)}/adjust`, { body: { amount, note } })).data ?? {},
  payouts: async (status: 'open' | 'paid', signal?: AbortSignal) =>
    (await request<WalletPayoutForAdmin[]>('GET', '/api/staff/wallets/payouts', { query: { status }, signal })).data ?? [],
  markPayoutPaid: async (id: string, reference: string) =>
    (await request<Done>('POST', `/api/staff/wallets/payouts/${enc(id)}/paid`, { body: { reference } })).data ?? {},
  retryPayout: async (id: string) => (await request<Done>('POST', `/api/staff/wallets/payouts/${enc(id)}/retry`)).data ?? {},
};

export const walletKeys = {
  mine: ['wallet', 'mine'] as const,
  overview: ['staff', 'wallets'] as const,
  partner: (id: string) => ['staff', 'wallets', 'partner', id] as const,
  payouts: (status: 'open' | 'paid') => ['staff', 'wallets', 'payouts', status] as const,
};

/** Partner app: my wallet. Checked often while a top-up is waiting to be paid (the partner is in the browser). */
export function useMyWallet(enabled: boolean) {
  return useQuery({
    queryKey: walletKeys.mine,
    queryFn: ({ signal }) => walletApi.mine(signal),
    enabled,
    refetchInterval: query => (query.state.data?.topUps.some(t => t.status === 'created') ? 10_000 : 60_000),
  });
}

export const useWalletsOverview = () =>
  useQuery({ queryKey: walletKeys.overview, queryFn: ({ signal }) => walletApi.overview(signal), staleTime: 0 });

export const usePartnerWallet = (partnerId: string | undefined) =>
  useQuery({
    queryKey: walletKeys.partner(partnerId ?? ''),
    queryFn: ({ signal }) => walletApi.partner(partnerId!, signal),
    enabled: !!partnerId,
    staleTime: 0,
  });

export const useWalletPayouts = (status: 'open' | 'paid', enabled = true) =>
  useQuery({
    queryKey: walletKeys.payouts(status),
    queryFn: ({ signal }) => walletApi.payouts(status, signal),
    enabled,
    staleTime: 0,
    refetchInterval: status === 'open' ? 30_000 : false,
  });

/** What to show when loading fails: a server without the wallet yet answers 404. */
export function walletError(error: unknown): string {
  if (error instanceof ApiError && (error.status === 404 || error.status === 405)) {
    return 'The wallet is not switched on yet: the Fonzkart server needs its latest update. Please try again after it is live.';
  }
  return error instanceof Error ? error.message : 'Could not load the wallet.';
}

/** A line of the wallet history, in plain words. */
export function walletEntryLabel(e: WalletEntry): string {
  const order = e.orderRef ? `order ${e.orderRef}` : e.orderNumber ? `order #${e.orderNumber}` : 'an order';
  switch (e.kind) {
    case 'TOPUP':
      return 'Money added';
    case 'HOLD':
      return `Held for ${order}`;
    case 'RELEASE':
      return `Released from ${order}`;
    case 'DEBIT':
      return `Customer paid for ${order}`;
    case 'ADJUSTMENT':
      return e.amount >= 0 ? 'Added by Fonzkart' : 'Taken by Fonzkart';
    default:
      return e.kind;
  }
}

const MADE_BY: Record<string, string> = {
  SUPER_ADMIN: 'Super admin', ADMIN: 'Admin', ZONAL_HEAD: 'Zonal head', RELATIONSHIP_MANAGER: 'Relationship manager',
  PARTNER: 'Partner', FIELD_EXECUTIVE: 'Field executive',
};

/** Who made an entry, in words: `createdBy` is "ROLE:id" (or empty for what the system did). */
export function walletEntryBy(e: WalletEntry): string | null {
  return MADE_BY[(e.createdBy ?? '').split(':')[0]!] ?? null;
}

export const WALLET_PAYOUT_LABELS: Record<WalletPayoutStatus, string> = {
  sending: 'Sending to the customer',
  due: 'Fonzkart is transferring it',
  paid: 'Customer paid',
  failed: 'Payment failed: Fonzkart is retrying',
};
