'use server';

// Partner onboarding on the website: a business applies on /become-a-partner with its certificate of incorporation (and
// GSTIN and GST certificate when it has GST) and confirms its email with a code; staff review applications on
// /admin/partner-applications. Everything is done by the backend (PartnerApplicationController); without BACKEND_URL
// the pages say the form is not available.
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { backendRequest } from '@/lib/backend';

export type PartnerApplication = {
    id: string;
    status: 'pending' | 'approved' | 'rejected';
    source: 'website' | 'partner_app' | 'admin';
    name: string;
    email: string;
    phone: string | null;
    businessName: string;
    gstin: string | null;
    address: string | null;
    city: { id: string; name: string } | null;
    pincodes: string[];
    hasGstDocument: boolean;
    hasPassword: boolean;
    submittedBy: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    reviewNote: string | null;
    createdAt: string;
    canReview: boolean;
};

export type PartnerApplicationList = { applications: PartnerApplication[]; cities: { id: string; name: string }[]; canReview: boolean };

type Result<T = {}> = ({ success: true } & T) | { success: false; error: string };

const available = () => !!process.env.BACKEND_URL;

/** The cities a business can apply for (active cities). */
export async function fetchApplyCities(): Promise<{ id: string; name: string }[]> {
    if (!available()) return [];
    try {
        return (await backendRequest<{ id: string; name: string }[]>('GET', '/api/partner-applications/cities')).data ?? [];
    } catch {
        return [];
    }
}

/** Posts the multipart form to the backend, passing on the visitor's address for the hourly limit. */
async function postForm(path: string, form: FormData, signedIn: boolean): Promise<{ status: number; data: any }> {
    if (signedIn) {
        const r = await backendRequest<any>('POST', path, { form, keepErrors: true });
        return { status: r.status, data: r.data };
    }
    const h = await headers();
    const forwarded = h.get('x-forwarded-for') ?? h.get('x-real-ip') ?? '';
    const res = await fetch(new URL(path, process.env.BACKEND_URL), {
        method: 'POST',
        headers: { Accept: 'application/json', ...(forwarded ? { 'X-Forwarded-For': forwarded } : {}) },
        body: form,
        cache: 'no-store',
        signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    return { status: res.status, data };
}

const errorOf = (r: { status: number; data: any }, fallback: string) =>
    r.data && typeof r.data.error === 'string' ? r.data.error
        : r.status === 413 ? 'The documents are too large. Each can be at most 5 MB.'
        : fallback;

/** A business applies: the backend saves it and emails a 6-digit code. */
export async function applyAsPartner(form: FormData): Promise<Result<{ id: string; email: string }>> {
    if (!available()) return { success: false, error: 'Partner sign-up is not available right now. Please try again later.' };
    form.set('source', 'website');
    try {
        const r = await postForm('/api/partner-applications', form, false);
        if (r.status >= 300) return { success: false, error: errorOf(r, 'Could not send the application. Try again.') };
        return { success: true, id: r.data.id, email: r.data.email };
    } catch {
        return { success: false, error: 'Could not send the application. Check your connection and try again.' };
    }
}

export async function verifyPartnerApplication(id: string, code: string): Promise<Result> {
    try {
        const r = await backendRequest<any>('POST', `/api/partner-applications/${encodeURIComponent(id)}/verify`, { body: { code }, keepErrors: true });
        return r.status >= 300 ? { success: false, error: errorOf(r, 'That code did not work. Try again.') } : { success: true };
    } catch {
        return { success: false, error: 'That code did not work. Try again.' };
    }
}

export async function resendPartnerApplicationCode(id: string): Promise<Result<{ email: string }>> {
    try {
        const r = await backendRequest<any>('POST', `/api/partner-applications/${encodeURIComponent(id)}/resend`, { keepErrors: true });
        return r.status >= 300 ? { success: false, error: errorOf(r, 'Could not send a new code.') } : { success: true, email: r.data.email };
    } catch {
        return { success: false, error: 'Could not send a new code.' };
    }
}

// ------------------------------------------------------------------------------------------------ staff

export async function fetchPartnerApplications(status: 'pending' | 'approved' | 'rejected'): Promise<PartnerApplicationList | null> {
    if (!available()) return null;
    try {
        const r = await backendRequest<PartnerApplicationList>('GET', '/api/staff/partner-applications', { query: { status }, keepErrors: true });
        return r.status >= 300 ? null : r.data;
    } catch {
        return null;
    }
}

/** An admin onboards a partner with the documents: straight to review. */
export async function onboardPartner(form: FormData): Promise<Result<{ id: string }>> {
    if (!available()) return { success: false, error: 'Not available right now.' };
    try {
        const r = await postForm('/api/staff/partner-applications', form, true);
        if (r.status >= 300) return { success: false, error: errorOf(r, 'Could not send it for approval. Try again.') };
        revalidatePath('/admin/partner-applications');
        return { success: true, id: r.data.id };
    } catch {
        return { success: false, error: 'Could not send it for approval. Try again.' };
    }
}

export async function approvePartnerApplication(id: string): Promise<Result<{ pincodesSkipped: number }>> {
    try {
        const r = await backendRequest<any>('POST', `/api/staff/partner-applications/${encodeURIComponent(id)}/approve`, { body: {}, keepErrors: true });
        if (r.status >= 300) return { success: false, error: errorOf(r, 'Could not approve it. Try again.') };
        revalidatePath('/admin/partner-applications');
        revalidatePath('/admin/partners');
        return { success: true, pincodesSkipped: r.data?.pincodesSkipped ?? 0 };
    } catch {
        return { success: false, error: 'Could not approve it. Try again.' };
    }
}

export async function rejectPartnerApplication(id: string, note: string): Promise<Result> {
    try {
        const r = await backendRequest<any>('POST', `/api/staff/partner-applications/${encodeURIComponent(id)}/reject`, { body: { note }, keepErrors: true });
        if (r.status >= 300) return { success: false, error: errorOf(r, 'Could not reject it. Try again.') };
        revalidatePath('/admin/partner-applications');
        return { success: true };
    } catch {
        return { success: false, error: 'Could not reject it. Try again.' };
    }
}

/** A website link that opens the document for 10 minutes (served through /api/partner-documents/<token>). */
export async function partnerDocumentLink(id: string, kind: 'incorporation' | 'gst'): Promise<Result<{ url: string }>> {
    try {
        const r = await backendRequest<{ url: string }>('GET', `/api/staff/partner-applications/${encodeURIComponent(id)}/documents/${kind}/link`, { keepErrors: true });
        if (r.status >= 300 || !r.data?.url) return { success: false, error: errorOf(r, 'Could not open the document.') };
        return { success: true, url: r.data.url };
    } catch {
        return { success: false, error: 'Could not open the document.' };
    }
}
