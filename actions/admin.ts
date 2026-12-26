'use server';

import { db } from '@/lib/store';
import { getSession } from '@/lib/session';
import { SUPER_ADMIN_EMAILS } from '@/lib/auth-utils';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'crypto';
import { sendSystemEmail } from '@/lib/email';
import { rupees } from '@/lib/order-status';
import { prisma } from '@/lib/db';
import {
    ADMINS, FORBIDDEN_SCOPE, FORBIDDEN_TEAM, PARTNER_MANAGERS, RIDER_MANAGERS, requireAssignableTarget,
    requireStaffRole, riderTeamPartnerIds, zonalHeadManagedCityIds,
} from '@/lib/staff-access';
import { ORDER_DELETERS, ORDER_STAFF, PARTNER_ROUTERS, requireOrderAccess } from '@/lib/order-access';
import * as orderWorkflow from '@/lib/order-workflow';
import { backendRequest, usesApi } from '@/lib/backend';

// With USE_API_ORDERS=1 the order actions below go to the Spring Boot backend (as the Partner and Admin apps).
const staffOrderPath = (orderId: string, suffix = '') => `/api/staff/orders/${encodeURIComponent(orderId)}${suffix}`;
async function staffOrderAction<T>(orderId: string, body: Record<string, unknown>): Promise<T> {
    return (await backendRequest<T>('POST', staffOrderPath(orderId), { body })).data!;
}

// With USE_API_STAFF=1 role management, executives, cities and pricing rules go to the backend (as the Admin app);
// the backend makes the same access checks and returns the same results.
async function staffChange<T = any>(method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, paths: string[]): Promise<T> {
    const { data } = await backendRequest<T>(method, path, { body });
    for (const p of paths) revalidatePath(p);
    return data as T;
}

// Auth check helper: SUPER_ADMIN or ADMIN only (database role). Partners, field executives, zonal heads and
// relationship managers may enter the admin panel, but that does not make them administrators.
async function requireAdmin() {
    return requireStaffRole(ADMINS);
}

// --- Admins & Staff ---

export async function getAdmins() {
    await requireAdmin();
    return await db.getAdmins();
}

export async function addAdmin(email: string) {
    if (usesApi('STAFF')) return staffChange('POST', '/api/staff/admins', { email }, ['/admin/admins']);
    await requireAdmin();
    const cleanEmail = email.trim().toLowerCase();
    const user = await db.findUserByEmail(cleanEmail);
    if (!user) return { success: false, error: 'User not found. They must register first.' };

    await prisma.user.update({
        where: { id: user.id },
        data: { role: 'ADMIN' }
    });
    revalidatePath('/admin/admins');
    return { success: true };
}

export async function addZonalHead(email: string) {
    if (usesApi('STAFF')) return staffChange('POST', '/api/staff/zonal-heads/grant', { email }, ['/admin/admins', '/admin/zonal-heads']);
    await requireAdmin();
    const cleanEmail = email.trim().toLowerCase();
    const user = await db.findUserByEmail(cleanEmail);
    if (!user) return { success: false, error: 'User not found. They must register first.' };

    await prisma.user.update({
        where: { id: user.id },
        data: { role: 'ZONAL_HEAD' }
    });
    revalidatePath('/admin/admins');
    revalidatePath('/admin/zonal-heads');
    return { success: true };
}

export async function addRelationshipManager(email: string) {
    if (usesApi('STAFF')) return staffChange('POST', '/api/staff/relationship-managers/grant', { email }, ['/admin/admins', '/admin/relationship-managers']);
    await requireAdmin();
    const cleanEmail = email.trim().toLowerCase();
    const user = await db.findUserByEmail(cleanEmail);
    if (!user) return { success: false, error: 'User not found. They must register first.' };

    await prisma.user.update({
        where: { id: user.id },
        data: { role: 'RELATIONSHIP_MANAGER' }
    });
    revalidatePath('/admin/admins');
    revalidatePath('/admin/relationship-managers');
    return { success: true };
}

// Used by the Users page (admins) and the Partners page (also zonal heads and relationship managers).
export async function addPartner(email: string, cityId?: string, managerId?: string) {
    if (usesApi('STAFF')) return staffChange('POST', '/api/staff/partners/grant', { email, cityId, managerId }, ['/admin/admins', '/admin/partners']);
    const staff = await requireStaffRole(PARTNER_MANAGERS);
    const cleanEmail = email.trim().toLowerCase();
    const user = await db.findUserByEmail(cleanEmail);
    if (!user) return { success: false, error: `User "${cleanEmail}" not found. They must register first.` };
    requireAssignableTarget(staff, user, 'PARTNER');
    // A zonal head may only place partners in their own cities (as the Partners page offers) and under themselves.
    if (staff.role === 'ZONAL_HEAD'
        && ((cityId && !(await zonalHeadManagedCityIds(staff)).includes(cityId)) || (managerId && managerId !== staff.id))) {
        throw new Error(FORBIDDEN_SCOPE);
    }

    await prisma.user.update({
        where: { id: user.id },
        data: { 
            role: 'PARTNER',
            managerId: managerId || null,
            ...(cityId ? { cityId } : {}),
            // A partner brought in by a relationship manager is that RM's partner (orders, executives, routing).
            ...(staff.role === 'RELATIONSHIP_MANAGER' ? { relationshipManagerId: staff.id } : {})
        }
    });

    revalidatePath('/admin/admins');
    revalidatePath('/admin/partners');
    return { success: true };
}

export async function updatePartnerManager(partnerId: string, managerId: string | null) {
    if (usesApi('STAFF')) return staffChange('PUT', `/api/staff/partners/${enc(partnerId)}/manager`, { managerId }, ['/admin/partners']);
    await requireAdmin();
    await prisma.user.update({
        where: { id: partnerId },
        data: { managerId: managerId }
    });
    revalidatePath('/admin/partners');
    return { success: true };
}

export async function toggleFeaturedCity(id: string, isFeatured: boolean) {
    if (usesApi('STAFF')) return staffChange('PUT', `/api/cities/${enc(id)}/featured`, { isFeatured }, ['/', '/admin/homepage']);
    await requireAdmin();
    await prisma.city.update({
        where: { id },
        data: { isFeatured }
    });
    revalidatePath('/');
    revalidatePath('/admin/homepage');
    return { success: true };
}

export async function updateCityDisplayOrder(id: string, order: number) {
    if (usesApi('STAFF')) return staffChange('PUT', `/api/cities/${enc(id)}/display-order`, { order }, ['/', '/admin/homepage']);
    await requireAdmin();
    await prisma.city.update({
        where: { id },
        data: { displayOrder: parseInt(order.toString()) }
    });
    revalidatePath('/');
    revalidatePath('/admin/homepage');
    return { success: true };
}

async function requireZonalOrAdmin() {
    const session = await getSession();
    if (!session || !session.user) throw new Error('Unauthorized');
    const roles = ['SUPER_ADMIN', 'ADMIN', 'ZONAL_HEAD', 'RELATIONSHIP_MANAGER'];
    if (!roles.includes(session.user.role || '')) throw new Error('Forbidden: Admin or Zonal Head access required');
}

// Not used by any page. Admins may list anyone's partners, a zonal head only their own.
export async function getPartnersManagedBy(managerId: string) {
    const staff = await requireStaffRole([...ADMINS, 'ZONAL_HEAD']);
    if (staff.role === 'ZONAL_HEAD' && managerId !== staff.id) throw new Error(FORBIDDEN_SCOPE);
    return await prisma.user.findMany({
        where: { 
            managerId: managerId,
            role: 'PARTNER'
        },
        include: {
            city: true
        }
    });
}

// Used by the Users page (admins) and the Field Executives page (also zonal heads and partners).
export async function addFieldExecutive(email: string) {
    if (usesApi('STAFF')) return staffChange('POST', '/api/riders/field-executives', { email }, ['/admin/admins', '/admin/riders', '/admin/orders']);
    const staff = await requireStaffRole(RIDER_MANAGERS, 'Forbidden: Insufficient privileges to grant executive access');

    const cleanEmail = email.trim().toLowerCase();
    const user = await db.findUserByEmail(cleanEmail);
    if (!user) return { success: false, error: 'User not found. They must register first.' };
    requireAssignableTarget(staff, user, 'FIELD_EXECUTIVE');

    await prisma.user.update({
        where: { id: user.id },
        data: { role: 'FIELD_EXECUTIVE' }
    });

    if (user.phone) {
        const existingRider = await prisma.rider.findFirst({
            where: { phone: user.phone }
        });

        if (!existingRider) {
            console.log(`[RoleMgmt] Synchronizing: Creating Rider record for ${user.name} (${user.phone})`);
            const partnerId = staff.role === 'PARTNER' ? staff.id : null;

            await prisma.rider.create({
                data: {
                    name: user.name,
                    phone: user.phone,
                    email: user.email,
                    status: 'available',
                    partnerId: partnerId
                }
            });
        } else if (staff.role === 'PARTNER' && !existingRider.partnerId) {
            await prisma.rider.update({
                where: { id: existingRider.id },
                data: { partnerId: staff.id }
            });
        }
    }

    revalidatePath('/admin/admins');
    revalidatePath('/admin/riders');
    revalidatePath('/admin/orders');
    return { success: true };
}

export async function removeAdmin(email: string) {
    if (usesApi('STAFF')) return staffChange('POST', '/api/staff/admins/remove', { email }, ['/admin/admins']);
    await requireAdmin();
    const session = await getSession();
    if (session?.user?.email === email) {
        return { success: false, error: 'Cannot remove yourself from admins' };
    }
    if (SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase())) {
        return { success: false, error: 'Cannot revoke access from protected Super Admin' };
    }

    await db.updateUserRole(email, 'USER');
    revalidatePath('/admin/admins');
    return { success: true };
}

export async function removeUserRole(email: string) {
    if (usesApi('STAFF')) {
        return staffChange('POST', '/api/staff/roles/remove', { email }, ['/admin', '/admin/admins', '/admin/zonal-heads',
            '/admin/relationship-managers', '/admin/partners', '/admin/riders', '/admin/orders']);
    }
    await requireAdmin();
    const session = await getSession();
    if (session?.user?.email === email) {
        return { success: false, error: 'Cannot remove your own role' };
    }
    if (SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase())) {
        return { success: false, error: 'Cannot revoke access from protected Super Admin' };
    }

    await db.updateUserRole(email, 'USER');
    
    // Comprehensive path revalidation
    revalidatePath('/admin');
    revalidatePath('/admin/admins');
    revalidatePath('/admin/zonal-heads');
    revalidatePath('/admin/relationship-managers');
    revalidatePath('/admin/partners');
    revalidatePath('/admin/riders');
    revalidatePath('/admin/orders');
    
    return { success: true };
}

// --- Brands ---
// With USE_API_CONTENT=1 catalog editing and the banner prices go to the backend (as the Admin app); the backend
// checks that the caller is an administrator.
const enc = encodeURIComponent;
async function content<T = { success: boolean }>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, query?: Record<string, string | undefined>) {
    return (await backendRequest<T>(method, path, { body, query })).data!;
}

export async function getBrands() {
    return await db.getBrands();
}

export async function addBrand(name: string, logo: string, category?: string, priority: number = 100) {
    let id: string;
    if (usesApi('CONTENT')) {
        id = (await content<{ success: boolean; id: string }>('POST', '/api/catalog/admin/brands', { name, logo, category, priority })).id;
    } else {
        await requireAdmin();
        id = name.toLowerCase().replace(/\s+/g, '-');
        const existing = await db.getBrand(id);

        if (existing) {
            if (category) {
                await db.addCategoryToBrand(id, category);
            }
            await db.updateBrand(id, name, logo, priority);
        } else {
            await db.addBrand({
                id,
                name,
                logo,
                categories: category ? [category] : []
            } as any);
        }
    }

    revalidatePath(`/admin/category/${category}`);
    revalidatePath('/sell');
    revalidatePath('/');
    return { success: true, id };
}

export async function deleteBrand(id: string, category?: string) {
    if (usesApi('CONTENT')) {
        await content('DELETE', `/api/catalog/admin/brands/${enc(id)}`, undefined, { category });
    } else {
        await requireAdmin();

        if (category) {
            const brand = await db.getBrand(id) as any;
            if (brand && brand.categories && brand.categories.includes(category)) {
                await db.removeCategoryFromBrand(id, category);
            } else if (brand && (!brand.categories || brand.categories.length === 0)) {
                await db.deleteBrand(id);
            }
        } else {
            await db.deleteBrand(id);
        }
    }

    if (category) revalidatePath(`/admin/category/${category}`);
    revalidatePath('/sell');
    revalidatePath('/');
    revalidatePath('/admin/brands');
    return { success: true };
}

export async function updateBrand(id: string, name: string, logo: string, priority?: number) {
    if (usesApi('CONTENT')) await content('PUT', `/api/catalog/admin/brands/${enc(id)}`, { name, logo, priority });
    else {
        await requireAdmin();
        await db.updateBrand(id, name, logo, priority);
    }
    revalidatePath('/admin/brands');
    revalidatePath('/sell');
    revalidatePath('/');
    return { success: true };
}

// --- Models ---

export async function getModels(brandId?: string) {
    return await db.getModels(brandId);
}

export async function addModel(brandId: string, name: string, img: string, category: string = 'smartphone', priority: number = 100) {
    let id: string;
    if (usesApi('CONTENT')) {
        id = (await content<{ success: boolean; id: string }>('POST', '/api/catalog/admin/models', { brandId, name, img, category, priority })).id;
    } else {
        await requireAdmin();
        id = randomUUID();
        await db.addModel({
            id,
            brandId,
            name,
            img,
            category,
            priority
        } as any);
    }
    revalidatePath('/admin/models');
    revalidatePath('/');
    return { success: true, id };
}

export async function updateModel(id: string, brandId: string, name: string, img: string, category: string = 'smartphone', priority: number = 100) {
    if (usesApi('CONTENT')) await content('PUT', `/api/catalog/admin/models/${enc(id)}`, { brandId, name, img, category, priority });
    else {
        await requireAdmin();
        await db.updateModel(id, brandId, name, img, category, priority);
    }
    revalidatePath('/admin/models');
    revalidatePath('/');
    return { success: true };
}

export async function reorderModels(items: { id: string, priority: number }[]) {
    if (usesApi('CONTENT')) await content('PUT', '/api/catalog/admin/models/order', items);
    else {
        await requireAdmin();
        await db.updateModelPriorities(items);
    }
    revalidatePath('/admin/models');
    revalidatePath('/sell');
    revalidatePath('/');
    return { success: true };
}

export async function deleteModel(id: string) {
    if (usesApi('CONTENT')) await content('DELETE', `/api/catalog/admin/models/${enc(id)}`);
    else {
        await requireAdmin();
        await db.deleteModel(id);
    }
    revalidatePath('/admin/models');
    return { success: true };
}

// --- Variants ---

export async function getVariants(modelId?: string) {
    return await db.getVariants(modelId);
}

export async function addVariant(modelId: string, name: string, basePrice: number) {
    let id: string;
    if (usesApi('CONTENT')) {
        id = (await content<{ success: boolean; id: string }>('POST', '/api/catalog/admin/variants', { modelId, name, basePrice })).id;
    } else {
        await requireAdmin();
        id = randomUUID();
        await db.addVariant({
            id,
            modelId,
            name,
            basePrice
        });
    }
    revalidatePath('/admin/variants');
    return { success: true, id };
}

export async function updateVariant(id: string, modelId: string, name: string, basePrice: number) {
    if (usesApi('CONTENT')) await content('PUT', `/api/catalog/admin/variants/${enc(id)}`, { modelId, name, basePrice });
    else {
        await requireAdmin();
        await db.updateVariant(id, modelId, name, basePrice);
    }
    revalidatePath('/admin/variants');
    return { success: true };
}

export async function deleteVariant(id: string) {
    if (usesApi('CONTENT')) await content('DELETE', `/api/catalog/admin/variants/${enc(id)}`);
    else {
        await requireAdmin();
        await db.deleteVariant(id);
    }
    revalidatePath('/admin/variants');
    return { success: true };
}

// --- Riders ---

// Field Executives page: admins (any partner), zonal heads (their partners or none), partners (themselves).
export async function addRider(name: string, phone: string, email?: string | null, partnerId?: string | null) {
    if (usesApi('STAFF')) return staffChange('POST', '/api/riders', { name, phone, email, partnerId }, ['/admin/riders']);
    const staff = await requireStaffRole(RIDER_MANAGERS);
    const team = await riderTeamPartnerIds(staff);
    if (team && !(partnerId ? team.includes(partnerId) : staff.role === 'ZONAL_HEAD')) throw new Error(FORBIDDEN_TEAM);
    await db.addRider({
        id: randomUUID(),
        name,
        phone,
        email: email || null,
        status: 'available',
        password: null,
        partnerId: partnerId || null
    });
    revalidatePath('/admin/riders');
    return { success: true };
}

// Admins: any rider or field-executive account. Zonal heads and partners: only riders of their own team, and only if
// an account with the same id is an ordinary or field-executive account (its role is reset to USER).
export async function deleteRider(id: string) {
    if (usesApi('STAFF')) return staffChange('DELETE', `/api/riders/${enc(id)}`, undefined, ['/admin/admins', '/admin/riders', '/admin/orders']);
    const staff = await requireStaffRole(RIDER_MANAGERS);
    const team = await riderTeamPartnerIds(staff);
    if (team) {
        const rider = await prisma.rider.findUnique({ where: { id } });
        if (!rider?.partnerId || !team.includes(rider.partnerId)) throw new Error(FORBIDDEN_TEAM);
        const account = await prisma.user.findUnique({ where: { id } });
        if (account) requireAssignableTarget(staff, account, 'FIELD_EXECUTIVE');
    }
    let wasUserResetted = false;
    let wasRiderDeleted = false;

    try {
        // 1. Reset user role if it's a User record
        const user = await prisma.user.findUnique({ where: { id } });
        if (user) {
            await prisma.user.update({
                where: { id },
                data: { role: 'USER' }
            });
            wasUserResetted = true;
        }

        // 2. Try to actually delete from Rider model
        // If it has orders, this will fail unless we handle it, but we'll try.
        try {
            await prisma.rider.delete({ where: { id } });
            wasRiderDeleted = true;
        } catch (riderError) {
            console.warn(`[RoleMgmt] Could not delete Rider record ${id} (likely has orders), but role was resetted if User existed.`);
        }

        revalidatePath('/admin/admins');
        revalidatePath('/admin/riders');
        revalidatePath('/admin/orders');

        if (wasUserResetted || wasRiderDeleted) {
            return { success: true };
        }
        return { success: false, error: 'Record not found in Users or Riders' };
    } catch (e: any) {
        console.error("deleteRider failure:", e);
        return { success: false, error: e.message };
    }
}

// Admins: any rider. Zonal heads: a rider of their team, moved to another of their partners or to none.
// (The page does not offer this to partners.)
export async function updateRiderPartner(riderId: string, partnerId: string | null) {
    if (usesApi('STAFF')) return staffChange('PUT', `/api/riders/${enc(riderId)}/partner`, { partnerId }, ['/admin/riders']);
    const staff = await requireStaffRole([...ADMINS, 'ZONAL_HEAD']);
    const team = await riderTeamPartnerIds(staff);
    if (team) {
        const rider = await prisma.rider.findUnique({ where: { id: riderId } });
        if (!rider?.partnerId || !team.includes(rider.partnerId) || (partnerId && !team.includes(partnerId))) {
            throw new Error(FORBIDDEN_TEAM);
        }
    }
    await db.updateRiderPartner(riderId, partnerId);
    revalidatePath('/admin/riders');
    return { success: true };
}

// --- Orders ---
// Who may act on which order: lib/order-access.ts. What each change does: lib/order-workflow.ts.

// Route (or re-route) an order to a partner: admins any partner, zonal heads their team, RMs their own partners.
export async function assignPartner(orderId: string, partnerId: string) {
    if (usesApi('ORDERS')) {
        const { data } = await backendRequest<{ success: boolean; changed: boolean }>('POST', staffOrderPath(orderId, '/partner'), { body: { partnerId } });
        revalidatePath('/admin/orders');
        revalidatePath('/admin/rm-dashboard');
        return data!;
    }
    const ctx = await requireOrderAccess(orderId, PARTNER_ROUTERS);
    const result = await orderWorkflow.assignPartner(ctx, partnerId);
    revalidatePath('/admin/orders');
    revalidatePath('/admin/rm-dashboard');
    return { success: true, changed: result.changed };
}

// Give an order to an executive: admins any; zonal heads, RMs and partners only executives of their partners.
/**
 * A partner accepts an open order (offered to every partner covering its pincode): the first to accept gets it.
 * Returns the error instead of throwing, so the partner sees "Another partner accepted this order first."
 */
export async function acceptOrder(orderId: string): Promise<{ success: boolean; error?: string }> {
    try {
        if (usesApi('ORDERS')) {
            await backendRequest('POST', staffOrderPath(orderId, '/accept'));
        } else {
            const { staff } = await requireOrderAccess(orderId, ['PARTNER']);
            const claimed = await prisma.order.updateMany({ where: { id: orderId, partnerId: null }, data: { partnerId: staff.id } });
            if (claimed.count === 0) {
                const order = await prisma.order.findUnique({ where: { id: orderId }, select: { partnerId: true } });
                if (order?.partnerId !== staff.id) return { success: false, error: 'Another partner accepted this order first.' };
            }
        }
        revalidatePath('/admin');
        revalidatePath('/admin/orders');
        return { success: true };
    } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'The order could not be accepted.' };
    }
}

export async function assignRider(orderId: string, riderId: string) {
    if (usesApi('ORDERS')) {
        // The backend also emails the customer who is coming.
        await backendRequest('POST', staffOrderPath(orderId, '/rider'), { body: { riderId } });
        revalidatePath('/admin');
        revalidatePath('/admin/orders');
        return { success: true };
    }
    const ctx = await requireOrderAccess(orderId, ORDER_STAFF);
    const rider = await orderWorkflow.assignRider(ctx, riderId);

    const order = await prisma.order.findUnique({
        where: { id: orderId },
        include: { user: true }
    });

    if (order?.user?.email) {
        const mailHtml = `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #3b82f6; border-radius: 10px;">
            <h2 style="color: #3b82f6;">Executive Assigned! 🚚</h2>
            <p>Dear ${order.user.name}, we have assigned an executive for your <b>${order.device}</b> pickup!</p>
            <div style="background-color: #f0fdf4; padding: 15px; border-radius: 8px; margin: 20px 0; border: 1px solid #10b981;">
                <p style="margin: 5px 0;"><b>Executive Name:</b> ${rider.name}</p>
                <p style="margin: 5px 0;"><b>Executive Contact:</b> ${rider.phone}</p>
                <p style="margin: 5px 0;"><b>Estimated Offer:</b> ${rupees(order.price)}</p>
            </div>
            <p>They will contact you shortly to coordinate the pickup time at your provided address.</p>
            <p style="color: #888; font-size: 12px; margin-top: 20px;">Fonzkart Logistics Tracking</p>
          </div>
        `;
        sendSystemEmail(order.user.email, 'Fonzkart: Executive Assigned for Pickup', mailHtml);
    }

    revalidatePath('/admin');
    revalidatePath('/admin/orders');
    return { success: true };
}

export async function restoreOrder(orderId: string) {
    if (usesApi('ORDERS')) {
        const result = await staffOrderAction<{ success: boolean; status: string }>(orderId, { action: 'restore_order' });
        revalidatePath('/admin/orders');
        return result;
    }
    const { order, staff } = await requireOrderAccess(orderId, ORDER_STAFF);
    const restoredStatus = await orderWorkflow.restoreOrder(order, await orderWorkflow.staffActor(staff));
    revalidatePath('/admin/orders');
    return { success: true, status: restoredStatus };
}

// Permanent deletion: admins and zonal heads (their orders) only, as the order API's DELETE.
export async function deleteOrder(orderId: string) {
    if (usesApi('ORDERS')) {
        await backendRequest('DELETE', staffOrderPath(orderId));
        revalidatePath('/admin/orders');
        return { success: true };
    }
    await requireOrderAccess(orderId, ORDER_DELETERS);
    await prisma.order.delete({ where: { id: orderId } });
    revalidatePath('/admin/orders');
    return { success: true };
}

export async function updateOrderHubStatus(orderId: string, hubStatus: 'handed_over' | 'pending') {
    if (usesApi('ORDERS')) {
        const result = await staffOrderAction<{ success: boolean; hubStatus: string }>(orderId, { action: 'update_hub_status', hubStatus });
        revalidatePath('/admin/orders');
        revalidatePath('/admin/riders');
        return result;
    }
    const { order, staff } = await requireOrderAccess(orderId, ORDER_STAFF);
    await orderWorkflow.setHubStatus(order, await orderWorkflow.staffActor(staff), hubStatus);
    revalidatePath('/admin/orders');
    revalidatePath('/admin/riders');
    return { success: true, hubStatus };
}

// Record that the customer was paid (once the device is collected).
export async function markPayoutPaid(orderId: string, reference?: string) {
    if (usesApi('ORDERS')) {
        const result = await staffOrderAction<{ success: boolean; payout: unknown }>(orderId, { action: 'mark_payout_paid', reference });
        revalidatePath('/admin/orders');
        revalidatePath('/orders');
        return result;
    }
    const { order, staff } = await requireOrderAccess(orderId, ORDER_STAFF);
    const payout = await orderWorkflow.markPayoutPaid(order, await orderWorkflow.staffActor(staff), reference);
    revalidatePath('/admin/orders');
    revalidatePath('/orders');
    return { success: true, payout };
}

// --- Evaluation Rules ---

export async function getEvaluationRules(category: string) {
    return await db.getEvaluationRules(category);
}

export async function upsertEvaluationRule(data: { category: string, questionKey: string, answerKey: string, label: string, deductionAmount: number, deductionPercent: number }) {
    if (usesApi('STAFF')) return staffChange('PUT', '/api/pricing/rules', data, [`/admin/category/${data.category}`, '/sell']);
    await requireAdmin();
    await db.upsertEvaluationRule(data);
    revalidatePath(`/admin/category/${data.category}`);
    revalidatePath('/sell');
    return { success: true };
}

/** How offers are priced for a category (the backend's formula): the lowest offer and each answer's built-in share. */
export type PricingSettings = {
    category: string;
    minOfferPercent: number;
    defaultMinOfferPercent: number;
    defaults: { questionKey: string; answerKey: string; percent: number }[];
    caps: Record<string, number>;
};

export async function getPricingSettings(category: string) {
    const { data } = await backendRequest<PricingSettings>('GET', '/api/pricing/settings', { query: { category } });
    return data;
}

/** Removes an admin's rule (administrators only): the answer takes its built-in share again. */
export async function deleteEvaluationRule(category: string, questionKey: string, answerKey: string) {
    try {
        await backendRequest('DELETE', '/api/pricing/rules', { query: { category, questionKey, answerKey } });
    } catch (e) {
        return { error: e instanceof Error ? e.message : 'Could not change it.' };
    }
    revalidatePath(`/admin/category/${category}`);
    return { success: true };
}

/** The max value the backend's rule suggests for a launch price (₹) and launch month (YYYY-MM). */
export async function suggestMaxValue(launchPrice: number, launched: string, category: string, brand: string) {
    try {
        const { data } = await backendRequest<{ maxValue: number; ageMonths: number; keptPercent: number; tier: string }>('GET', '/api/pricing/max-value',
            { query: { launchPrice: String(launchPrice), launched, category, brand } });
        return { success: true as const, ...data! };
    } catch (e) {
        return { error: e instanceof Error ? e.message : 'Could not work it out.' };
    }
}

/** The lowest offer, in percent of the max value, for every category (administrators only). */
export async function savePricingMinOffer(minOfferPercent: number) {
    try {
        await backendRequest('PUT', '/api/pricing/settings', { body: { minOfferPercent } });
    } catch (e) {
        return { error: e instanceof Error ? e.message : 'Could not save.' };
    }
    revalidatePath('/admin/category', 'layout');
    return { success: true };
}

import { fetchAllBannerPrices, saveBannerPriceItem } from '@/lib/banner-prices';

// --- Device Display Prices ---

export async function getDeviceDisplayPrices() {
    if (usesApi('CONTENT')) return (await backendRequest<any[]>('GET', '/api/content/banner-prices/admin')).data ?? [];
    await requireAdmin();
    return await fetchAllBannerPrices();
}

export async function updateDeviceDisplayPrice(
    id: string,
    displayPrice: string,
    categoryKey?: string,
    categoryName?: string
) {
    let result;
    if (usesApi('CONTENT')) {
        result = await content<any>('PUT', `/api/content/banner-prices/${enc(id)}`, { displayPrice, categoryKey, categoryName });
    } else {
        await requireAdmin();
        result = await saveBannerPriceItem(id, displayPrice, categoryKey, categoryName);
    }
    revalidatePath('/');
    revalidatePath('/admin/homepage');
    return result;
}
