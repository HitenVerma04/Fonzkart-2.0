'use client';

// "We accept all major brands" on the home page: an ink panel (as the India journey and the bulk page) with the
// catalog's brand logos sliding by in two rows (each opens that brand's models), and the headline numbers.
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import type { Brand } from '@/lib/store';
import { GridGlow, SectionHeading } from '@/components/site/Premium';

export function BrandWall({ brands, citiesSoon }: { brands: Brand[]; citiesSoon: number }) {
    const withLogos = brands.filter(b => b.logo);
    const half = Math.ceil(withLogos.length / 2);
    const rows = withLogos.length >= 8 ? [withLogos.slice(0, half), withLogos.slice(half)] : [withLogos];
    const stats = [
        { value: '5K+', label: 'Devices bought' },
        { value: '₹10L+', label: 'Paid to sellers, online' },
        { value: `${citiesSoon}+`, label: 'Cities coming soon' },
        { value: '4.8★', label: 'User rating' },
    ];
    return (
        <section className="relative w-full overflow-hidden bg-[#070b14] pb-16 pt-20 text-white">
            <GridGlow />
            <div className="container relative mx-auto max-w-6xl px-4">
                <SectionHeading dark kicker="Any brand, any condition" title="We accept all major brands"
                    note="Phones, laptops, tablets and more from every big name. Tap a brand to see its models." />
            </div>

            <div className="relative space-y-4">
                {rows.map((row, r) => (
                    <div key={r} className="fz-marquee-wrap relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
                        <div className={`fz-marquee flex w-max gap-4 ${r % 2 ? 'fz-marquee-reverse' : ''}`} style={{ ['--fz-marquee-time' as string]: `${Math.max(row.length * 4, 28)}s` }}>
                            {[...row, ...row].map((b, i) => (
                                <Link key={`${b.id}-${i}`} href={`/sell?category=smartphone&brandId=${encodeURIComponent(b.id)}`} aria-hidden={i >= row.length} tabIndex={i >= row.length ? -1 : 0}
                                    className="group flex h-20 w-48 shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 backdrop-blur transition hover:-translate-y-1 hover:border-emerald-400/40 hover:bg-white/[0.08]">
                                    <BrandLogo src={b.logo!} name={b.name} />
                                    <span className="min-w-0 truncate text-sm font-black text-slate-200 group-hover:text-white">{b.name}</span>
                                </Link>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            <div className="container relative mx-auto mt-12 max-w-6xl px-4">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {stats.map((s, i) => (
                        <motion.div key={s.label} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.07 }}
                            className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-center backdrop-blur">
                            <p className="bg-gradient-to-r from-emerald-300 to-lime-200 bg-clip-text text-3xl font-black text-transparent md:text-4xl">{s.value}</p>
                            <p className="mt-1 text-sm font-semibold text-slate-400">{s.label}</p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}

/** The brand's logo on a white tile; its first letter when the picture is missing or does not load. */
function BrandLogo({ src, name }: { src: string; name: string }) {
    const [broken, setBroken] = useState(false);
    return (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-lg">
            {broken ? (
                <span className="text-lg font-black text-slate-900">{name.charAt(0).toUpperCase()}</span>
            ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt="" className="h-full w-full object-contain" loading="lazy" onError={() => setBroken(true)} />
            )}
        </span>
    );
}

export default BrandWall;
