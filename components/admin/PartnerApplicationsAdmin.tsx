'use client';

// Partner applications on the website admin: check the documents, approve or reject (Super Admins and the city's Zonal
// Head; Admins only look and onboard), and onboard a partner with the same documents.
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, FileText, Loader2, UserPlus, X } from 'lucide-react';
import {
    approvePartnerApplication, partnerDocumentLink, rejectPartnerApplication,
    type PartnerApplication, type PartnerApplicationList,
} from '@/actions/partner-applications';
import PartnerApplyForm from '@/components/partner/PartnerApplyForm';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const SOURCE: Record<PartnerApplication['source'], string> = { website: 'Applied on the website', partner_app: 'Applied in the Partner app', admin: 'Onboarded by' };

export default function PartnerApplicationsAdmin({ tab, list, cities }: {
    tab: 'pending' | 'approved' | 'rejected';
    list: PartnerApplicationList;
    cities: { id: string; name: string }[];
}) {
    const router = useRouter();
    const [onboarding, setOnboarding] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
    const [rejecting, setRejecting] = useState<string | null>(null);
    const [reason, setReason] = useState('');

    // The tab opens on the click itself (so pop-up blockers allow it), then goes to the signed link.
    const open = async (a: PartnerApplication, kind: 'incorporation' | 'gst') => {
        const tab = window.open('', '_blank');
        if (tab) tab.opener = null;
        const r = await partnerDocumentLink(a.id, kind);
        if (r.success && tab) tab.location.href = r.url;
        else if (r.success) window.location.href = r.url;
        else {
            tab?.close();
            setMessage({ error: true, text: r.error });
        }
    };

    const approve = async (a: PartnerApplication) => {
        if (!window.confirm(`Approve ${a.businessName}? ${a.name} (${a.email}) becomes a partner in ${a.city?.name ?? 'their city'} and is emailed to sign in.`)) return;
        setBusy(a.id);
        setMessage(null);
        const r = await approvePartnerApplication(a.id);
        setBusy(null);
        if (!r.success) return setMessage({ error: true, text: r.error });
        setMessage({ error: false, text: `${a.businessName} is now a partner and has been emailed.`
            + (r.pincodesSkipped ? ` ${r.pincodesSkipped} pincode(s) were not on ${a.city?.name ?? 'the city'}'s list: add them in Partners if needed.` : '') });
        router.refresh();
    };

    const reject = async (a: PartnerApplication) => {
        if (reason.trim().length < 5) return setMessage({ error: true, text: 'Write the reason the business will see.' });
        setBusy(a.id);
        setMessage(null);
        const r = await rejectPartnerApplication(a.id, reason.trim());
        setBusy(null);
        if (!r.success) return setMessage({ error: true, text: r.error });
        setRejecting(null);
        setReason('');
        setMessage({ error: false, text: `${a.businessName}'s application was rejected. They have been emailed.` });
        router.refresh();
    };

    if (onboarding) {
        return (
            <div className="space-y-4">
                <p className="text-muted-foreground">Onboard a partner with their certificate of incorporation (and GSTIN and GST certificate when the business has GST). It goes for approval like an application.</p>
                <div className="rounded-2xl border bg-card p-6">
                    <PartnerApplyForm mode="onboard" cities={cities} onDone={email => {
                        setOnboarding(false);
                        setMessage({ error: false, text: `Sent for approval. ${email} gets an email once it is approved.` });
                        router.push('/admin/partner-applications');
                        router.refresh();
                    }} />
                </div>
                <button onClick={() => setOnboarding(false)} className="text-sm font-semibold text-muted-foreground">Cancel</button>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex rounded-xl border bg-card p-1">
                    {(['pending', 'approved', 'rejected'] as const).map(t => (
                        <Link key={t} href={`/admin/partner-applications${t === 'pending' ? '' : `?status=${t}`}`}
                            className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                            {t === 'pending' ? `Waiting${tab === 'pending' ? ` (${list.applications.length})` : ''}` : t === 'approved' ? 'Approved' : 'Rejected'}
                        </Link>
                    ))}
                </div>
                <button onClick={() => { setOnboarding(true); setMessage(null); }}
                    className="ml-auto inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold hover:bg-muted">
                    <UserPlus className="w-4 h-4" /> Onboard a partner
                </button>
            </div>
            {!list.canReview ? (
                <p className="text-sm rounded-xl border bg-blue-500/5 border-blue-500/20 p-3">A Super Admin, an Accountant (in the Admin app) or the city's Zonal Head approves applications. You can check the documents and onboard partners.</p>
            ) : null}
            {message ? (
                <p role="status" className={`text-sm rounded-xl border p-3 ${message.error ? 'border-red-500/30 bg-red-500/5 text-red-700' : 'border-green-500/30 bg-green-500/5 text-green-800'}`}>{message.text}</p>
            ) : null}
            {list.applications.length === 0 ? (
                <p className="text-muted-foreground">{tab === 'pending' ? 'No applications waiting.' : tab === 'approved' ? 'No approved applications yet.' : 'No rejected applications.'}</p>
            ) : list.applications.map(a => (
                <div key={a.id} className="rounded-2xl border bg-card p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <h2 className="text-lg font-bold">{a.businessName}</h2>
                            <p className="text-xs text-muted-foreground">{a.source === 'admin' ? `${SOURCE.admin} ${a.submittedBy ?? 'an admin'}` : SOURCE[a.source]} · {when(a.createdAt)}</p>
                        </div>
                        {a.status !== 'pending' ? (
                            <span className={`text-xs font-bold rounded-full px-3 py-1 ${a.status === 'approved' ? 'bg-green-500/10 text-green-700' : 'bg-red-500/10 text-red-700'}`}>
                                {a.status === 'approved' ? 'Approved' : 'Rejected'}{a.reviewedBy ? ` by ${a.reviewedBy}` : ''}{a.reviewedAt ? ` · ${when(a.reviewedAt)}` : ''}
                            </span>
                        ) : null}
                    </div>
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                        <Row label="Contact" value={a.name} />
                        <Row label="Email" value={a.email} />
                        <Row label="Mobile" value={a.phone} />
                        <Row label="City" value={a.city?.name} />
                        <Row label="GSTIN" value={a.gstin ?? 'No GST'} />
                        {a.address ? <Row label="Address" value={a.address} /> : null}
                        {a.pincodes.length ? <Row label="Pincodes asked" value={a.pincodes.join(', ')} /> : null}
                    </dl>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => open(a, 'incorporation')} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold hover:bg-muted">
                            <FileText className="w-4 h-4" /> Certificate of incorporation
                        </button>
                        {a.hasGstDocument ? (
                            <button onClick={() => open(a, 'gst')} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold hover:bg-muted">
                                <FileText className="w-4 h-4" /> GST certificate
                            </button>
                        ) : null}
                    </div>
                    {a.reviewNote ? <p className="text-sm text-muted-foreground">Reason: {a.reviewNote}</p> : null}
                    {a.status === 'pending' && !a.hasPassword ? <p className="text-xs text-muted-foreground">No password yet: once approved, the partner chooses one with "Forgot password".</p> : null}
                    {a.status === 'pending' && a.canReview ? (
                        rejecting === a.id ? (
                            <div className="space-y-2">
                                <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} placeholder="Reason the business will see, e.g. the certificate is not readable"
                                    className="w-full rounded-xl border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-primary" />
                                <div className="flex gap-2">
                                    <button onClick={() => reject(a)} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                                        {busy === a.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Reject
                                    </button>
                                    <button onClick={() => { setRejecting(null); setReason(''); }} className="rounded-xl border px-4 py-2 text-sm font-semibold">Cancel</button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex gap-2">
                                <button onClick={() => approve(a)} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">
                                    {busy === a.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Approve
                                </button>
                                <button onClick={() => { setRejecting(a.id); setReason(''); }} disabled={busy !== null} className="rounded-xl border px-4 py-2 text-sm font-semibold">Reject</button>
                            </div>
                        )
                    ) : null}
                </div>
            ))}
        </div>
    );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
    return (
        <div className="flex gap-3">
            <dt className="w-28 shrink-0 text-muted-foreground">{label}</dt>
            <dd className="font-medium break-words min-w-0">{value || '—'}</dd>
        </div>
    );
}
