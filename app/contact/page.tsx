'use client';

// Contact: the ink hero with the three ways to reach the team, and a form that really sends. It writes the message
// into WhatsApp or the visitor's email app, addressed to the team (the old form's button sent nothing). With
// ?topic=bulk it leads with business selling and points to the asset console on /bulk.
import { Suspense, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Building2, Clock, Mail, MapPin, MessageCircle, Phone, Recycle, ShieldCheck, Truck } from 'lucide-react';
import { Glow, PageHero } from '@/components/site/Premium';
import { COMPANY } from '@/lib/company';

const TEAM = { phoneDisplay: '+91 90603 36060', phone: '+919060336060', whatsapp: '919060336060', email: 'connect@fonzkart.in', hours: 'Mon–Sat, 10am – 7pm' };
const TOPICS = { general: 'General inquiry / device quote', bulk: 'Bulk selling & corporate recycling', partner: 'Franchise & partner support' } as const;
type Topic = keyof typeof TOPICS;

function ContactContent() {
    const searchParams = useSearchParams();
    const isBulk = searchParams.get('topic') === 'bulk';
    const [form, setForm] = useState({
        name: '', phone: '', email: '', topic: (isBulk ? 'bulk' : 'general') as Topic,
        message: isBulk ? 'Hi, I have a bulk quantity of devices/corporate assets for selling or e-waste recycling. Please contact me with details.' : '',
    });
    const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));
    const ready = form.name.trim() && form.message.trim();
    const text = () => {
        const who = [
            `Topic: ${TOPICS[form.topic]}`,
            `Name: ${form.name.trim()}`,
            form.phone.trim() ? `Phone: ${form.phone.trim()}` : '',
            form.email.trim() ? `Email: ${form.email.trim()}` : '',
        ].filter(Boolean);
        return [`Hi Fonzkart, ${form.message.trim()}`, '', ...who].join('\n');
    };
    const whatsapp = () => window.open(`https://wa.me/${TEAM.whatsapp}?text=${encodeURIComponent(text())}`, '_blank', 'noopener,noreferrer');
    const email = () => { window.location.href = `mailto:${TEAM.email}?subject=${encodeURIComponent(`${TOPICS[form.topic]} – ${form.name.trim()}`)}&body=${encodeURIComponent(text())}`; };
    const field = 'h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 dark:border-white/10 dark:bg-white/[0.04]';

    return (
        <div className="overflow-x-clip">
            <PageHero kicker={isBulk ? 'Business desk' : 'Contact us'}
                title={isBulk ? <>Bulk selling & <Glow>e-waste recycling</Glow></> : <>We&apos;re here to <Glow>help</Glow></>}
                note={isBulk
                    ? 'Looking to liquidate corporate IT assets, bulk gadgets, or recycle e-waste responsibly? Get custom pricing & doorstep logistics.'
                    : 'Have questions about selling your device? Message, call or write to us and our team will get back to you.'}>
                <div className="grid max-w-3xl gap-3 sm:grid-cols-3">
                    <a href={`https://wa.me/${TEAM.whatsapp}`} target="_blank" rel="noopener noreferrer"
                        className="group rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur transition hover:-translate-y-0.5 hover:border-emerald-400/40">
                        <MessageCircle className="h-6 w-6 text-emerald-300" />
                        <p className="mt-3 font-black">WhatsApp</p>
                        <p className="text-sm text-slate-400">{TEAM.phoneDisplay}</p>
                    </a>
                    <a href={`tel:${TEAM.phone}`} className="group rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur transition hover:-translate-y-0.5 hover:border-emerald-400/40">
                        <Phone className="h-6 w-6 text-emerald-300" />
                        <p className="mt-3 font-black">Call us</p>
                        <p className="text-sm text-slate-400">{TEAM.hours}</p>
                    </a>
                    <a href={`mailto:${TEAM.email}`} className="group rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur transition hover:-translate-y-0.5 hover:border-emerald-400/40">
                        <Mail className="h-6 w-6 text-emerald-300" />
                        <p className="mt-3 font-black">Email</p>
                        <p className="text-sm text-slate-400">{TEAM.email}</p>
                    </a>
                </div>
            </PageHero>

            <div className="container mx-auto max-w-6xl px-4 py-14 md:py-20">
                {isBulk && (
                    <div className="mb-10 grid items-center gap-6 rounded-[2rem] border border-emerald-500/30 bg-emerald-500/10 p-6 md:grid-cols-[1fr_auto] md:p-8">
                        <div className="flex items-start gap-4">
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white"><Recycle className="h-6 w-6" /></span>
                            <div>
                                <h2 className="text-xl font-black">Corporate & bulk asset recycling program</h2>
                                <p className="mt-1 text-sm text-muted-foreground">We help businesses, institutions, and bulk sellers monetize old electronics with certified data sanitization and eco-friendly recycling.</p>
                                <div className="mt-4 flex flex-wrap gap-2">
                                    {[{ icon: Building2, t: 'Corporate IT liquidation' }, { icon: ShieldCheck, t: 'Data wipe guarantee' }, { icon: Truck, t: 'Free bulk pickup & instant payment' }].map(x => (
                                        <span key={x.t} className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-3 py-1.5 text-xs font-bold"><x.icon className="h-3.5 w-3.5 text-emerald-600" /> {x.t}</span>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <Link href="/bulk#console" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3.5 font-black text-white transition hover:-translate-y-0.5 dark:bg-white dark:text-slate-900">
                            Build your asset list <ArrowRight className="h-4 w-4" />
                        </Link>
                    </div>
                )}

                <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
                    <div className="space-y-4">
                        <h2 className="text-3xl font-black tracking-tight">Get in touch</h2>
                        <p className="text-muted-foreground">Reach out to our team directly for inquiries, quotes, or bulk partnerships.</p>
                        <div className="space-y-3 pt-2">
                            <Info icon={Phone} title="Phone & WhatsApp" lines={[TEAM.phoneDisplay]} />
                            <Info icon={Mail} title="Email" lines={[TEAM.email, 'CEO Direct: ceo@fonzkart.in']} />
                            <Info icon={MapPin} title="Headquarters" lines={['Bengaluru, Karnataka, India.']} />
                            <Info icon={Clock} title="Hours" lines={[TEAM.hours]} />
                            <Info icon={Building2} title="Company" lines={[COMPANY.legalName, `GSTIN: ${COMPANY.gstin}`]} />
                        </div>
                    </div>

                    <form className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/[0.03] md:p-8" onSubmit={e => { e.preventDefault(); if (ready) whatsapp(); }}>
                        <h2 className="text-xl font-black">Send us a message</h2>
                        <p className="mt-1 text-sm text-muted-foreground">It opens in WhatsApp or your email app, addressed to our team, ready to send.</p>
                        <div className="mt-6 grid gap-4 sm:grid-cols-2">
                            <Field label="Name"><input className={field} value={form.name} onChange={set('name')} placeholder="Your name" autoComplete="name" required /></Field>
                            <Field label="Phone"><input className={field} value={form.phone} onChange={set('phone')} placeholder="Your phone" inputMode="tel" autoComplete="tel" /></Field>
                            <Field label="Email" wide><input className={field} type="email" value={form.email} onChange={set('email')} placeholder="your@email.com" autoComplete="email" /></Field>
                            <Field label="Inquiry type" wide>
                                <select className={field} value={form.topic} onChange={set('topic')}>
                                    {(Object.keys(TOPICS) as Topic[]).map(t => <option key={t} value={t}>{TOPICS[t]}</option>)}
                                </select>
                            </Field>
                            <Field label="Message" wide>
                                <textarea rows={5} value={form.message} onChange={set('message')} placeholder="How can we help?" required
                                    className="w-full resize-none rounded-xl border border-slate-200 bg-white p-4 text-sm font-medium outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 dark:border-white/10 dark:bg-white/[0.04]" />
                            </Field>
                        </div>
                        <div className="mt-6 grid gap-3 sm:grid-cols-2">
                            <button type="submit" disabled={!ready}
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 font-black text-white shadow-lg shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:bg-emerald-700 disabled:pointer-events-none disabled:opacity-40">
                                <MessageCircle className="h-5 w-5" /> Send on WhatsApp
                            </button>
                            <button type="button" onClick={email} disabled={!ready}
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 font-black text-white transition hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-40 dark:bg-white dark:text-slate-900">
                                <Mail className="h-5 w-5" /> Send by email
                            </button>
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">{ready ? 'By sending, you agree to our Terms of Service.' : 'Add your name and a message to send.'}</p>
                    </form>
                </div>
            </div>
        </div>
    );
}

function Info({ icon: Icon, title, lines }: { icon: typeof Phone; title: string; lines: string[] }) {
    return (
        <div className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900"><Icon className="h-5 w-5" /></span>
            <div>
                <p className="font-black">{title}</p>
                {lines.map(l => <p key={l} className="text-sm text-muted-foreground">{l}</p>)}
            </div>
        </div>
    );
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
    return (
        <label className={`block space-y-1.5 ${wide ? 'sm:col-span-2' : ''}`}>
            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
            {children}
        </label>
    );
}

export default function ContactPage() {
    return (
        <Suspense fallback={<div className="container mx-auto px-4 py-20 text-center">Loading contact page...</div>}>
            <ContactContent />
        </Suspense>
    );
}
