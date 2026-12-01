import { redirect } from 'next/navigation';
import { fetchMyCategories } from '@/actions/partnerCategories';
import { DeviceCategories } from '@/components/admin/DeviceCategories';
import { hasStaffRole } from '@/lib/staff-access';

export const dynamic = 'force-dynamic';

export default async function DeviceCategoriesPage() {
    if (!(await hasStaffRole(['PARTNER']))) redirect('/admin');
    const data = await fetchMyCategories();
    return (
        <div className="mx-auto max-w-4xl space-y-6 pb-20">
            <h1 className="text-2xl font-black sm:text-3xl">Device categories</h1>
            {data ? <DeviceCategories data={data} /> : <p className="text-muted-foreground">Your categories could not be loaded. Please try again.</p>}
        </div>
    );
}
