import { fetchRepairPrices } from '@/actions/buyRepair';
import { RepairBooker } from '@/components/repair/RepairBooker';
import { getSession } from '@/lib/session';
import { ComingSoonPage } from '@/components/ComingSoonPage';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Doorstep Phone Repair - Fonzkart',
    description: 'Phone repairs at your home or office, priced before you book: screen, battery, charging port and more. Pay after the repair.',
};

export default async function RepairPage() {
    const [list, session] = await Promise.all([fetchRepairPrices(), getSession()]);
    const items = (list?.items ?? []).filter(i => i.isActive);
    if (!list?.enabled || !items.length) {
        // Not taking bookings yet (the admin's "Show Repair to customers" switch is off): RepairBooker comes back when it is on.
        return (
            <ComingSoonPage service="repair" title="Doorstep repairs are coming soon"
                message="Phone repairs at your home or office, with the price shown before you book."
                points={['Price before you book', 'Repaired at your doorstep', 'Pay after the repair']} />
        );
    }
    return <RepairBooker items={items} signedIn={!!session} defaultName={session?.user?.name ?? ''} />;
}
