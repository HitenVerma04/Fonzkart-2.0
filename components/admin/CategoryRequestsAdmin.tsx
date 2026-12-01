'use client';

// Category requests (as in the Admin app): partners asking to take orders for more device categories. Admins, and
// zonal heads for the partners in their cities, approve all or some of them (click one to leave it out) or reject
// with a reason. The partner is notified either way.
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { approveCategoryRequest, rejectCategoryRequest } from '@/actions/partnerCategories';
import { categoryLabel, type CategoryRequestForReview } from '@/lib/partner-categories';

const STATUS_LABEL: Record<string, string> = { APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled by partner', PENDING: 'Waiting' };
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const names = (ids: string[]) => ids.map(categoryLabel).join(', ');

export function CategoryRequestsAdmin({ tab, requests, pendingCount }: { tab: 'pending' | 'decided'; requests: CategoryRequestForReview[]; pendingCount: number }) {
    const router = useRouter();
    const [leftOut, setLeftOut] = useState<Record<string, string[]>>({});
    const [rejecting, setRejecting] = useState<string | null>(null);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState<string | null>(null);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const act = async (id: string, task: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
        setBusy(id);
        setMessage(null);
        const result = await task();
        setBusy(null);
        if (!result.ok) setMessage({ ok: false, text: result.error ?? 'Something went wrong.' });
        else {
            setMessage({ ok: true, text: done });
            setRejecting(null);
            setReason('');
            router.refresh();
        }
    };

    const toggle = (id: string, category: string) => setLeftOut(now => {
        const off = now[id] ?? [];
        return { ...now, [id]: off.includes(category) ? off.filter(c => c !== category) : [...off, category] };
    });

    const tabClass = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm font-bold ${on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card'}`;

    return (
        <div className="space-y-5">
            <div className="flex gap-2">
                <Link href="/admin/category-requests" className={tabClass(tab === 'pending')}>Waiting ({pendingCount})</Link>
                <Link href="/admin/category-requests?status=decided" className={tabClass(tab === 'decided')}>Decided</Link>
            </div>
            {tab === 'pending' ? <p className="text-sm text-muted-foreground">Click a category to leave it out, then approve the rest. Partners are told requests usually take up to 1 day.</p> : null}
            {message ? <p role="status" className={`rounded-xl border px-4 py-2 text-sm ${message.ok ? 'border-primary/30 bg-primary/10 text-primary' : 'border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'}`}>{message.text}</p> : null}

            {requests.length ? requests.map(r => {
                const off = leftOut[r.id] ?? [];
                const chosen = r.categories.filter(c => !off.includes(c));
                const partnerName = r.partner?.name ?? 'Partner removed';
                const current = r.partner?.categories ?? [];
                return (
                    <article key={r.id} className="space-y-3 rounded-2xl border bg-card p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold">{partnerName}</p>
                            <span className="text-xs text-muted-foreground">{when(r.createdAt)}</span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {[r.partner?.phone ?? r.partner?.email, current.length ? `buys ${names(current)}` : 'has not chosen categories'].filter(Boolean).join(' · ')}
                        </p>
                        {r.note ? <p className="text-sm italic">“{r.note}”</p> : null}
                        {r.status === 'PENDING' ? (
                            <>
                                <p className="text-sm font-bold">Asks for {r.categories.length} · approving {chosen.length}</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {r.categories.map(c => {
                                        const on = !off.includes(c);
                                        return (
                                            <button key={c} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(r.id, c)}
                                                className={`rounded-full border px-3 py-1 text-sm font-bold ${on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground line-through'}`}>
                                                {on ? '✓ ' : ''}{categoryLabel(c)}
                                            </button>
                                        );
                                    })}
                                </div>
                                {rejecting === r.id ? (
                                    <div className="space-y-2 rounded-xl border p-3">
                                        <label className="block text-sm">Reason (optional, the partner sees it)
                                            <input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Not enough testing experience yet" className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" />
                                        </label>
                                        <div className="flex flex-wrap gap-2">
                                            <button type="button" onClick={() => setRejecting(null)} className="rounded-full border px-4 py-1.5 text-sm font-bold">Back</button>
                                            <button type="button" disabled={busy !== null} onClick={() => act(r.id, () => rejectCategoryRequest(r.id, reason), `Request from ${partnerName} rejected.`)}
                                                className="rounded-full bg-red-600 px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy === r.id ? 'Rejecting…' : 'Reject request'}</button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" disabled={busy !== null} onClick={() => setRejecting(r.id)} className="rounded-full border px-5 py-2 text-sm font-bold">Reject</button>
                                        <button type="button" disabled={!chosen.length || busy !== null}
                                            onClick={() => act(r.id, () => approveCategoryRequest(r.id, chosen), `${partnerName} can now take orders for ${names(chosen)}.`)}
                                            className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
                                            {busy === r.id ? 'Approving…' : chosen.length === r.categories.length ? 'Approve all' : `Approve ${chosen.length}`}
                                        </button>
                                    </div>
                                )}
                            </>
                        ) : (
                            <>
                                <p className={`text-sm font-bold ${r.status === 'APPROVED' ? 'text-primary' : 'text-red-500'}`}>{STATUS_LABEL[r.status] ?? r.status}{r.reviewedAt ? ` · ${when(r.reviewedAt)}` : ''}</p>
                                <p className="text-sm">Asked: {names(r.categories)}</p>
                                {r.status === 'APPROVED' ? <p className="text-sm">Approved: {names(r.approved)}</p> : null}
                                {r.reviewNote ? <p className="text-sm text-muted-foreground">Note: {r.reviewNote}</p> : null}
                            </>
                        )}
                    </article>
                );
            }) : <p className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">{tab === 'pending' ? 'No requests waiting. Partners ask for categories from the Partner app or the website.' : 'Nothing decided yet.'}</p>}
        </div>
    );
}
