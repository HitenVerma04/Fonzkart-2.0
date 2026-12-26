// The page a service shows while it is not taking orders yet (/buy, /repair while their admin switch is off): a clear
// "Coming soon" badge, what the service will be, and a way to sell a device meanwhile. The service's own ordering
// screens stay in the code; they come back by themselves when the admin switches the service on.
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Piece3D, type PieceName } from '@/components/scene3d/Piece3D';
import { Tilt } from '@/components/scene3d/Tilt';
import type { ServiceGlyphName } from '@/components/ui/ServiceGlyph';

const ART: Partial<Record<ServiceGlyphName, PieceName>> = { repair: 'repair', buy: 'shop' };

export function ComingSoonPage({ service, title, message, points }: {
    service: ServiceGlyphName;
    title: string;
    message: string;
    points: string[];
}) {
    return (
        <div className="relative overflow-hidden">
            <div className="pointer-events-none absolute left-1/2 top-10 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-400/15 blur-3xl" />
            <Tilt className="relative mx-auto max-w-xl px-4 pb-20 pt-10 text-center">
                <Piece3D name={ART[service] ?? 'parcel'} eager className="mx-auto h-56 w-56" />
                <span className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-black tracking-[0.2em] text-white shadow-lg shadow-emerald-600/30">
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
            </Tilt>
        </div>
    );
}

export default ComingSoonPage;
