'use server';

// Partner wallet on the website: the same backend calls the apps make (WalletController). The backend checks every
// role; the checkout page's two calls are public (the top-up id and Razorpay's signature are what count).
import { revalidatePath } from 'next/cache';
import { backendRequest } from '@/lib/backend';
import type { TopUpCheckout, Wallet, WalletPayoutForAdmin, WalletsOverview, WalletTopUp } from '@/lib/wallet';

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
type Answer = { success?: boolean; error?: string };

const enc = encodeURIComponent;

const failed = (e: unknown, fallback: string): { ok: false; error: string } =>
    ({ ok: false, error: e instanceof Error && e.message !== 'Internal error' ? e.message : fallback });

async function read<T>(path: string, query?: Record<string, string>): Promise<T | null> {
    try {
        return (await backendRequest<T>('GET', path, { query })).data ?? null;
    } catch {
        return null;
    }
}

async function act(path: string, body: unknown, fallback: string): Promise<Result> {
    try {
        const { data } = await backendRequest<Answer>('POST', path, { body });
        if (data && typeof data === 'object' && data.error) return { ok: false, error: data.error };
        revalidatePath('/admin/wallet');
        return { ok: true };
    } catch (e) {
        return failed(e, fallback);
    }
}

// ------------------------------------------------------------------------------------------------ partner

export async function fetchMyWallet(): Promise<Wallet | null> {
    return read<Wallet>('/api/wallet');
}

/** Starts a top-up; the page then opens /wallet/pay/<id>. */
export async function startTopUp(amount: number): Promise<Result<WalletTopUp>> {
    try {
        const { data } = await backendRequest<WalletTopUp>('POST', '/api/wallet/topups', { body: { amount } });
        return data ? { ok: true, data } : { ok: false, error: 'Could not start the payment. Please try again.' };
    } catch (e) {
        return failed(e, 'Could not start the payment. Please try again.');
    }
}

// ------------------------------------------------------------------------------------------------ checkout (public)

export async function fetchTopUpCheckout(id: string): Promise<TopUpCheckout | null> {
    return read<TopUpCheckout>(`/api/wallet/topups/${enc(id)}/checkout`);
}

/** Razorpay Checkout's handler result, checked by the backend (signature, then the payment itself). */
export async function verifyTopUp(input: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string })
    : Promise<Result<{ status: 'paid' | 'processing'; amount: number }>> {
    try {
        const { data } = await backendRequest<{ status: 'paid' | 'processing'; amount: number }>('POST', '/api/wallet/topups/verify', {
            body: {
                razorpay_order_id: String(input.razorpay_order_id ?? ''),
                razorpay_payment_id: String(input.razorpay_payment_id ?? ''),
                razorpay_signature: String(input.razorpay_signature ?? ''),
            },
        });
        revalidatePath('/admin/wallet');
        return { ok: true, data: data ?? undefined };
    } catch (e) {
        return failed(e, 'We could not confirm the payment yet. If money left your account, it will show in the wallet within a few minutes.');
    }
}

// ------------------------------------------------------------------------------------------------ admins

export async function fetchWalletsOverview(): Promise<WalletsOverview | null> {
    return read<WalletsOverview>('/api/staff/wallets');
}

export async function fetchPartnerWallet(partnerId: string): Promise<Wallet | null> {
    return read<Wallet>(`/api/staff/wallets/${enc(partnerId)}`);
}

export async function fetchWalletPayouts(status: 'open' | 'paid'): Promise<WalletPayoutForAdmin[] | null> {
    return read<WalletPayoutForAdmin[]>('/api/staff/wallets/payouts', { status });
}

export async function setWalletInstantPay(partnerId: string, on: boolean): Promise<Result> {
    return act(`/api/staff/wallets/${enc(partnerId)}/instant-pay`, { on }, 'Could not change instant pay.');
}

export async function adjustWallet(partnerId: string, amount: number, note: string): Promise<Result> {
    return act(`/api/staff/wallets/${enc(partnerId)}/adjust`, { amount, note }, 'Could not correct the balance.');
}

export async function markWalletPayoutPaid(id: string, reference: string): Promise<Result> {
    return act(`/api/staff/wallets/payouts/${enc(id)}/paid`, { reference }, 'Could not record the transfer.');
}

export async function retryWalletPayout(id: string): Promise<Result> {
    return act(`/api/staff/wallets/payouts/${enc(id)}/retry`, undefined, 'Could not send the payout again.');
}
