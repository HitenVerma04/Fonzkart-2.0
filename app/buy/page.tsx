import { fetchBuyStore } from '@/actions/buyRepair';
import { BuyStore } from '@/components/buy/BuyStore';
import { getSession } from '@/lib/session';
import { ComingSoonPage } from '@/components/ComingSoonPage';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Buy Refurbished Phones - Fonzkart',
    description: 'Checked refurbished phones with a warranty, delivered to your door. Cash on delivery.',
};

export default async function BuyPage() {
    const [store, session] = await Promise.all([fetchBuyStore(), getSession()]);
    const items = (store?.items ?? []).filter(i => i.isActive && i.stock > 0);
    if (!store?.enabled || !items.length) {
        // Not selling yet (the admin's Buy switch is off, or nothing in stock): BuyStore comes back when it is on.
        return (
            <ComingSoonPage service="buy" title="Buying is coming soon"
                message="Checked refurbished phones with a warranty, delivered to your door."
                points={['Checked and graded', 'With a warranty', 'Delivered to your door']} />
        );
    }
    return <BuyStore items={items} signedIn={!!session} defaultName={session?.user?.name ?? ''} />;
}
