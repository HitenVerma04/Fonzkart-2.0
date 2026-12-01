// A partner's device categories (backend /api/partner-categories). In the Partner app the partner ticks what they buy
// (smartphones, tablets, ...): the first choice is free, dropping one later is immediate, and adding one is a request
// that an admin or the zonal head of the partner's city approves (all or some) or rejects in the Admin app, usually
// within a day. Orders only go to partners who take their category; a partner who has not chosen gets every category.
import { useQuery } from '@tanstack/react-query';
import { ApiError, request } from './client';

export type CategoryRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface CategoryOption {
  id: string;
  label: string;
}

export interface CategoryRequestItem {
  id: string;
  partnerId: string;
  categories: string[];
  note: string | null;
  status: CategoryRequestStatus;
  /** The categories that were added (all or some of `categories`). */
  approved: string[];
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

/** What the Admin app lists: the request with its partner and the partner's categories now. */
export interface CategoryRequestForReview extends CategoryRequestItem {
  partner: { id: string; name: string; email: string; phone: string | null; categories: string[] } | null;
}

export interface MyCategories {
  /** Empty: not chosen yet (the partner gets every category). */
  categories: string[];
  chosen: boolean;
  options: CategoryOption[];
  /** "Approval usually takes up to 1 day." */
  approvalTime: string;
  requests: CategoryRequestItem[];
}

/** The partner categories, as the backend lists them (for screens that have no options list at hand). */
export const PARTNER_CATEGORY_LABELS: Record<string, string> = {
  smartphone: 'Smartphones', tablet: 'Tablets', laptop: 'Laptops', watch: 'Smartwatches', earbuds: 'Earbuds',
  camera: 'Cameras', smarttv: 'Smart TVs', console: 'Consoles', desktop: 'Desktops',
};

export const categoryNames = (ids: string[]) => ids.map(id => PARTNER_CATEGORY_LABELS[id] ?? id).join(', ');

type Result = { success?: boolean; error?: string; approved?: number; id?: string };
const base = '/api/partner-categories';
const enc = encodeURIComponent;

export const partnerCategoriesApi = {
  mine: async (signal?: AbortSignal) => (await request<MyCategories>('GET', `${base}/mine`, { signal })).data,
  /** The first choice (any), or dropping some later. */
  save: async (categories: string[]) => (await request<Result>('PUT', `${base}/mine`, { body: { categories } })).data ?? {},
  ask: async (categories: string[], note: string) =>
    (await request<Result>('POST', `${base}/requests`, { body: { categories, note } })).data ?? {},
  cancel: async (id: string) => (await request<Result>('DELETE', `${base}/requests/${enc(id)}`)).data ?? {},
  list: async (status: 'pending' | 'decided', signal?: AbortSignal) =>
    (await request<CategoryRequestForReview[]>('GET', `${base}/requests`, { query: { status }, signal })).data ?? [],
  /** `categories`: the ones to approve (all of the request's when left out). */
  approve: async (id: string, categories?: string[], note?: string) =>
    (await request<Result>('POST', `${base}/requests/${enc(id)}/approve`, { body: { categories, note } })).data ?? {},
  reject: async (id: string, note?: string) =>
    (await request<Result>('POST', `${base}/requests/${enc(id)}/reject`, { body: { note } })).data ?? {},
};

/** What to show when loading fails: a server without this feature yet answers 404. */
export function partnerCategoriesError(error: unknown): string {
  if (error instanceof ApiError && (error.status === 404 || error.status === 405)) {
    return 'Device categories are not switched on yet: the Fonzkart server needs its latest update. Please try again after it is live.';
  }
  return error instanceof Error ? error.message : 'Could not load device categories.';
}

export const partnerCategoryKeys = {
  mine: ['staff', 'partner-categories', 'mine'] as const,
  list: (status: 'pending' | 'decided') => ['staff', 'partner-categories', status] as const,
};

/** Partner app: my categories, the options and my requests. */
export function useMyCategories(enabled: boolean) {
  return useQuery({ queryKey: partnerCategoryKeys.mine, queryFn: ({ signal }) => partnerCategoriesApi.mine(signal), enabled });
}

/** Admin app: category requests to decide (pending) or already decided. */
export function useCategoryRequests(status: 'pending' | 'decided', enabled = true) {
  return useQuery({
    queryKey: partnerCategoryKeys.list(status),
    queryFn: ({ signal }) => partnerCategoriesApi.list(status, signal),
    enabled,
    refetchInterval: status === 'pending' ? 30_000 : false,
  });
}
