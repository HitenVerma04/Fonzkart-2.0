'use client'

// How It Works, as one living 3D scene (lib/scene3d/models/journey.js): a phone rides along a belt past four stages. The
// four steps stand under their stages. On a phone or tablet each step is a card with its own 3D picture instead.
// Step 1 also shows real phones from the catalog with their top price (lib/top-phones.ts, passed in by the page).
// No cash anywhere: customers are paid online. Motion stops for people who ask for reduced motion.
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { BadgeCheck, Clock, ShieldCheck, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import Image from 'next/image'
import { JourneyScene, Piece3D, type PieceName } from '@/components/scene3d/Piece3D'
import { Tilt } from '@/components/scene3d/Tilt'
import type { TopPhone } from '@/lib/top-phones'

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

const STEPS: { art: PieceName; title: string; text: string; fact?: { icon: LucideIcon; text: string } }[] = [
    { art: 'phone', title: 'Get your price', text: "Answer a few questions about your device's condition and see your price instantly." },
    { art: 'scooter', title: 'Free pickup', text: 'A verified Fonzkart agent comes to your door at the time slot you choose.', fact: { icon: Clock, text: 'As fast as 3 hours' } },
    { art: 'inspect', title: 'Quick check', text: 'Your device is checked in front of you, against the answers you gave.', fact: { icon: ShieldCheck, text: 'Certified data wipe' } },
    { art: 'wallet', title: 'Paid online', text: 'The money is sent the moment your device is checked, before our agent leaves.', fact: { icon: Zap, text: 'UPI or bank transfer' } },
]

export default function HowItWorks({ phones = [] }: { phones?: TopPhone[] }) {
    const priced = phones.filter(p => p.price > 0)
    return (
        <MotionConfig reducedMotion="user">
            <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white py-24 dark:from-transparent dark:to-transparent">
                <div className="pointer-events-none absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" />
                <div className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-sky-400/10 blur-3xl" />
                <div className="page-x relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mx-auto mb-10 max-w-2xl text-center lg:mb-4">
                        <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-600 dark:text-emerald-400">Simple process</p>
                        <h2 className="mt-3 text-4xl font-black tracking-tight text-slate-900 dark:text-white md:text-5xl">How it works</h2>
                        <p className="mt-4 text-lg text-slate-500 dark:text-slate-400">Sell your device in four easy steps, and get paid online the moment it is checked.</p>
                    </motion.div>

                    <Tilt className="mx-auto hidden max-w-[1600px] lg:block"><JourneyScene /></Tilt>

                    <ol className="mx-auto grid max-w-[1600px] grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
                        {STEPS.map((s, i) => (
                            <Step key={s.art} n={i + 1} {...s}>
                                {i === 0 && priced.length ? <TopPrices phones={priced} /> : i === 0 ? <Fact icon={BadgeCheck} text="Price in seconds" /> : null}
                            </Step>
                        ))}
                    </ol>
                </div>
            </section>
        </MotionConfig>
    )
}

function Step({ n, art, title, text, fact, children }: { n: number; art: PieceName; title: string; text: string; fact?: { icon: LucideIcon; text: string }; children?: ReactNode }) {
    return (
        <motion.li initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45, delay: (n - 1) * 0.08 }}
            className="list-none rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.04] sm:p-6 lg:border-transparent lg:bg-transparent lg:p-2 lg:text-center lg:shadow-none lg:dark:border-transparent lg:dark:bg-transparent">
            <Tilt className="lg:hidden"><Piece3D name={art} className="-ml-2 h-28 w-28 sm:h-36 sm:w-36" /></Tilt>
            <p className="mt-1 text-[11px] font-black uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400">Step {n}</p>
            <h3 className="mt-1 text-lg font-black tracking-tight text-slate-900 dark:text-white sm:text-xl lg:text-2xl">{title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400 sm:text-sm lg:mx-auto lg:max-w-[17rem]">{text}</p>
            {fact ? <Fact {...fact} /> : null}
            {children}
        </motion.li>
    )
}

function Fact({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
    return (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
            <Icon className="h-3.5 w-3.5 shrink-0" /> {text}
        </p>
    )
}

/** Real phones from the catalog, one after another, with what Fonzkart pays at most. */
function TopPrices({ phones }: { phones: TopPhone[] }) {
    const [at, setAt] = useState(0)
    useEffect(() => {
        const t = setInterval(() => setAt(i => (i + 1) % phones.length), 3400)
        return () => clearInterval(t)
    }, [phones.length])
    const phone = phones[at % phones.length]!
    return (
        <div className="mt-3 h-[3.75rem] overflow-hidden rounded-2xl border border-slate-200 bg-white text-left dark:border-white/10 dark:bg-white/[0.05] lg:mx-auto lg:w-64">
            <AnimatePresence mode="wait" initial={false}>
                <motion.div key={phone.brandId + phone.name} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.28 }}
                    className="flex h-full items-center gap-2.5 px-2.5">
                    <PhonePicture key={phone.img} phone={phone} />
                    <span className="min-w-0 leading-tight">
                        <span className="block truncate text-[13px] font-extrabold text-slate-900 dark:text-white">{phone.name}</span>
                        <span className="mt-0.5 block truncate text-xs font-black text-emerald-700 dark:text-emerald-300">Up to {inr(phone.price)}</span>
                    </span>
                </motion.div>
            </AnimatePresence>
        </div>
    )
}

/** The phone's real product picture; Fonzkart's own drawing when there is none or it fails to load. */
function PhonePicture({ phone }: { phone: TopPhone }) {
    const [broken, setBroken] = useState(false)
    if (!phone.img || broken) return <Piece3D name="phone" still size={42} />
    return (
        <span className="relative h-11 w-9 shrink-0">
            <Image src={phone.img} alt="" fill sizes="36px" unoptimized onError={() => setBroken(true)} className="object-contain" />
        </span>
    )
}
