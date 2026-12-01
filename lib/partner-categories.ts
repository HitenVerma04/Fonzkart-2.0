// A partner's device categories: the sell categories (components/sell/CategorySelector.tsx) a partner takes orders
// for. The same list as the backend's PartnerCategories.java, which owns the choices and requests
// (/api/partner-categories). A partner with no categories has not chosen yet and gets every category. The first choice
// is free; adding one later needs an admin's (or the zonal head's) approval; dropping one does not.

export const PARTNER_CATEGORIES = [
    { id: 'smartphone', label: 'Smartphones' },
    { id: 'tablet', label: 'Tablets' },
    { id: 'laptop', label: 'Laptops' },
    { id: 'watch', label: 'Smartwatches' },
    { id: 'earbuds', label: 'Earbuds' },
    { id: 'camera', label: 'Cameras' },
    { id: 'smarttv', label: 'Smart TVs' },
    { id: 'console', label: 'Consoles' },
    { id: 'desktop', label: 'Desktops' },
] as const;

export type PartnerCategoryId = (typeof PARTNER_CATEGORIES)[number]['id'];

/** The key under which an order's answers record its device category (set when the order is placed). */
export const ORDER_CATEGORY_KEY = 'deviceCategory';

const IDS = new Set<string>(PARTNER_CATEGORIES.map(c => c.id));

export const isPartnerCategory = (id: unknown): id is PartnerCategoryId => typeof id === 'string' && IDS.has(id);

export const categoryLabel = (id: string) => PARTNER_CATEGORIES.find(c => c.id === id)?.label ?? id;

/** The device category an order's answers (JSON text or object) record, or null for orders from before. */
export function orderCategory(answers: unknown): PartnerCategoryId | null {
    let value: unknown = answers;
    if (typeof answers === 'string') {
        try {
            value = JSON.parse(answers);
        } catch {
            return null;
        }
    }
    const category = value && typeof value === 'object' ? (value as Record<string, unknown>)[ORDER_CATEGORY_KEY] : null;
    return isPartnerCategory(category) ? category : null;
}

/** Whether a partner with these categories takes this order's category (none chosen, or the order's unknown: yes). */
export const takesCategory = (partnerCategories: string[] | null | undefined, category: string | null) =>
    !partnerCategories?.length || !category || partnerCategories.includes(category);

export type CategoryRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type CategoryRequestItem = {
    id: string;
    partnerId: string;
    categories: string[];
    note: string | null;
    status: CategoryRequestStatus;
    approved: string[];
    reviewNote: string | null;
    reviewedAt: string | null;
    createdAt: string;
};

export type MyCategories = {
    categories: string[];
    chosen: boolean;
    options: { id: string; label: string }[];
    approvalTime: string;
    requests: CategoryRequestItem[];
};

export type CategoryRequestForReview = CategoryRequestItem & {
    partner: { id: string; name: string; email: string; phone: string | null; categories: string[] } | null;
};
