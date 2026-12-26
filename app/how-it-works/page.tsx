import HowItWorks from '@/components/HowItWorks';
import { Glow, PageHero } from '@/components/site/Premium';
import { topPhones } from '@/lib/top-phones';

// Asked on each visit (topPhones keeps the answer for an hour), so the phones shown follow the catalog.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'How It Works - Fonzkart' };

export default async function HowItWorksPage() {
    const phones = await topPhones();
    return (
        <div className="overflow-x-clip">
            <PageHero art="phone" kicker="How it works" title={<>Sell your gadget in <Glow>four easy steps</Glow></>}
                note="Get your price, pick a pickup slot, and get paid online the moment your device is checked." />
            <HowItWorks phones={phones} />
        </div>
    );
}
