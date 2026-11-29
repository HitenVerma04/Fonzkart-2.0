'use client'

// How It Works, three steps, each with its own living scene (in the style of the bulk page and the India journey):
//   1. Get Device Valuation: each brand's dearest phone in the catalog (lib/top-phones.ts, passed in by the page) as
//      its real product picture, scanned, with its top price. A phone without a picture is drawn in its brand's look.
//   2. Schedule Pickup: the Fonzkart rider riding a moving road towards the pickup pin, wheels spinning.
//   3. Get Paid Instantly: an online payment (UPI / bank transfer) landing on the customer's phone. No cash.
// Motion stops for people who ask for reduced motion (MotionConfig + motion-reduce classes).
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { BadgeCheck, Building2, CalendarCheck, MapPin, ShieldCheck, Zap } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import Image from 'next/image'
import type { TopPhone } from '@/lib/top-phones'

// Each brand's look: the glow behind its phone, and how a phone without a picture is drawn.
type Look = { glow: string; body: string; cameraType: 'apple' | 'samsung' | 'google' }
const LOOKS: Record<string, Look> = {
    apple: { glow: 'from-slate-300/70 via-slate-200/30', body: '#4a4a4b', cameraType: 'apple' },
    samsung: { glow: 'from-indigo-300/70 via-sky-200/30', body: '#1f2433', cameraType: 'samsung' },
    google: { glow: 'from-teal-300/70 via-amber-200/30', body: '#2f3436', cameraType: 'google' },
}
const FALLBACK: TopPhone[] = [
    { brandId: 'apple', brand: 'Apple', name: 'iPhone 17', price: 0 },
    { brandId: 'samsung', brand: 'Samsung', name: 'Galaxy S25 Ultra', price: 0 },
    { brandId: 'google', brand: 'Google', name: 'Pixel 9', price: 0 },
]
const PAYOUTS = [45000, 85000, 115000, 100000]
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

export default function HowItWorks({ phones = [] }: { phones?: TopPhone[] }) {
    return (
        <MotionConfig reducedMotion="user">
            <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white py-24 dark:from-transparent dark:to-transparent">
                <div className="pointer-events-none absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" />
                <div className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-sky-400/10 blur-3xl" />
                <div className="container relative z-10 mx-auto max-w-6xl px-4">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mx-auto mb-14 max-w-2xl text-center">
                        <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-600 dark:text-emerald-400">Simple process</p>
                        <h2 className="mt-3 text-4xl font-black tracking-tight text-slate-900 dark:text-white md:text-5xl">How it works</h2>
                        <p className="mt-4 text-lg text-slate-500 dark:text-slate-400">Sell your device in three steps, and get paid online the moment it is checked.</p>
                    </motion.div>

                    <div className="relative grid gap-6 md:grid-cols-3">
                        <Step n={1} title="Get Device Valuation" text="Answer a few questions about your device's condition and see your price instantly.">
                            <ValuationScene phones={phones.length ? phones : FALLBACK} />
                        </Step>
                        <Step n={2} title="Schedule Pickup" text="A verified Fonzkart agent comes to your door at the time slot you choose." delay={0.12}>
                            <PickupScene />
                        </Step>
                        <Step n={3} title="Get Paid Instantly" text="Paid online the moment your device is checked, by UPI or bank transfer, before our agent leaves." delay={0.24}>
                            <PaymentScene />
                        </Step>
                    </div>
                </div>
            </section>
        </MotionConfig>
    )
}

function Step({ n, title, text, delay = 0, children }: { n: number; title: string; text: string; delay?: number; children: ReactNode }) {
    return (
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay }}
            className="group relative overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-2xl dark:border-white/10 dark:bg-white/[0.03]">
            <div className="relative h-72 overflow-hidden">{children}</div>
            <div className="relative border-t border-slate-100 p-6 pt-7 dark:border-white/10">
                <span className="absolute -top-5 left-6 flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-base font-black text-white shadow-lg ring-4 ring-white dark:bg-white dark:text-slate-900 dark:ring-slate-950">{n}</span>
                <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{text}</p>
            </div>
        </motion.div>
    )
}

// ------------------------------------------------------------------------------------------- 1 · valuation

function ValuationScene({ phones }: { phones: TopPhone[] }) {
    const [at, setAt] = useState(0)
    useEffect(() => {
        const t = setInterval(() => setAt(i => (i + 1) % phones.length), 3400)
        return () => clearInterval(t)
    }, [phones.length])
    const phone = phones[at % phones.length]!
    const look = LOOKS[phone.brandId] ?? LOOKS.apple!
    return (
        <div className="absolute inset-0 bg-gradient-to-b from-slate-50 to-white dark:from-white/[0.02] dark:to-transparent">
            <AnimatePresence mode="wait">
                <motion.div key={phone.brandId + phone.name} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
                    <div className={`absolute left-1/2 top-[38%] h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br ${look.glow} to-transparent blur-2xl`} />
                    <motion.div className="absolute left-1/2 top-[38%] h-40 w-36 -translate-x-1/2 -translate-y-1/2"
                        initial={{ y: 16, rotate: -4, scale: 0.92 }} animate={{ y: [0, -6, 0], rotate: 0, scale: 1 }}
                        transition={{ y: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }, default: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } }}>
                        <PhonePicture phone={phone} look={look} />
                        {/* The valuation scan */}
                        <motion.div className="pointer-events-none absolute inset-x-3 h-8 rounded-full bg-gradient-to-b from-transparent via-emerald-400/40 to-transparent"
                            initial={{ top: '0%' }} animate={{ top: ['0%', '82%', '0%'] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} />
                    </motion.div>
                    {/* The label: brand, name, then the price under them, so it stays inside the card at any width (inset-x
                        keeps it in; a long name wraps instead of running off the edges). */}
                    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
                        className="absolute inset-x-3 bottom-3 mx-auto flex w-fit items-center gap-2.5 rounded-2xl border border-slate-100 bg-white/95 px-3 py-2 shadow-xl backdrop-blur dark:border-white/10 dark:bg-slate-900/95"
                        aria-label={phone.price ? `${phone.brand} ${phone.name}: up to ${inr(phone.price)}` : `${phone.brand} ${phone.name}`}>
                        <BadgeCheck className="h-5 w-5 shrink-0 text-emerald-600" />
                        <span className="flex min-w-0 flex-col items-start leading-tight">
                            <span className="text-[10px] font-black uppercase tracking-[0.15em] text-slate-400">{phone.brand}</span>
                            <span className="line-clamp-2 break-words text-[13px] font-extrabold text-slate-900 dark:text-white sm:text-sm">{phone.name}</span>
                            {phone.price > 0 && (
                                <span className="mt-1 whitespace-nowrap rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-black text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                    Up to {inr(phone.price)}
                                </span>
                            )}
                        </span>
                    </motion.div>
                </motion.div>
            </AnimatePresence>
            <div className="absolute right-4 top-4 flex gap-1.5">
                {phones.map((p, i) => (
                    <button key={p.brandId} type="button" onClick={() => setAt(i)} aria-label={`Show ${p.brand}`}
                        className={`h-1.5 rounded-full transition-all ${i === at % phones.length ? 'w-5 bg-emerald-500' : 'w-1.5 bg-slate-300 dark:bg-white/20'}`} />
                ))}
            </div>
        </div>
    )
}

/** The phone's real product picture; drawn in its brand's look when there is none or it fails to load. */
function PhonePicture({ phone, look }: { phone: TopPhone; look: Look }) {
    const [broken, setBroken] = useState(false)
    if (phone.img && !broken) {
        return (
            <Image src={phone.img} alt={`${phone.brand} ${phone.name}`} fill sizes="160px" unoptimized onError={() => setBroken(true)}
                className="object-contain drop-shadow-[0_18px_24px_rgba(15,23,42,0.28)]" />
        )
    }
    return <DrawnPhone look={look} />
}

function DrawnPhone({ look }: { look: Look }) {
    const lens = 'rounded-full bg-black ring-2 ring-slate-600/70 shadow-inner'
    return (
        <div className="relative mx-auto h-full w-24 overflow-hidden rounded-[1.5rem] border-[3px] border-slate-700/60 shadow-2xl" style={{ background: look.body }}>
            <div className="absolute inset-0 bg-gradient-to-tr from-white/5 via-transparent to-white/15" />
            {look.cameraType === 'apple' && (
                <div className="absolute left-2 top-2 grid h-12 w-12 grid-cols-2 place-items-center gap-0.5 rounded-2xl bg-white/10 p-1 ring-1 ring-white/10">
                    <span className={`${lens} h-4 w-4`} /><span className="h-1.5 w-1.5 rounded-full bg-amber-100/70" />
                    <span className={`${lens} h-4 w-4`} /><span className={`${lens} h-4 w-4`} />
                </div>
            )}
            {look.cameraType === 'samsung' && (
                <div className="absolute left-3 top-3 flex flex-col gap-1.5">
                    <span className={`${lens} h-4 w-4`} /><span className={`${lens} h-4 w-4`} /><span className={`${lens} h-4 w-4`} />
                </div>
            )}
            {look.cameraType === 'google' && (
                <div className="absolute inset-x-0 top-6 flex h-7 items-center gap-2 bg-black/80 px-3 ring-1 ring-white/10">
                    <span className={`${lens} h-3.5 w-3.5`} /><span className={`${lens} h-3.5 w-3.5`} />
                </div>
            )}
        </div>
    )
}

// ------------------------------------------------------------------------------------------- 2 · pickup

// Where the scooter's wheels sit in /rider.svg (fractions of its square), for the spinning overlays.
const WHEELS = [{ x: 0.296, y: 0.809 }, { x: 0.773, y: 0.797 }]
const RIM = 0.06
const SPOKES = 'conic-gradient(from 0deg, rgba(255,255,255,0.7) 0 7%, transparent 7% 25%, rgba(255,255,255,0.7) 25% 32%, transparent 32% 50%, rgba(255,255,255,0.7) 50% 57%, transparent 57% 75%, rgba(255,255,255,0.7) 75% 82%, transparent 82% 100%)'

function PickupScene() {
    return (
        <div className="absolute inset-0 overflow-hidden bg-gradient-to-b from-emerald-50 via-white to-white dark:from-emerald-500/[0.06] dark:via-transparent dark:to-transparent">
            {/* A distant skyline drifting by */}
            <motion.div className="absolute bottom-[3.5rem] left-0 flex w-[200%] items-end gap-3 opacity-[0.1] dark:opacity-[0.18]"
                animate={{ x: ['0%', '-50%'] }} transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}>
                {Array.from({ length: 24 }).map((_, i) => (
                    <span key={i} className="block w-8 shrink-0 rounded-t-md bg-slate-900 dark:bg-white" style={{ height: 24 + ((i * 37) % 46) }} />
                ))}
            </motion.div>
            {/* The road and its moving dashes */}
            <div className="absolute inset-x-0 bottom-0 h-14 bg-slate-800 dark:bg-slate-900">
                <div className="fz-road absolute inset-x-0 top-1/2 h-1 -translate-y-1/2" />
            </div>
            {/* The pickup pin ahead */}
            <div className="absolute bottom-[3.9rem] right-4 flex flex-col items-center">
                <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/40">
                    <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/40 motion-reduce:animate-none" />
                    <MapPin className="relative h-5 w-5" />
                </span>
                <span className="mt-1 h-1.5 w-6 rounded-full bg-slate-900/15 blur-[1px]" />
            </div>
            {/* Speed lines behind the rider */}
            {[0, 1, 2].map(i => (
                <motion.span key={i} className="absolute left-3 h-[3px] rounded-full bg-emerald-500/50"
                    style={{ bottom: `${5.4 + i * 1.5}rem`, width: 26 + i * 10 }}
                    animate={{ x: [24, -30], opacity: [0, 1, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.25, ease: 'easeOut' }} />
            ))}
            {/* The rider: rides in place, bobbing on the road, wheels spinning */}
            <motion.div className="absolute bottom-[0.9rem] left-[9%] aspect-square w-[62%]"
                animate={{ y: [0, -3, 0, -2, 0], rotate: [0, -0.8, 0, 0.6, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}>
                <Image src="/rider.svg" alt="Fonzkart pickup agent on a scooter" fill sizes="240px" className="object-contain drop-shadow-xl" />
                {WHEELS.map((w, i) => (
                    <span key={i} aria-hidden className="absolute animate-spin rounded-full opacity-70 [animation-duration:0.45s] motion-reduce:animate-none"
                        style={{
                            left: `${(w.x - RIM) * 100}%`, top: `${(w.y - RIM) * 100}%`, width: `${RIM * 200}%`, height: `${RIM * 200}%`,
                            background: SPOKES, mixBlendMode: 'overlay',
                        }} />
                ))}
                {/* Exhaust puffs */}
                {[0, 1].map(i => (
                    <motion.span key={i} aria-hidden className="absolute h-3 w-3 rounded-full bg-slate-400/40"
                        style={{ left: '10%', top: '76%' }}
                        animate={{ x: [0, -26], y: [0, -6], scale: [0.6, 1.6], opacity: [0.7, 0] }}
                        transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.55, ease: 'easeOut' }} />
                ))}
            </motion.div>
            {/* "Pickup scheduled" pops up now and then */}
            <motion.div className="absolute left-4 top-4 flex items-center gap-2 rounded-2xl border border-slate-100 bg-white/95 px-3 py-2 text-xs font-bold text-slate-800 shadow-lg dark:border-white/10 dark:bg-slate-900/95 dark:text-white"
                animate={{ opacity: [0, 1, 1, 0], y: [8, 0, 0, -4] }} transition={{ duration: 4, repeat: Infinity, times: [0, 0.12, 0.8, 1] }}>
                <CalendarCheck className="h-4 w-4 text-emerald-600" /> Pickup scheduled
            </motion.div>
        </div>
    )
}

// ------------------------------------------------------------------------------------------- 3 · payment

function PaymentScene() {
    const [i, setI] = useState(0)
    const [paid, setPaid] = useState(false)
    useEffect(() => {
        let n = 0
        // Each round: transferring, then paid; then the next amount.
        const t = setInterval(() => {
            n += 1
            if (n % 2 === 1) setPaid(true)
            else {
                setPaid(false)
                setI(x => (x + 1) % PAYOUTS.length)
            }
        }, 1800)
        return () => clearInterval(t)
    }, [])
    const amount = PAYOUTS[i]!
    return (
        <div className="absolute inset-0 overflow-hidden bg-gradient-to-b from-lime-50 via-white to-white dark:from-lime-400/[0.05] dark:via-transparent dark:to-transparent">
            {/* From Fonzkart's account to the phone */}
            <div className="absolute left-5 top-[44%] flex -translate-y-1/2 flex-col items-center gap-1.5">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xl dark:bg-white dark:text-slate-900"><Building2 className="h-6 w-6" /></span>
                <span className="text-[10px] font-black uppercase tracking-[0.15em] text-slate-400">Fonzkart</span>
            </div>
            <div className="absolute left-[4.75rem] right-[9rem] top-[40%] border-t-2 border-dashed border-emerald-300/70" />
            {!paid && (
                <motion.span key={`coin-${i}`} className="absolute left-[4.5rem] top-[calc(40%-14px)] flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-xs font-black text-white shadow-lg shadow-emerald-500/40"
                    initial={{ x: 0, opacity: 0, scale: 0.6 }} animate={{ x: [0, 40, 80], opacity: [0, 1, 0], scale: [0.6, 1, 0.7] }} transition={{ duration: 1.3, ease: 'easeInOut' }}>
                    ₹
                </motion.span>
            )}

            {/* The customer's phone */}
            <div className="absolute right-6 top-[44%] h-52 w-[7.5rem] -translate-y-1/2 rounded-[1.6rem] bg-slate-900 p-1.5 shadow-2xl ring-1 ring-black/10">
                <div className="relative flex h-full flex-col items-center overflow-hidden rounded-[1.25rem] bg-white px-2 pt-7 text-center dark:bg-slate-950">
                    <span className="absolute left-1/2 top-1.5 h-1.5 w-10 -translate-x-1/2 rounded-full bg-slate-900/80 dark:bg-white/30" />
                    <AnimatePresence mode="wait">
                        {paid ? (
                            <motion.div key="paid" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                                <svg viewBox="0 0 52 52" className="h-12 w-12" aria-hidden>
                                    <motion.circle cx="26" cy="26" r="23" fill="#10b981" initial={{ r: 8 }} animate={{ r: 23 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }} />
                                    <motion.path d="M15 27 l7 7 l15 -16" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"
                                        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.15, duration: 0.35 }} />
                                </svg>
                                <span className="mt-2 text-[10px] font-bold text-slate-500">Payment received</span>
                                <span className="text-lg font-black tabular-nums text-slate-900 dark:text-white">{inr(amount)}</span>
                                <span className="mt-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">UPI · INSTANT</span>
                            </motion.div>
                        ) : (
                            <motion.div key="sending" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                                <span className="h-12 w-12 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-500 motion-reduce:animate-none dark:border-emerald-500/20 dark:border-t-emerald-400" />
                                <span className="mt-2 text-[10px] font-bold text-slate-500">Transferring</span>
                                <span className="text-lg font-black tabular-nums text-slate-300 dark:text-slate-600">{inr(amount)}</span>
                            </motion.div>
                        )}
                    </AnimatePresence>
                    <div className="mb-3 mt-auto w-full space-y-1">
                        <span className="block h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10" />
                        <span className="block h-1.5 w-2/3 rounded-full bg-slate-100 dark:bg-white/10" />
                    </div>
                </div>
            </div>

            <div className="absolute bottom-4 left-5 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-700 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10"><Zap className="h-3 w-3 text-amber-500" /> Instant</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-700 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10"><ShieldCheck className="h-3 w-3 text-emerald-600" /> Secure</span>
            </div>
        </div>
    )
}
