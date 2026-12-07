import { NextResponse } from 'next/server';
import { backendRequest } from '@/lib/backend';
import { invoicePdfPath } from '@/lib/invoice';

// "Invoice" on an order (website): asks the backend for the order's invoice as the signed-in person, issuing it if
// needed, then opens its PDF. ?as=customer (my order), staff (partners, RMs, admins) or executive (my pickup). The
// backend refuses anyone the order does not belong to.
export const dynamic = 'force-dynamic';

const PATHS = {
    customer: (id: string) => `/api/orders/${id}/invoice`,
    staff: (id: string) => `/api/staff/orders/${id}/invoice`,
    executive: (id: string) => `/api/executive/orders/${id}/invoice`,
} as const;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const url = new URL(request.url);
    const as = url.searchParams.get('as');
    const path = PATHS[as === 'staff' || as === 'executive' ? as : 'customer'](encodeURIComponent(id));
    try {
        const { data } = await backendRequest<{ token: string; copy: 'customer' | 'partner' }>('GET', path);
        if (!data?.token) throw new Error('Internal error');
        return NextResponse.redirect(new URL(invoicePdfPath(data.token, data.copy), url), 303);
    } catch (e) {
        const message = e instanceof Error && e.message !== 'Internal error'
            ? e.message.replace(/^(Invalid|Forbidden): /, '')
            : 'The invoice could not be loaded. Please try again in a minute.';
        return new Response(message, { status: message === 'Unauthorized' ? 401 : 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
}
