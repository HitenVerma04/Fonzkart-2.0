// The page a service shows while it is not taking orders yet (/buy, /repair while their admin switch is off): a clear
// "Coming soon" badge, what the service will be, and a way to sell a device meanwhile. The service's own ordering
// screens stay in the code; they come back by themselves when the admin switches the service on.
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ServiceGlyph, type ServiceGlyphName } from '@/components/ui/ServiceGlyph';

export function ComingSoonPage({ service, title, message, points }: {
    service: ServiceGlyphName;
    title: string;
    message: string;
    points: string[];
}) {
    return (
        <div className="relative overflow-hidden">
            <div className="pointer-events-none absolute left-1/2 top-10 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-400/15 blur-3xl" />
            <div className="relative mx-auto max-w-xl px-4 py-20 text-center">
                <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-slate-900 text-white shadow-2xl dark:bg-white dark:text-slate-900">
                    <ServiceGlyph name={service} color="currentColor" size={44} />
                </span>
                <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-black tracking-[0.2em] text-white shadow-lg shadow-emerald-600/30">
                    <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/80" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                    </span>
                    COMING SOON
                </span>
                <h1 className="mt-5 text-3xl font-black tracking-tight md:text-4xl">{title}</h1>
                <p className="mt-3 text-muted-foreground">{message}</p>
                <ul className="mx-auto mt-6 flex max-w-md flex-wrap justify-center gap-2">
                    {points.map(p => (
                        <li key={p} className="rounded-full border bg-card px-3.5 py-1.5 text-sm font-semibold">{p}</li>
                    ))}
                </ul>
                <Link href="/sell" className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-bold text-primary-foreground transition hover:-translate-y-0.5">
                    Sell a device meanwhile <ArrowRight className="h-4 w-4" />
                </Link>
            </div>
        </div>
    );
}

export default ComingSoonPage;
