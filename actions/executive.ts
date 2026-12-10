'use server';

import { db } from '@/lib/store';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
import { hashRiderPassword, verifyRiderPassword } from '@/lib/rider-password';
import { EXECUTIVE_COOKIE, executiveCookieOptions, signExecutiveToken, verifyExecutiveToken } from '@/lib/executive-session';
import { Actor, completeAtHub, confirmPickup, failOrder, markPayoutPaid, submitPickup } from '@/lib/order-workflow';
import { backendAction, backendRequest, usesApi } from '@/lib/backend';
import * as attempts from '@/lib/attempt-limits';

// With USE_API_ORDERS=1 the executive's order actions go to the Spring Boot backend (as the Partner app's rider mode).
const executiveOrderPath = (orderId: string, action: string) => `/api/executive/orders/${encodeURIComponent(orderId)}/${action}`;

async function startExecutiveSession(riderId: string) {
    const cookieStore = await cookies();
    cookieStore.set(EXECUTIVE_COOKIE, await signExecutiveToken(riderId), executiveCookieOptions);
}

export async function loginExecutive(phone: string, password?: string) {
    // With USE_API_AUTH=1 the backend checks the password and sets the executive cookie (as the Partner app's rider mode).
    if (usesApi('AUTH')) return backendAction('/api/executive/login', { phone, password });
    // Matched on the number's last 10 digits, however it was typed or saved (+91 or not, spaces), as the backend:
    // the exact spelling first, then one that already has a password, then the oldest.
    const lastTen = (p?: string | null) => { const d = (p ?? '').replace(/\D/g, ''); return d.length < 10 ? null : d.slice(-10); };
    const digits = lastTen(phone);
    const riders = digits ? await db.getRiders() : [];
    const executive = riders
        .filter(r => lastTen(r.phone) === digits)
        .sort((a, b) => Number(b.phone === phone) - Number(a.phone === phone)
            || Number(!!b.password) - Number(!!a.password)
            || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0];

    if (!executive) {
        return { success: false, error: 'This number is not registered as a field executive yet. Ask your partner or Fonzkart admin to add it.' };
    }

    // Check if onboarding is needed
    if (!executive.password) {
        return { success: true, needsOnboarding: true, id: executive.id };
    }

    // If already onboarded, verify password
    if (!password) {
        return { success: false, error: 'Password required' };
    }

    // Guessing limit per executive (lib/attempt-limits.ts), as the backend.
    if (attempts.blocked('EXECUTIVE_SIGNIN', executive.id)) {
        return { success: false, error: attempts.TOO_MANY_SIGNINS };
    }
    const check = await verifyRiderPassword(executive.password, password);
    if (!check.ok) {
        attempts.failed('EXECUTIVE_SIGNIN', executive.id);
        return { success: false, error: 'Invalid password' };
    }
    attempts.reset('EXECUTIVE_SIGNIN', executive.id);

    // A legacy plain-text password was correct: store it as a hash from now on.
    if (check.needsRehash) {
        await db.updateRiderPassword(executive.id, await hashRiderPassword(password));
    }

    await startExecutiveSession(executive.id);

    redirect('/admin/orders');
}

export async function onboardExecutive(id: string, password: string) {
    if (usesApi('AUTH')) return backendAction('/api/executive/onboard', { id, password });
    const riders = await db.getRiders();
    const executive = riders.find(r => r.id === id);

    if (!executive) return { success: false, error: 'Executive not found' };

    // Onboarding only sets a FIRST password. Without this check anyone could replace any executive's password.
    if (executive.password) return { success: false, error: 'Executive already onboarded' };
    if (typeof password !== 'string' || !password) return { success: false, error: 'Password required' };

    await db.updateRiderPassword(id, await hashRiderPassword(password));

    await startExecutiveSession(executive.id);

    redirect('/admin/orders');
}

export async function logoutExecutive() {
    const cookieStore = await cookies();
    cookieStore.delete(EXECUTIVE_COOKIE);
    redirect('/login');
}

export async function getExecutiveSession() {
    const cookieStore = await cookies();
    // Only a signed token counts; a missing, forged, expired or legacy raw-id cookie is ignored.
    const executiveId = await verifyExecutiveToken(cookieStore.get(EXECUTIVE_COOKIE)?.value);

    if (executiveId) {
        const riders = await db.getRiders();
        return withoutPassword(riders.find(r => r.id === executiveId) || null);
    }

    // Try main session
    const session = await getSession();
    if (session?.user?.role === 'FIELD_EXECUTIVE') {
        const riders = await db.getRiders();
        
        // 1. Try to find user record to get phone
        const { prisma } = await import('@/lib/db');
        const prismaUser = await prisma.user.findUnique({ where: { id: session.user.id } });
        if (prismaUser?.phone) {
            const executive = riders.find(r => r.phone === prismaUser.phone);
            if (executive) return withoutPassword(executive);
        }

        // 2. Fallback to ID match
        const executiveById = riders.find(r => r.id === session.user.id);
        if (executiveById) return withoutPassword(executiveById);
    }

    return null;
}

function withoutPassword<T extends { password?: string | null }>(rider: T | null): Omit<T, 'password'> | null {
    if (!rider) return null;
    const { password, ...rest } = rider;
    return rest;
}

export async function getExecutiveOrders() {
    if (usesApi('ORDERS')) return (await backendRequest<any[]>('GET', '/api/executive/orders')).data ?? [];
    const executive = await getExecutiveSession();
    if (!executive) return [];

    const allOrders = await db.getAllOrders();
    // Filter orders assigned to this executive
    return allOrders.filter(o => o.riderId === executive.id);
}

/** The signed-in executive and one of THEIR orders; anything else is refused. */
async function requireOwnOrder(orderId: string) {
    const executive = await getExecutiveSession();
    if (!executive) throw new Error('Unauthorized');
    const { prisma } = await import('@/lib/db');
    const order = typeof orderId === 'string' && orderId ? await prisma.order.findUnique({ where: { id: orderId } }) : null;
    if (!order || order.riderId !== executive.id) throw new Error('Forbidden: Not your order');
    const actor: Actor = { role: 'FIELD_EXECUTIVE', id: executive.id, name: executive.name };
    return { executive, order, actor };
}

function revalidateOrderPages() {
    revalidatePath('/pickup/dashboard');
    revalidatePath('/admin/orders');
    revalidatePath('/orders');
}

// The executive's own status changes: fail an open pickup, confirm a pickup at the current (quoted or approved)
// price, or report the device delivered to the hub. A changed price goes through submitVerification instead.
export async function updateOrderStatus(orderId: string, status: string, reason?: string): Promise<{ success: boolean; status?: string; error?: string }> {
    if (usesApi('ORDERS')) {
        // status "awaiting_payment_code": the partner wallet pays this customer, so the partner's code comes first.
        const r = await backendRequest<{ status?: string; error?: string }>('POST', executiveOrderPath(orderId, 'status'), { body: { status, reason }, keepErrors: true });
        revalidateOrderPages();
        if (r.status >= 300) return { success: false, error: r.data?.error || 'Could not update the order. Try again.' };
        return { success: true, status: r.data?.status };
    }
    const { order, actor } = await requireOwnOrder(orderId);

    if (status === 'failed') await failOrder(order, actor, reason || 'Handled by executive');
    else if (status === 'picked_up') await confirmPickup(order);
    else if (status === 'completed') await completeAtHub(order);
    else throw new Error('Invalid: Status');

    revalidateOrderPages();
    return { success: true };
}

// Verification result. Decline: the order fails. Pickup at the quoted price: picked up. Pickup at another price:
// the order waits for approval (status pending_verification) — the device may not be collected until it is approved.
export async function submitVerification(orderId: string, payload: { riderAnswers: any, verificationImages: string[], offeredPrice: number, status?: string }) {
    if (usesApi('ORDERS')) {
        const { data } = await backendRequest<{ success: boolean; status: string; emailed?: boolean }>('POST', executiveOrderPath(orderId, 'verification'), { body: payload });
        revalidateOrderPages();
        return data!;
    }
    const { order, actor } = await requireOwnOrder(orderId);

    if (payload?.status === 'failed') {
        await failOrder(order, actor, payload.riderAnswers?.notes || 'Verification declined by executive');
        const { prisma } = await import('@/lib/db');
        await prisma.order.update({
            where: { id: order.id },
            data: {
                riderAnswers: JSON.stringify(payload.riderAnswers ?? null),
                verificationImages: Array.isArray(payload.verificationImages) ? payload.verificationImages.filter(i => typeof i === 'string') : [],
                offeredPrice: Number.isFinite(Number(payload.offeredPrice)) ? Math.round(Number(payload.offeredPrice)) : null,
            },
        });
        revalidateOrderPages();
        return { success: true, status: 'failed' };
    }

    const result = await submitPickup(order, {
        price: payload?.offeredPrice,
        riderAnswers: payload?.riderAnswers,
        images: payload?.verificationImages,
        updatedAnswers: payload?.riderAnswers?.answers,
    });
    revalidateOrderPages();
    return { success: true, status: result.status };
}

// The customer's code that accepts a changed price (emailed when the check or an approval changed it): the right code
// picks the device up at that price. Only through the backend, which keeps the codes. Errors come back as values (a
// wrong code says how many tries are left), since thrown messages do not reach the page in production.
export async function confirmPriceCodeByExecutive(orderId: string, code: string): Promise<{ success: boolean; status?: string; error?: string }> {
    if (!usesApi('ORDERS')) return { success: false, error: 'Customer codes need the Fonzkart API.' };
    const r = await backendRequest<{ success?: boolean; status?: string; error?: string }>('POST', executiveOrderPath(orderId, 'price-code'), { body: { code }, keepErrors: true });
    revalidateOrderPages();
    return r.status < 300 ? { success: true, status: r.data?.status } : { success: false, error: r.data?.error || 'Could not confirm the code. Try again.' };
}

// Emails the customer a new code for the changed price.
export async function resendPriceCodeByExecutive(orderId: string): Promise<{ success: boolean; sentTo?: string; error?: string }> {
    if (!usesApi('ORDERS')) return { success: false, error: 'Customer codes need the Fonzkart API.' };
    const r = await backendRequest<{ emailed?: boolean; sentTo?: string; error?: string }>('POST', executiveOrderPath(orderId, 'price-code/resend'), { keepErrors: true });
    revalidateOrderPages();
    if (r.status >= 300) return { success: false, error: r.data?.error || 'Could not send a new code. Try again.' };
    return r.data?.emailed ? { success: true, sentTo: r.data.sentTo } : { success: false, error: 'The email could not be sent. Try again in a minute.' };
}

// The partner's payment code: the partner wallet pays the customer and the device is picked up.
export async function confirmPaymentCodeByExecutive(orderId: string, code: string): Promise<{ success: boolean; error?: string }> {
    if (!usesApi('ORDERS')) return { success: false, error: 'Payment codes need the Fonzkart API.' };
    const r = await backendRequest<{ success?: boolean; error?: string }>('POST', executiveOrderPath(orderId, 'payment-code'), { body: { code }, keepErrors: true });
    revalidateOrderPages();
    return r.status < 300 ? { success: true } : { success: false, error: r.data?.error || 'Could not confirm the code. Try again.' };
}

// Emails the partner a new payment code.
export async function resendPaymentCodeByExecutive(orderId: string): Promise<{ success: boolean; sentTo?: string; error?: string }> {
    if (!usesApi('ORDERS')) return { success: false, error: 'Payment codes need the Fonzkart API.' };
    const r = await backendRequest<{ emailed?: boolean; sentTo?: string; error?: string }>('POST', executiveOrderPath(orderId, 'payment-code/resend'), { keepErrors: true });
    revalidateOrderPages();
    if (r.status >= 300) return { success: false, error: r.data?.error || 'Could not send a new code. Try again.' };
    return r.data?.emailed ? { success: true, sentTo: r.data.sentTo } : { success: false, error: 'The email could not be sent. Try again in a minute.' };
}

// The executive paid the customer (cash at the door, or a gift card / UPI / bank transfer they sent).
export async function markPayoutPaidByExecutive(orderId: string, reference?: string) {
    if (usesApi('ORDERS')) {
        const { data } = await backendRequest<{ success: boolean; payout: unknown }>('POST', executiveOrderPath(orderId, 'payout'), { body: { reference } });
        revalidateOrderPages();
        return data!;
    }
    const { order, actor } = await requireOwnOrder(orderId);
    const payout = await markPayoutPaid(order, actor, reference);
    revalidateOrderPages();
    return { success: true, payout };
}

export type ImeiCheckResult = {
    imei: string;
    verdict: 'match' | 'mismatch' | 'check' | 'unknown' | 'invalid';
    detected: string | null;
    expected: string;
    message: string;
};

// Which phone a full IMEI belongs to, compared with the order's device (the backend's IMEI check). Advice only: null
// when the check is not available, and the pickup goes on as before.
export async function checkImeiByExecutive(orderId: string, imei: string): Promise<ImeiCheckResult | null> {
    if (!process.env.BACKEND_URL || !/^[0-9]{15}$/.test(imei)) return null;
    try {
        const r = await backendRequest<ImeiCheckResult>('GET', executiveOrderPath(orderId, 'imei'), { query: { imei }, keepErrors: true });
        return r.status < 300 ? r.data : null;
    } catch {
        return null;
    }
}
