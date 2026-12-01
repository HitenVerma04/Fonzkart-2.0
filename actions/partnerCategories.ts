'use server';

// A partner's device categories on the website: the same backend calls the Partner and Admin apps make
// (PartnerCategoryController, /api/partner-categories). The backend checks every role.
import { revalidatePath } from 'next/cache';
import { backendRequest } from '@/lib/backend';
import type { CategoryRequestForReview, MyCategories } from '@/lib/partner-categories';

type Result = { ok: true } | { ok: false; error: string };
type Answer = { success?: boolean; id?: string; error?: string };

const enc = encodeURIComponent;

async function act(method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, fallback: string, paths: string[]): Promise<Result> {
    try {
        const { data } = await backendRequest<Answer>(method, path, { body });
        if (data && typeof data === 'object' && data.error) return { ok: false, error: data.error };
        paths.forEach(p => revalidatePath(p));
        return { ok: true };
    } catch (e) {
        return { ok: false, error: e instanceof Error && e.message !== 'Internal error' ? e.message : fallback };
    }
}

// ---- Partners ----

export async function fetchMyCategories(): Promise<MyCategories | null> {
    try {
        return (await backendRequest<MyCategories>('GET', '/api/partner-categories/mine')).data;
    } catch {
        return null;
    }
}

/** The first choice (any categories), or dropping some later. */
export async function saveMyCategories(categories: string[]): Promise<Result> {
    return act('PUT', '/api/partner-categories/mine', { categories }, 'Could not save your categories.', ['/admin/categories']);
}

export async function askForCategories(categories: string[], note: string): Promise<Result> {
    return act('POST', '/api/partner-categories/requests', { categories, note }, 'Could not send the request.', ['/admin/categories']);
}

export async function cancelCategoryRequest(id: string): Promise<Result> {
    return act('DELETE', `/api/partner-categories/requests/${enc(id)}`, undefined, 'Could not cancel the request.', ['/admin/categories']);
}

// ---- Reviewers (admins, zonal heads) ----

export async function fetchCategoryRequests(status: 'pending' | 'decided'): Promise<CategoryRequestForReview[] | null> {
    try {
        return (await backendRequest<CategoryRequestForReview[]>('GET', '/api/partner-categories/requests', { query: { status } })).data ?? [];
    } catch {
        return null;
    }
}

export async function approveCategoryRequest(id: string, categories: string[]): Promise<Result> {
    return act('POST', `/api/partner-categories/requests/${enc(id)}/approve`, { categories }, 'Could not approve the request.', ['/admin/category-requests']);
}

export async function rejectCategoryRequest(id: string, note: string): Promise<Result> {
    return act('POST', `/api/partner-categories/requests/${enc(id)}/reject`, { note }, 'Could not reject the request.', ['/admin/category-requests']);
}
