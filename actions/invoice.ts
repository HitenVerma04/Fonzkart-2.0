'use server';

// Pickup invoices on the website: the same backend calls the apps make (InvoiceController). The backend checks every
// role; the invoice page's call is public (the invoice's unguessable token is what counts).
import { revalidatePath } from 'next/cache';
import { backendGet, backendRequest } from '@/lib/backend';
import type { InvoiceIssuer, InvoiceSummary, PartnerBusiness } from '@/lib/invoice';

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const enc = encodeURIComponent;

const failed = (e: unknown, fallback: string): { ok: false; error: string } =>
    ({ ok: false, error: e instanceof Error && e.message !== 'Internal error' ? e.message : fallback });

/** The invoice page's details; null when there is no such invoice (or the backend is not set up). */
export async function fetchInvoice(token: string): Promise<InvoiceSummary | null> {
    if (!process.env.BACKEND_URL || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
    try {
        return await backendGet<InvoiceSummary>(`/api/invoices/${enc(token)}`);
    } catch {
        return null;
    }
}

export async function fetchInvoiceIssuer(): Promise<InvoiceIssuer | null> {
    try {
        return (await backendRequest<{ issuer: InvoiceIssuer }>('GET', '/api/staff/invoice-settings')).data?.issuer ?? null;
    } catch {
        return null;
    }
}

export async function saveInvoiceIssuer(input: InvoiceIssuer): Promise<Result<InvoiceIssuer>> {
    try {
        const { data } = await backendRequest<{ issuer: InvoiceIssuer }>('PUT', '/api/staff/invoice-settings', { body: input });
        revalidatePath('/admin/invoices');
        return { ok: true, data: data?.issuer };
    } catch (e) {
        return failed(e, 'The details could not be saved. Please try again.');
    }
}

/** A partner's business details: their own (no id) or, for admins, any partner's. */
export async function fetchPartnerBusiness(partnerId?: string): Promise<PartnerBusiness | null> {
    try {
        const path = partnerId ? `/api/staff/partners/${enc(partnerId)}/business` : '/api/partner/business';
        return (await backendRequest<PartnerBusiness>('GET', path)).data ?? null;
    } catch {
        return null;
    }
}

export async function savePartnerBusiness(input: Pick<PartnerBusiness, 'businessName' | 'gstin' | 'address' | 'state'>,
    partnerId?: string): Promise<Result<PartnerBusiness>> {
    try {
        const path = partnerId ? `/api/staff/partners/${enc(partnerId)}/business` : '/api/partner/business';
        const { data } = await backendRequest<PartnerBusiness>('PUT', path, { body: input });
        revalidatePath('/admin/invoices');
        return { ok: true, data: data ?? undefined };
    } catch (e) {
        return failed(e, 'The details could not be saved. Please try again.');
    }
}
