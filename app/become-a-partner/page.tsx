import { BadgeCheck, FileText, MapPin, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Glow, PageHero } from '@/components/site/Premium';
import PartnerApplyForm from '@/components/partner/PartnerApplyForm';
import { fetchApplyCities } from '@/actions/partner-applications';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Become a Fonzkart partner',
    description: 'Buy used phones, tablets and laptops in your area with Fonzkart. Apply with your business documents.',
};

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: FileText, title: 'Apply', text: 'Your details and your certificate of incorporation (and GST certificate if you have GST).' },
    { icon: BadgeCheck, title: 'Get approved', text: 'Our team checks your documents and emails you, usually within two working days.' },
    { icon: MapPin, title: 'Choose your areas', text: 'Pick the pincodes you serve and add your field executives in the Partner app.' },
    { icon: Wallet, title: 'Start buying', text: 'Accept pickups near you; customers are paid online at the door from your wallet.' },
];

export default async function BecomeAPartnerPage() {
    const cities = await fetchApplyCities();
    return (
        <div className="overflow-x-clip">
            <PageHero kicker="Partners" title={<>Become a <Glow>Fonzkart partner</Glow></>}
                note="Buy used phones, tablets and laptops from customers in your area, with Fonzkart's prices, pickups and payments." />
            <div className="mx-auto max-w-5xl px-4 py-12 grid gap-10 lg:grid-cols-[1fr_1.6fr]">
                <aside className="space-y-5">
                    {STEPS.map(({ icon: Icon, title, text }, i) => (
                        <div key={title} className="flex gap-4">
                            <div className="h-11 w-11 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                                <Icon className="h-5 w-5" />
                            </div>
                            <div>
                                <p className="font-bold">{i + 1}. {title}</p>
                                <p className="text-sm text-muted-foreground">{text}</p>
                            </div>
                        </div>
                    ))}
                    <p className="text-sm text-muted-foreground">Already a partner? Sign in to the Fonzkart Partner app with your email and password.</p>
                </aside>
                <div className="rounded-2xl border bg-card p-6 sm:p-8 shadow-sm">
                    {cities.length ? <PartnerApplyForm mode="apply" cities={cities} />
                        : <p className="text-muted-foreground">Partner sign-up is not available right now. Please try again later.</p>}
                </div>
            </div>
        </div>
    );
}
