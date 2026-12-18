// Orders and notifications of the Spring Boot backend (backend/README.md, "Orders API"): the customer's side
// (Customer app), the field executive's (Partner app, rider mode) and the staff's (Partner and Admin apps). The
// same endpoints serve the website, so an order changed in any app or on the website looks the same everywhere.
import { request } from './client';
import type { PriceBreakdownItem } from './pricingEngine';

/** An order as the backend returns it (the website's lib/store.ts → Order). */
export interface AppOrder {
  id: string;
  orderNumber: number;
  userId: string;
  user: { id: string; name: string; email: string; phone: string | null } | null;
  device: string;
  price: number;
  /** When it was placed (ISO). */
  date: string;
  status: string;
  address: string;
  pincode: string | null;
  location: { lat: number; lng: number } | null;
  riderId: string | null;
  partnerId: string | null;
  answers: unknown;
  riderAnswers: unknown;
  verificationImages: string[];
  offeredPrice: number | null;
  hubStatus: string | null;
  hubHandoverAt: string | null;
  hubReceivedBy: string | null;
}

/** The customer's view adds who is coming. */
export interface CustomerOrder extends AppOrder {
  executive: { name: string; phone: string } | null;
}

export interface Quote {
  price: number;
  basePrice: number;
  category: string;
  /** How sure the offer is (0–1); older servers leave it out. */
  confidence?: number;
  floorApplied?: boolean;
  /** Max value → offer, step by step. */
  breakdown?: PriceBreakdownItem[];
  engineVersion?: string;
}

export interface PlaceOrderInput {
  /** The model name and variant name, as the catalog shows them. */
  device: string;
  variant: string;
  address: string;
  pincode: string;
  location: { lat: number; lng: number } | null;
  answers: Record<string, unknown>;
}

export interface PlacedOrder {
  success: true;
  id: string;
  orderNumber: number;
  /** The price the order was booked at (calculated by the server, the same as the quote). */
  price: number;
}

export interface AppNotification {
  id: string;
  userId: string | null;
  role: string | null;
  riderId: string | null;
  title: string;
  message: string;
  type: string;
  orderId: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationList {
  success: boolean;
  notifications?: AppNotification[];
}

const enc = encodeURIComponent;

/**
 * A picked-up order's invoice (issued at pickup, or now for older orders): its number and the caller's copy. The
 * customer's copy is their sale invoice, the partner's their purchase invoice (same number). pdfUrl opens the PDF on
 * fonzkart.in; staff also get the customer's copy.
 */
export interface OrderInvoice {
  number: string;
  issuedAt: string;
  copy: 'customer' | 'partner';
  token: string;
  url: string;
  pdfUrl: string;
  customerPdfUrl?: string;
}

// ------------------------------------------------------------------------------------------------ customer

export const customerOrdersApi = {
  /** The price an order for this device and these answers gets (exactly what placeOrder records). */
  quote: async (device: string, variant: string, answers: Record<string, unknown>, signal?: AbortSignal) =>
    (await request<Quote>('POST', '/api/orders/quote', { body: { device, variant, answers }, signal })).data,

  place: async (input: PlaceOrderInput) => (await request<PlacedOrder>('POST', '/api/orders', { body: input })).data,

  /** Quick booking: slot, name, address and payout for a saved order; this places it. */
  completeDetails: async (id: string, input: PickupDetailsInput) =>
    (await request<PlacedOrder>('POST', `/api/orders/${encodeURIComponent(id)}/details`, { body: input })).data,

  mine: async (signal?: AbortSignal) => (await request<CustomerOrder[]>('GET', '/api/orders', { signal })).data,

  one: async (id: string, signal?: AbortSignal) =>
    (await request<CustomerOrder>('GET', `/api/orders/${enc(id)}`, { signal })).data,

  /** My sale invoice for a picked-up order. */
  invoice: async (id: string) => (await request<OrderInvoice>('GET', `/api/orders/${enc(id)}/invoice`)).data,

  /** Asks Fonzkart to start serving a pincode. */
  requestServiceArea: async (pincode: string, phone: string, address: string) =>
    (await request<{ success: boolean }>('POST', '/api/orders/service-area-requests', { body: { pincode, phone, address } })).data,
};

/**
 * This phone's Expo push token, saved for whoever is signed in (an account, or the executive in rider mode), so their
 * notifications also arrive as phone notifications; removed again at sign-out.
 */
export const pushApi = {
  /** `sound`: the alert sound chosen in the Partner app (the backend picks its channel); none: the honk. */
  register: async (token: string, platform: 'ios' | 'android', app: 'customer' | 'partner' | 'admin', sound?: string) =>
    (await request<{ success: boolean }>('POST', '/api/push-tokens', { body: sound ? { token, platform, app, sound } : { token, platform, app } })).data,
  unregister: async (token: string) =>
    (await request<{ success: boolean }>('DELETE', '/api/push-tokens', { body: { token } })).data,
};

export const notificationsApi = {
  list: async (signal?: AbortSignal) =>
    (await request<NotificationList>('GET', '/api/notifications', { signal })).data.notifications ?? [],
  markRead: async (id: string) => (await request<{ success: boolean }>('POST', `/api/notifications/${enc(id)}/read`)).data,
  markAllRead: async () => (await request<{ success: boolean }>('POST', '/api/notifications/read-all')).data,
};

export const accountApi = {
  /** Deletes (anonymises) the signed-in customer's account; their orders are kept. Staff accounts: refused. */
  deleteAccount: async () => (await request<{ success: boolean }>('DELETE', '/api/users/me')).data,
};

// ------------------------------------------------------------------------------------------------ executive

export interface Executive {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  status: string;
  partnerId: string | null;
}

export interface VerificationInput {
  /** The price the executive offers after checking the device. */
  offeredPrice: number;
  verificationImages: string[];
  riderAnswers: { notes?: string; answers?: Record<string, unknown>; [key: string]: unknown };
  /** 'failed': the customer declined or the device could not be collected. */
  status?: 'failed';
  /**
   * Pick anyway: something does not match (the IMEI is another phone's, ...) and the executive asks to take the device
   * all the same. It waits for the partner's approval, whatever the price.
   */
  pickAnyway?: { reason: string; issues: string[] };
}

/**
 * Which phone a scanned IMEI belongs to (from its first 8 digits) and whether it is the phone on the order. Advice for
 * the executive; it never blocks the pickup.
 */
export interface ImeiCheck {
  imei: string;
  valid: boolean;
  tac?: string;
  /** match: the right phone; mismatch: another phone; check / unknown: look at Settings > About phone. */
  verdict: 'match' | 'mismatch' | 'check' | 'unknown' | 'invalid';
  /** The model the IMEI is registered to, when known. */
  detected: string | null;
  source: 'tac_list' | 'pickups' | null;
  /** The order's model. */
  expected: string;
  message: string;
}

export const executiveApi = {
  /** Phone login. First time (no password yet): { needsOnboarding, id }; then onboard() sets the password. */
  login: async (phone: string, password?: string) =>
    request<{ success?: boolean; error?: string; needsOnboarding?: boolean; id?: string; redirectTo?: string }>(
      'POST', '/api/executive/login', { body: { phone, password }, issuesToken: true }),
  onboard: async (id: string, password: string) =>
    request<{ success?: boolean; error?: string; redirectTo?: string }>(
      'POST', '/api/executive/onboard', { body: { id, password }, issuesToken: true }),
  session: async (signal?: AbortSignal) =>
    (await request<{ executive: Executive | null }>('GET', '/api/executive/session', { signal })).data.executive,

  orders: async (signal?: AbortSignal) => (await request<AppOrder[]>('GET', '/api/executive/orders', { signal })).data,
  order: async (id: string, signal?: AbortSignal) =>
    (await request<AppOrder>('GET', `/api/executive/orders/${enc(id)}`, { signal })).data,
  /** picked_up: confirm the pickup at the current price; completed: delivered to the hub; failed: could not pick up. */
  setStatus: async (id: string, status: 'picked_up' | 'completed' | 'failed', reason?: string) =>
    (await request<{ success: boolean; status?: string; emailed?: boolean }>('POST', `/api/executive/orders/${enc(id)}/status`, { body: { status, reason } })).data,
  submitVerification: async (id: string, input: VerificationInput) =>
    (await request<{ success: boolean; status: string; emailed?: boolean }>('POST', `/api/executive/orders/${enc(id)}/verification`, { body: input })).data,
  /** The customer's code for a changed price: right, and the device is picked up at that price. */
  confirmPriceCode: async (id: string, code: string) =>
    (await request<{ success: boolean; status: string }>('POST', `/api/executive/orders/${enc(id)}/price-code`, { body: { code } })).data,
  /** The customer cannot give the code for the new price: the partner's approval instead (the order waits for it). */
  pickAnyway: async (id: string, reason: string) =>
    (await request<{ success: boolean; status: string }>('POST', `/api/executive/orders/${enc(id)}/pick-anyway`, { body: { reason } })).data,
  /** Emails the customer a new code for the changed price. */
  resendPriceCode: async (id: string) =>
    (await request<{ success: boolean; emailed: boolean; sentTo: string }>('POST', `/api/executive/orders/${enc(id)}/price-code/resend`)).data,
  /** The partner's code that lets the wallet pay the customer: right, and the customer is paid and the device picked up. */
  confirmPaymentCode: async (id: string, code: string) =>
    (await request<{ success: boolean; status: string }>('POST', `/api/executive/orders/${enc(id)}/payment-code`, { body: { code } })).data,
  /** Emails the partner a new payment code. */
  resendPaymentCode: async (id: string) =>
    (await request<{ success: boolean; emailed: boolean; sentTo: string }>('POST', `/api/executive/orders/${enc(id)}/payment-code/resend`)).data,
  markPaid: async (id: string, reference?: string) =>
    (await request<{ success: boolean; payout: unknown }>('POST', `/api/executive/orders/${enc(id)}/payout`, { body: { reference } })).data,
  /** Which phone this IMEI belongs to, compared with the order's device. */
  imeiCheck: async (id: string, imei: string, signal?: AbortSignal) =>
    (await request<ImeiCheck>('GET', `/api/executive/orders/${enc(id)}/imei`, { query: { imei }, signal })).data,
  /** The purchase invoice of a picked-up order (the partner's copy). */
  invoice: async (id: string) => (await request<OrderInvoice>('GET', `/api/executive/orders/${enc(id)}/invoice`)).data,

  notifications: async (signal?: AbortSignal) =>
    (await request<NotificationList>('GET', '/api/executive/notifications', { signal })).data.notifications ?? [],
  markRead: async (id: string) =>
    (await request<{ success: boolean }>('POST', `/api/executive/notifications/${enc(id)}/read`)).data,
  markAllRead: async () => (await request<{ success: boolean }>('POST', '/api/executive/notifications/read-all')).data,
};

// ------------------------------------------------------------------------------------------------ staff

export interface OrderPermissions {
  assignPartner: boolean;
  assignRider: boolean;
  approvePrice: boolean;
  manage: boolean;
  bulk: boolean;
  delete: boolean;
}

export interface StaffRider extends Executive {
  createdAt: string;
  partner: { name: string; pincodes: string[] } | null;
}

export interface StaffPartner {
  id: string;
  name: string;
  phone: string | null;
  email: string;
  pincodes: string[];
  relationshipManager: { name: string; phone: string | null } | null;
  /** May route orders to this partner. */
  routable: boolean;
}

export interface StaffOrdersPage {
  /** 'executive' for a FIELD_EXECUTIVE account (their own orders only). */
  view: 'staff' | 'executive';
  role: string;
  orders: AppOrder[];
  riders: StaffRider[];
  partners: StaffPartner[];
  permissions: OrderPermissions;
  /** A partner's own pincodes. */
  pincodes: string[];
  /** A zonal head's cities. */
  territory: string[];
}

export type OrderAction =
  | { action: 'approve_verification'; overridePrice?: number | string }
  | { action: 'reject_verification'; reason?: string }
  | { action: 'fail_order'; reason?: string }
  | { action: 'restore_order' }
  | { action: 'update_hub_status'; hubStatus: 'handed_over' | 'pending' }
  | { action: 'mark_payout_paid'; reference?: string }
  | { action: 'delete_order' };

export type BulkAction =
  | { action: 'bulk_fail'; ids: string[]; reason?: string }
  | { action: 'bulk_restore'; ids: string[] }
  | { action: 'bulk_hub_handover'; ids: string[]; hubStatus?: 'handed_over' | 'pending' }
  | { action: 'bulk_delete'; ids: string[] };

export const staffOrdersApi = {
  page: async (riderId?: string, signal?: AbortSignal) =>
    (await request<StaffOrdersPage>('GET', '/api/staff/orders', { query: { riderId }, signal })).data,
  unassignedCount: async (signal?: AbortSignal) =>
    (await request<{ count: number }>('GET', '/api/staff/orders/unassigned-count', { signal })).data.count,
  assignPartner: async (id: string, partnerId: string) =>
    (await request<{ success: boolean; changed: boolean }>('POST', `/api/staff/orders/${enc(id)}/partner`, { body: { partnerId } })).data,
  /** A partner accepts an open order (offered to every partner in its pincode); fails once another partner has it. */
  accept: async (id: string) =>
    (await request<{ success: boolean; changed: boolean }>('POST', `/api/staff/orders/${enc(id)}/accept`)).data,
  assignRider: async (id: string, riderId: string) =>
    (await request<{ success: boolean }>('POST', `/api/staff/orders/${enc(id)}/rider`, { body: { riderId } })).data,
  act: async (id: string, action: OrderAction) =>
    (await request<Record<string, unknown>>('POST', `/api/staff/orders/${enc(id)}`, { body: action })).data,
  remove: async (id: string) => (await request<{ success: boolean }>('DELETE', `/api/staff/orders/${enc(id)}`)).data,
  /** The purchase invoice of a picked-up order (partner's copy; customerPdfUrl for the customer's). */
  invoice: async (id: string) => (await request<OrderInvoice>('GET', `/api/staff/orders/${enc(id)}/invoice`)).data,
  bulk: async (action: BulkAction) =>
    (await request<{ success: boolean; count: number }>('POST', '/api/staff/orders/bulk', { body: action })).data,
  /** Partner: the new pickups ringing on this phone until accepted or paused (backend PickupAlarm). */
  alarms: async (signal?: AbortSignal) =>
    (await request<PickupAlarmItem[]>('GET', '/api/staff/orders/alarms', { signal })).data,
  /** Partner: stop this pickup ringing on my phone (other partners keep ringing). */
  pauseAlarm: async (id: string) =>
    (await request<{ success: boolean }>('POST', `/api/staff/orders/${enc(id)}/alarm/pause`)).data,
};

/** A new pickup ringing on a partner's phone. */
export interface PickupAlarmItem {
  orderId: string;
  title: string;
  body: string;
}

/** Quick booking: what completes a saved order (by the customer, or by staff on the Leads screen). */
export interface PickupDetailsInput {
  firstName: string;
  lastName: string;
  address: string;
  pincode: string;
  location: { lat: number; lng: number } | null;
  answers: Record<string, unknown>;
}

/** A quick-booking order still without slot and address: the customer to call. */
export interface Lead {
  id: string;
  orderNumber: number;
  /** The staff order ID, e.g. "#NRWMMKA1". */
  orderRef?: string | null;
  device: string;
  price: number;
  createdAt: string | null;
  name: string;
  email: string;
  phone: string;
}

/** Leads (accountant and super admin). */
export const leadsApi = {
  list: async (signal?: AbortSignal) => (await request<Lead[]>('GET', '/api/staff/leads', { signal })).data,
  complete: async (id: string, input: PickupDetailsInput) =>
    (await request<PlacedOrder>('POST', `/api/staff/leads/${encodeURIComponent(id)}/details`, { body: input })).data,
};
