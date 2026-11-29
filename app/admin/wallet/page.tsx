import { redirect } from 'next/navigation';
import { fetchMyWallet, fetchPartnerWallet, fetchWalletPayouts, fetchWalletsOverview } from '@/actions/wallet';
import { AdminPartnerWallet, PartnerWalletPanel, WalletsAdmin } from '@/components/admin/WalletAdmin';
import { getCurrentStaff, isAdminRole } from '@/lib/staff-access';

export const dynamic = 'force-dynamic';

// Partners: their own wallet. Admins: every partner's wallet (?partner=<id> for one) and the customer payouts
// (?tab=open|paid). The backend checks the role of every call.
export default async function WalletPage({ searchParams }: { searchParams: Promise<{ partner?: string; tab?: string }> }) {
    const staff = await getCurrentStaff();
    if (!staff) redirect('/');
    const unavailable = <p className="text-muted-foreground">The wallet could not be loaded. Please try again in a minute.</p>;

    if (staff.role === 'PARTNER') {
        const wallet = await fetchMyWallet();
        return (
            <div className="mx-auto max-w-3xl space-y-6 pb-20">
                <h1 className="text-3xl font-black">Wallet</h1>
                {wallet ? <PartnerWalletPanel wallet={wallet} /> : unavailable}
            </div>
        );
    }
    if (!isAdminRole(staff.role)) redirect('/admin');

    const { partner, tab } = await searchParams;
    if (partner) {
        const wallet = await fetchPartnerWallet(partner);
        return (
            <div className="mx-auto max-w-3xl space-y-6 pb-20">
                <h1 className="text-3xl font-black">Partner wallet</h1>
                {wallet ? <AdminPartnerWallet wallet={wallet} /> : unavailable}
            </div>
        );
    }
    const view = tab === 'open' || tab === 'paid' ? tab : 'partners';
    const [overview, payouts] = await Promise.all([
        fetchWalletsOverview(),
        view === 'partners' ? Promise.resolve(null) : fetchWalletPayouts(view),
    ]);
    return (
        <div className="mx-auto max-w-5xl space-y-6 pb-20">
            <h1 className="text-3xl font-black">Partner wallets</h1>
            {overview ? <WalletsAdmin overview={overview} payouts={payouts} tab={view} /> : unavailable}
        </div>
    );
}
