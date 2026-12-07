import Link from 'next/link';
import { redirect } from 'next/navigation';
import { fetchInvoiceIssuer, fetchPartnerBusiness } from '@/actions/invoice';
import { fetchWalletsOverview } from '@/actions/wallet';
import { IssuerForm, PartnerBusinessForm } from '@/components/admin/InvoiceSettings';
import { getCurrentStaff, isAdminRole } from '@/lib/staff-access';

export const dynamic = 'force-dynamic';

// Pickup invoices. Partners: their business details (the buyer's side of their purchase invoices). Admins: the
// company details printed on every invoice, and any partner's business details (?partner=<id>). The backend checks
// the role of every call.
export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ partner?: string }> }) {
    const staff = await getCurrentStaff();
    if (!staff) redirect('/');
    const unavailable = <p className="text-muted-foreground">The invoice settings could not be loaded. Please try again in a minute.</p>;
    const intro = (
        <p className="text-muted-foreground">
            Every pickup gets an invoice: the customer&apos;s copy is their sale invoice, the partner&apos;s copy their purchase
            invoice, with the same number. They are emailed at pickup and open from the order in the apps and here.
        </p>
    );

    if (staff.role === 'PARTNER') {
        const business = await fetchPartnerBusiness();
        return (
            <div className="mx-auto max-w-3xl space-y-6 pb-20">
                <h1 className="text-3xl font-black">Invoices</h1>
                {intro}
                {business ? <PartnerBusinessForm business={business} forAdmin={false} /> : unavailable}
            </div>
        );
    }
    if (!isAdminRole(staff.role)) redirect('/admin');

    const { partner } = await searchParams;
    if (partner) {
        const business = await fetchPartnerBusiness(partner);
        return (
            <div className="mx-auto max-w-3xl space-y-6 pb-20">
                <Link href="/admin/invoices" className="text-sm font-bold text-primary underline">← Invoice settings</Link>
                {business ? <PartnerBusinessForm business={business} forAdmin /> : unavailable}
            </div>
        );
    }

    const [issuer, overview] = await Promise.all([fetchInvoiceIssuer(), fetchWalletsOverview()]);
    return (
        <div className="mx-auto max-w-3xl space-y-6 pb-20">
            <h1 className="text-3xl font-black">Invoices</h1>
            {intro}
            {issuer ? <IssuerForm issuer={issuer} /> : unavailable}
            <section className="space-y-3 rounded-3xl border bg-card p-6 shadow-sm">
                <div>
                    <h2 className="text-lg font-bold">Partners&apos; business details</h2>
                    <p className="text-sm text-muted-foreground">Business name, GSTIN and address on the buyer&apos;s side. Partners can fill these in themselves under Invoices.</p>
                </div>
                {overview?.partners.length ? (
                    <ul className="divide-y rounded-2xl border">
                        {overview.partners.map(p => (
                            <li key={p.id}>
                                <Link href={`/admin/invoices?partner=${encodeURIComponent(p.id)}`}
                                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/50">
                                    <span className="font-semibold">{p.name || p.email}</span>
                                    <span className="text-muted-foreground">Edit →</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-muted-foreground">No partners yet.</p>
                )}
            </section>
        </div>
    );
}
