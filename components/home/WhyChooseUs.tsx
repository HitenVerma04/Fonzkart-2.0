'use client';

// "Why choose us" on the home page: an ink panel (as the bulk page and the India journey) with four cards in a bento
// grid, each with its own moving 3D picture. A soft green spotlight follows the pointer over each card and the picture
// leans towards it; the payment card shows payments landing.
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BadgeIndianRupee, ShieldCheck } from 'lucide-react';
import { Piece3D, type PieceName } from '@/components/scene3d/Piece3D';
import { Tilt } from '@/components/scene3d/Tilt';
import { GridGlow, SectionHeading } from '@/components/site/Premium';

const PAYMENTS = ['₹18,400 · UPI', '₹52,999 · Bank transfer', '₹9,750 · UPI', '₹71,200 · UPI'];

export function WhyChooseUs() {
    return (
        <section className="relative w-full overflow-hidden bg-[#070b14] py-24 text-white">
            <GridGlow />
            <div className="page-x relative z-10">
                <SectionHeading dark kicker="The Fonzkart advantage" title="Why choose us" />
                <div className="grid gap-4 md:grid-cols-3">
                    <Card wide art="wallet" tag="Instant payment" title="Paid online, the moment it's checked"
                        text="UPI or bank transfer, straight to your account before our agent leaves. Nothing to count, and a clear record of every payment.">
                        <PaymentsLanding />
                    </Card>
                    <Card art="scooter" tag="Instant service" title="3-hour pickup"
                        text="No waiting for days. Our field executives reach your doorstep within 3 hours of order confirmation.">
                        <div className="mt-6 flex items-end gap-2"><span className="text-6xl font-black tracking-tight text-white">3</span><span className="mb-2 text-lg font-black text-emerald-300">hours</span></div>
                    </Card>
                    <Card art="prices" tag="Premium value" title="Amazing prices"
                        text="We use real-time market indexing to give you the highest offer for your device compared to any competitor." />
                    <Card wide art="shield" tag="Data shield" title="Safety guaranteed"
                        text="Your privacy is our mission. We perform a certified 100% data wipe for every device we purchase. Safe and secure.">
                        <div className="mt-6 flex flex-wrap gap-2">
                            {['Data wiped', 'Verified agents', 'Secure payments'].map(t => (
                                <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-200">
                                    <ShieldCheck className="h-3.5 w-3.5" /> {t}
                                </span>
                            ))}
                        </div>
                    </Card>
                </div>
            </div>
        </section>
    );
}

/** `wide` takes two columns and stands its picture beside the text. */
function Card({ art, tag, title, text, wide = false, children }: {
    art: PieceName; tag: string; title: string; text: string; wide?: boolean; children?: ReactNode;
}) {
    const [spot, setSpot] = useState({ x: -400, y: -400 });
    const move = (e: MouseEvent<HTMLDivElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        setSpot({ x: e.clientX - r.left, y: e.clientY - r.top });
    };
    return (
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45 }}
            onMouseMove={move} onMouseLeave={() => setSpot({ x: -400, y: -400 })}
            className={`group relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.03] p-7 transition-colors hover:border-emerald-400/30 ${wide ? 'md:col-span-2' : ''}`}>
            <div className="pointer-events-none absolute inset-0 transition-opacity"
                style={{ background: `radial-gradient(360px circle at ${spot.x}px ${spot.y}px, rgba(16,185,129,0.16), transparent 45%)` }} />
            <Tilt className={`relative ${wide ? 'md:flex md:h-full md:flex-row-reverse md:items-center md:justify-between md:gap-6' : ''}`}>
                <Piece3D name={art} className={wide ? '-ml-3 h-36 w-36 shrink-0 md:ml-0 md:h-56 md:w-56' : '-ml-3 h-36 w-36'} />
                <div>
                    <span className="mt-3 inline-block rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300">{tag}</span>
                    <h3 className="mt-4 text-2xl font-black tracking-tight md:text-3xl">{title}</h3>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400 md:text-base">{text}</p>
                    {children}
                </div>
            </Tilt>
        </motion.div>
    );
}

/** Payment notifications sliding in, one after another. */
function PaymentsLanding() {
    const [n, setN] = useState(0);
    useEffect(() => {
        const t = setInterval(() => setN(x => x + 1), 2400);
        return () => clearInterval(t);
    }, []);
    return (
        <div className="mt-6 h-[4.5rem] max-w-sm overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={n} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }} transition={{ duration: 0.45 }}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 backdrop-blur">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-slate-950"><BadgeIndianRupee className="h-5 w-5" /></span>
                    <span className="min-w-0">
                        <span className="block text-sm font-black">Payment received</span>
                        <span className="block text-xs text-slate-400 tabular-nums">{PAYMENTS[n % PAYMENTS.length]}</span>
                    </span>
                    <span className="ml-auto text-[10px] font-black uppercase tracking-[0.15em] text-emerald-300">Just now</span>
                </motion.div>
            </AnimatePresence>
        </div>
    );
}

export default WhyChooseUs;
