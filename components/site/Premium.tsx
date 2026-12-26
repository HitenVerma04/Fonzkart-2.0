// The site's premium look, shared by the home sections, the bulk page and the info pages (about, contact, policies):
// the dark "ink" panel with a faint grid and green glows, the kicker + headline section titles, and a page hero.
import type { ReactNode } from 'react';
import { Piece3D, type PieceName } from '@/components/scene3d/Piece3D';
import { Tilt } from '@/components/scene3d/Tilt';

/** The faint grid and soft glows behind a dark ink panel. Put it first inside a `relative overflow-hidden` box. */
export function GridGlow({ tone = 'emerald' }: { tone?: 'emerald' | 'sky' }) {
    return (
        <>
            <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,0.9)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
            <div className={`pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full blur-3xl ${tone === 'sky' ? 'bg-sky-500/20' : 'bg-emerald-500/25'}`} />
            <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl" />
        </>
    );
}

/** A section's small uppercase kicker, headline and optional line under it. `dark` for use on an ink panel. */
export function SectionHeading({ kicker, title, note, dark = false, align = 'center' }: {
    kicker: string; title: ReactNode; note?: ReactNode; dark?: boolean; align?: 'center' | 'left';
}) {
    return (
        <div className={`${align === 'center' ? 'mx-auto text-center' : ''} mb-10 max-w-2xl`}>
            <p className={`text-xs font-black uppercase tracking-[0.25em] ${dark ? 'text-emerald-300' : 'text-emerald-600 dark:text-emerald-400'}`}>{kicker}</p>
            <h2 className={`mt-3 text-3xl font-black tracking-tight md:text-5xl ${dark ? 'text-white' : 'text-slate-900 dark:text-white'}`}>{title}</h2>
            {note && <p className={`mt-4 text-lg ${dark ? 'text-slate-300' : 'text-muted-foreground'}`}>{note}</p>}
        </div>
    );
}

/**
 * The top of an info page: an ink band with the kicker, the title, a line and optional actions or facts under it.
 * `art` is a moving 3D picture on the right (not on phones, where the text needs the room).
 */
export function PageHero({ kicker, title, note, art, children }: { kicker: string; title: ReactNode; note?: ReactNode; art?: PieceName; children?: ReactNode }) {
    return (
        <section className="relative overflow-hidden bg-[#070b14] text-white">
            <GridGlow />
            <Tilt className="page-x relative flex items-center justify-between gap-10 py-16 md:py-24">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-black uppercase tracking-[0.2em] text-emerald-200">{kicker}</span>
                <h1 className="mt-6 max-w-3xl text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">{title}</h1>
                {note && <p className="mt-5 max-w-2xl text-lg text-slate-300">{note}</p>}
                {children && <div className="mt-8">{children}</div>}
              </div>
              {art && <Piece3D name={art} eager className="absolute right-1 top-0 h-32 w-32 md:static md:h-60 md:w-60 md:shrink-0 lg:-my-8 lg:h-80 lg:w-80 xl:mr-[4%] xl:h-96 xl:w-96" />}
            </Tilt>
        </section>
    );
}

/** A green-gradient word inside a dark headline. */
export function Glow({ children }: { children: ReactNode }) {
    return <span className="bg-gradient-to-r from-emerald-300 via-lime-200 to-emerald-400 bg-clip-text text-transparent">{children}</span>;
}
