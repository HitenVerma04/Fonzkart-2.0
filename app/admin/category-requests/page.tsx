import { redirect } from 'next/navigation';
import { fetchCategoryRequests } from '@/actions/partnerCategories';
import { CategoryRequestsAdmin } from '@/components/admin/CategoryRequestsAdmin';
import { CITY_STAFF, hasStaffRole } from '@/lib/staff-access';

export const dynamic = 'force-dynamic';

export default async function CategoryRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
    if (!(await hasStaffRole(CITY_STAFF))) redirect('/admin');
    const tab = (await searchParams).status === 'decided' ? 'decided' : 'pending';
    const [pending, decided] = await Promise.all([fetchCategoryRequests('pending'), tab === 'decided' ? fetchCategoryRequests('decided') : Promise.resolve(null)]);
    const requests = tab === 'pending' ? pending : decided;
    return (
        <div className="mx-auto max-w-4xl space-y-6 pb-20">
            <h1 className="text-2xl font-black sm:text-3xl">Category requests</h1>
            {requests ? <CategoryRequestsAdmin tab={tab} requests={requests} pendingCount={pending?.length ?? 0} />
                : <p className="text-muted-foreground">Category requests could not be loaded. Please try again.</p>}
        </div>
    );
}
