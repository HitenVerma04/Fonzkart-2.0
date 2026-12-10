import { redirect } from 'next/navigation';
import { fetchApplyCities, fetchPartnerApplications } from '@/actions/partner-applications';
import PartnerApplicationsAdmin from '@/components/admin/PartnerApplicationsAdmin';
import { hasStaffRole } from '@/lib/staff-access';

export const dynamic = 'force-dynamic';

// Accountants review applications in the Admin app (the website's admin is not open to them).
const VIEWERS = ['SUPER_ADMIN', 'ADMIN', 'ZONAL_HEAD'];

export default async function PartnerApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
    if (!(await hasStaffRole(VIEWERS))) redirect('/admin');
    const asked = (await searchParams).status;
    const tab = asked === 'approved' || asked === 'rejected' ? asked : 'pending';
    const [list, cities] = await Promise.all([fetchPartnerApplications(tab), fetchApplyCities()]);
    return (
        <div className="mx-auto max-w-4xl space-y-6 pb-20">
            <h1 className="text-3xl font-black">Partner applications</h1>
            {list ? <PartnerApplicationsAdmin tab={tab} list={list} cities={list.cities.length ? list.cities : cities} />
                : <p className="text-muted-foreground">Partner applications could not be loaded. Please try again.</p>}
        </div>
    );
}
