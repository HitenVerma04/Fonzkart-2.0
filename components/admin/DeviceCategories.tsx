'use client';

// A partner's device categories (as in the Partner app): the first time, the partner ticks what they buy; after
// that, unticking one is immediate and adding one is a request that an admin or their zonal head approves, usually
// within a day. Orders only come to partners who take their category.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { askForCategories, cancelCategoryRequest, saveMyCategories } from '@/actions/partnerCategories';
import { categoryLabel, type CategoryRequestItem, type MyCategories } from '@/lib/partner-categories';

const STATUS: Record<CategoryRequestItem['status'], { label: string; className: string }> = {
    PENDING: { label: 'Waiting for approval', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
    APPROVED: { label: 'Approved', className: 'bg-primary/10 text-primary' },
    REJECTED: { label: 'Not approved', className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' },
    CANCELLED: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
};

const names = (ids: string[]) => ids.map(categoryLabel).join(', ');

function Tick({ label, on, disabled, hint, onClick }: { label: string; on: boolean; disabled?: boolean; hint?: string; onClick?: () => void }) {
    return (
        <button type="button" role="checkbox" aria-checked={on} disabled={disabled} onClick={onClick}
            className={`flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2 text-left transition disabled:cursor-default ${on ? 'border-primary bg-primary/10' : 'bg-background hover:bg-muted/60'} ${disabled ? 'opacity-70' : ''}`}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40'}`}>
                {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
            </span>
            <span className="min-w-0">
                <span className="block text-sm font-bold">{label}</span>
                {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
            </span>
        </button>
    );
}

export function DeviceCategories({ data }: { data: MyCategories }) {
    const router = useRouter();
    const { categories, chosen, options, approvalTime, requests } = data;
    const [ticked, setTicked] = useState<string[]>(categories);
    const [asking, setAsking] = useState<string[]>([]);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const [cancelling, setCancelling] = useState<string | null>(null);

    const waiting = useMemo(() => new Set(requests.filter(r => r.status === 'PENDING').flatMap(r => r.categories)), [requests]);
    const others = options.filter(o => !categories.includes(o.id));
    const dropped = categories.filter(c => !ticked.includes(c));
    const toggle = (list: string[], id: string) => list.includes(id) ? list.filter(c => c !== id) : [...list, id];

    const run = async (task: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string, after?: () => void) => {
        setBusy(true);
        setMessage(null);
        const result = await task();
        setBusy(false);
        if (!result.ok) return setMessage({ ok: false, text: result.error });
        setMessage({ ok: true, text: done });
        after?.();
        router.refresh();
    };

    const saveFirst = () => run(() => saveMyCategories(ticked), `Saved. You now get orders for ${names(options.map(o => o.id).filter(id => ticked.includes(id)))}.`);
    const saveDropped = () => run(() => saveMyCategories(ticked), `Saved. Orders for ${names(dropped)} will no longer come to you.`);
    const ask = () => run(() => askForCategories(asking, note.trim()),
        `Request sent for ${names(asking)}. ${approvalTime} You'll get a notification when it's decided.`,
        () => { setAsking([]); setNote(''); });
    const cancel = async (id: string) => {
        if (cancelling !== id) return setCancelling(id);
        setCancelling(null);
        await run(() => cancelCategoryRequest(id), 'Request cancelled.');
    };

    return (
        <div className="space-y-6">
            {message ? (
                <p role="status" className={`rounded-xl border px-4 py-2 text-sm ${message.ok ? 'border-primary/30 bg-primary/10 text-primary' : 'border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'}`}>{message.text}</p>
            ) : null}

            {!chosen ? (
                <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
                    <div>
                        <h2 className="text-lg font-bold">What do you buy?</h2>
                        <p className="text-sm text-muted-foreground">
                            Tick the devices you buy from customers; orders for these come to you. You can drop one any time, and adding
                            one later needs an admin&apos;s approval ({approvalTime.toLowerCase().replace(/\.$/, '')}). Until you choose, you get every category.
                        </p>
                    </div>
                    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3">
                        {options.map(o => <Tick key={o.id} label={o.label} on={ticked.includes(o.id)} onClick={() => setTicked(t => toggle(t, o.id))} />)}
                    </div>
                    <button type="button" disabled={!ticked.length || busy} onClick={saveFirst}
                        className="w-full rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50 sm:w-auto">
                        {busy ? 'Saving…' : ticked.length ? `Save my categories (${ticked.length})` : 'Tick at least one'}
                    </button>
                </section>
            ) : (
                <>
                    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
                        <div>
                            <h2 className="text-lg font-bold">You buy {categories.length} categor{categories.length === 1 ? 'y' : 'ies'}</h2>
                            <p className="text-sm text-muted-foreground">New orders for these come to you. Untick one to stop getting its orders.</p>
                        </div>
                        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3">
                            {options.filter(o => categories.includes(o.id)).map(o => (
                                <Tick key={o.id} label={o.label} on={ticked.includes(o.id)}
                                    onClick={() => setTicked(t => (t.includes(o.id) && t.length === 1) ? t : toggle(t, o.id))}
                                    hint={!ticked.includes(o.id) ? 'Will be removed' : undefined} />
                            ))}
                        </div>
                        {dropped.length ? (
                            <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
                                <span>Orders for {names(dropped)} will stop coming to you. Getting them back later needs approval.</span>
                                <span className="flex shrink-0 gap-2">
                                    <button type="button" disabled={busy} onClick={saveDropped} className="rounded-full bg-primary px-4 py-1.5 font-bold text-primary-foreground disabled:opacity-50">Save</button>
                                    <button type="button" onClick={() => setTicked(categories)} className="rounded-full border bg-background px-4 py-1.5 font-bold">Undo</button>
                                </span>
                            </div>
                        ) : <p className="text-xs text-muted-foreground">Keep at least one category.</p>}
                    </section>

                    {others.length ? (
                        <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
                            <div>
                                <h2 className="text-lg font-bold">Ask for more categories</h2>
                                <p className="text-sm text-muted-foreground">An admin or your zonal head approves them. {approvalTime}</p>
                            </div>
                            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3">
                                {others.map(o => waiting.has(o.id)
                                    ? <Tick key={o.id} label={o.label} on={false} disabled hint="Waiting for approval" />
                                    : <Tick key={o.id} label={o.label} on={asking.includes(o.id)} onClick={() => setAsking(a => toggle(a, o.id))} />)}
                            </div>
                            <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={500} rows={2}
                                placeholder="Note for the admin (optional): experience, staff, testing tools"
                                className="w-full rounded-lg border bg-background px-3 py-2 text-sm" />
                            <button type="button" disabled={!asking.length || busy} onClick={ask}
                                className="w-full rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50 sm:w-auto">
                                {busy ? 'Sending…' : asking.length ? `Ask for approval (${asking.length})` : 'Ask for approval'}
                            </button>
                        </section>
                    ) : null}
                </>
            )}

            <section className="space-y-3">
                <h2 className="text-lg font-bold">Your requests</h2>
                {requests.length ? requests.map(r => {
                    const left = r.status === 'APPROVED' ? r.categories.filter(c => !r.approved.includes(c)) : [];
                    return (
                        <article key={r.id} className="space-y-1.5 rounded-2xl border bg-card p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${STATUS[r.status].className}`}>{STATUS[r.status].label}</span>
                                <span className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</span>
                            </div>
                            <p className="font-bold">{names(r.categories)}</p>
                            {r.note ? <p className="text-sm text-muted-foreground">Your note: {r.note}</p> : null}
                            {left.length ? <p className="text-sm text-muted-foreground">Approved: {names(r.approved)}; not approved: {names(left)}</p> : null}
                            {r.reviewNote ? <p className="text-sm text-muted-foreground">Admin: {r.reviewNote}</p> : null}
                            {r.status === 'PENDING' ? (
                                <button type="button" onClick={() => cancel(r.id)} className="text-sm font-bold text-red-500">{cancelling === r.id ? 'Click again to cancel the request' : 'Cancel request'}</button>
                            ) : null}
                        </article>
                    );
                }) : <p className="text-sm text-muted-foreground">No requests yet.</p>}
            </section>
        </div>
    );
}
