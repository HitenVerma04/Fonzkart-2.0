'use client';

// Partner wallets on the website admin (as in the Partner and Admin apps).
//   PartnerWalletPanel   a partner's own wallet: balance, add money (Razorpay), holds, history
//   WalletsAdmin         admins: every partner's balance, and the customer payouts to finish by hand or retry
//   AdminPartnerWallet   admins: one partner — instant pay switch, a correction with a reason, history
import { orderRef } from '@/lib/order-status';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    adjustWallet, markWalletPayoutPaid, retryWalletPayout, setWalletInstantPay, startTopUp,
} from '@/actions/wallet';
import {
    WALLET_PAYOUT_LABELS, inr, walletEntryLabel, walletEntryShown, type Wallet, type WalletEntry,
    type WalletPayoutForAdmin, type WalletsOverview,
} from '@/lib/wallet';

const when = (iso: string | null) => iso
    ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
    : '';
const box = 'space-y-3 rounded-2xl border bg-card p-4';
const input = 'h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-4 focus:ring-primary/10';
const primary = 'rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60';
const secondary = 'rounded-xl border bg-card px-4 py-2.5 text-sm font-bold disabled:opacity-60';

function Message({ message }: { message: { ok: boolean; text: string } | null }) {
    if (!message) return null;
    return (
        <p className={`rounded-xl border px-4 py-2 text-sm ${message.ok ? 'border-primary/30 bg-primary/10 text-primary' : 'border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'}`}>
            {message.text}
        </p>
    );
}

function History({ entries, showBy }: { entries: WalletEntry[]; showBy?: boolean }) {
    if (!entries.length) return <p className="text-sm text-muted-foreground">No entries yet.</p>;
    return (
        <ul className="divide-y">
            {entries.map(e => {
                const shown = walletEntryShown(e);
                return (
                    <li key={e.id} className="flex items-start justify-between gap-4 py-2.5">
                        <div className="min-w-0">
                            <p className="font-semibold">{walletEntryLabel(e)}</p>
                            <p className="text-xs text-muted-foreground">
                                {[when(e.createdAt), e.device, e.kind === 'ADJUSTMENT' || showBy ? e.note : null, showBy ? e.createdBy : null].filter(Boolean).join(' · ')}
                            </p>
                            {e.payout ? (
                                <p className={`text-xs ${e.payout.status === 'failed' ? 'font-bold text-red-600' : 'text-muted-foreground'}`}>
                                    {WALLET_PAYOUT_LABELS[e.payout.status]} · {e.payout.destination}{e.payout.utr ? ` · UTR ${e.payout.utr}` : ''}
                                </p>
                            ) : null}
                        </div>
                        <p className={`shrink-0 font-bold ${shown > 0 ? 'text-primary' : ''}`}>
                            {shown > 0 ? '+' : shown < 0 ? '−' : ''}{inr(Math.abs(shown))}
                        </p>
                    </li>
                );
            })}
        </ul>
    );
}

function Balance({ wallet }: { wallet: Wallet }) {
    return (
        <div>
            <p className="text-4xl font-black">{inr(wallet.available)}</p>
            <p className="text-sm text-muted-foreground">
                available{wallet.held > 0 ? ` · ${inr(wallet.held)} held for ${wallet.holds.length} pickup${wallet.holds.length === 1 ? '' : 's'}` : ''}
            </p>
        </div>
    );
}

// ------------------------------------------------------------------------------------------------ partner

export function PartnerWalletPanel({ wallet }: { wallet: Wallet }) {
    const router = useRouter();
    const s = wallet.settings;
    const [amount, setAmount] = useState('5000');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const rupees = Number(amount.replace(/[,\s₹]/g, ''));
    const problem = !Number.isInteger(rupees) ? 'Enter a whole number of rupees.'
        : rupees < s.minTopUp ? `The smallest top-up is ${inr(s.minTopUp)}.`
        : rupees > s.maxTopUp ? `The largest top-up is ${inr(s.maxTopUp)}.` : null;

    const add = async () => {
        if (problem) return setMessage({ ok: false, text: problem });
        setBusy(true);
        setMessage(null);
        const result = await startTopUp(rupees);
        if (!result.ok) {
            setBusy(false);
            setMessage({ ok: false, text: result.error });
            return;
        }
        router.push(`/wallet/pay/${encodeURIComponent(result.data!.id)}?from=admin`);
    };

    return (
        <div className="space-y-5">
            <section className={box}>
                {s.testMode ? <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Razorpay test mode</p> : null}
                <Balance wallet={wallet} />
                <p className="text-sm text-muted-foreground">
                    {wallet.instantPay
                        ? 'Instant pay is on: when you assign an executive the price is held here, and at pickup Fonzkart pays the customer online (UPI or bank) from it.'
                        : 'Instant pay is off: your executives pay customers as before. Ask Fonzkart to switch it on once you have added money.'}
                </p>
            </section>

            <section className={box}>
                <h2 className="font-bold">Add money</h2>
                {s.topUpsOn ? (
                    <>
                        <div className="flex flex-wrap gap-2">
                            {[1000, 5000, 10000, 25000].filter(q => q >= s.minTopUp && q <= s.maxTopUp).map(q => (
                                <button key={q} type="button" onClick={() => setAmount(String(q))}
                                    className={`rounded-full border px-3 py-1.5 text-sm font-bold ${rupees === q ? 'border-primary bg-primary/10 text-primary' : 'bg-card'}`}>
                                    {inr(q)}
                                </button>
                            ))}
                        </div>
                        <input className={input} inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} aria-label="Amount in rupees" />
                        <p className="text-xs text-muted-foreground">From {inr(s.minTopUp)}. No fee. You pay on Razorpay&apos;s secure page.</p>
                        <Message message={message} />
                        <button type="button" className={primary} disabled={busy} onClick={() => void add()}>
                            {busy ? 'Starting…' : problem ? 'Add money' : `Add ${inr(rupees)}`}
                        </button>
                    </>
                ) : <p className="text-sm text-muted-foreground">Adding money online is not switched on yet.</p>}
                {wallet.topUps.filter(t => t.status === 'created').map(t => (
                    <p key={t.id} className="text-sm">
                        {inr(t.amount)} not paid yet · {when(t.createdAt)} ·{' '}
                        <Link className="font-bold text-primary underline" href={`/wallet/pay/${encodeURIComponent(t.id)}?from=admin`}>Pay now</Link>
                    </p>
                ))}
            </section>

            {wallet.holds.length ? (
                <section className={box}>
                    <h2 className="font-bold">Held for pickups</h2>
                    <ul className="space-y-1 text-sm">
                        {wallet.holds.map(h => (
                            <li key={h.orderId} className="flex justify-between gap-4"><span>{orderRef(h)} · {h.device}</span><b>{inr(h.amount)}</b></li>
                        ))}
                    </ul>
                </section>
            ) : null}

            <section className={box}>
                <h2 className="font-bold">History</h2>
                <History entries={wallet.entries} />
            </section>
        </div>
    );
}

// ------------------------------------------------------------------------------------------------ admins

export function WalletsAdmin({ overview, payouts, tab }: { overview: WalletsOverview; payouts: WalletPayoutForAdmin[] | null; tab: 'partners' | 'open' | 'paid' }) {
    const router = useRouter();
    const [busy, setBusy] = useState<string | null>(null);
    const [utr, setUtr] = useState<Record<string, string>>({});
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
    const s = overview.settings;

    const act = async (id: string, task: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
        setBusy(id);
        setMessage(null);
        const result = await task();
        setBusy(null);
        setMessage(result.ok ? { ok: true, text: done } : { ok: false, text: result.error ?? 'Something went wrong.' });
        if (result.ok) router.refresh();
    };

    const tabLink = (id: typeof tab, label: string) => (
        <Link href={id === 'partners' ? '/admin/wallet' : `/admin/wallet?tab=${id}`}
            className={`rounded-full border px-4 py-1.5 text-sm font-bold ${tab === id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card'}`}>{label}</Link>
    );

    return (
        <div className="space-y-5">
            <section className={box}>
                <p className="text-3xl font-black">{inr(overview.totals.available)} <span className="text-base font-semibold text-muted-foreground">available in partner wallets</span></p>
                <p className="text-sm text-muted-foreground">
                    {inr(overview.totals.held)} held for pickups · {overview.partners.filter(p => p.instantPay).length} partners on instant pay
                </p>
                {!s.topUpsOn ? <p className="text-sm font-semibold text-red-600">Top-ups are off: RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set on the server.</p> : null}
                {!s.instantPayouts ? <p className="text-sm font-semibold text-red-600">RazorpayX is not set up: customer payouts wait under “Payouts to do” for a transfer by hand.</p> : null}
                {s.testMode ? <p className="text-sm font-semibold text-amber-700">Razorpay test mode: no real money moves.</p> : null}
            </section>

            <div className="flex flex-wrap gap-2">
                {tabLink('partners', 'Partners')}
                {tabLink('open', `Payouts to do (${overview.openPayouts})`)}
                {tabLink('paid', 'Paid')}
            </div>
            <Message message={message} />

            {tab === 'partners' ? (
                <div className="overflow-x-auto rounded-2xl border bg-card">
                    <table className="w-full text-sm">
                        <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                            <tr><th className="p-3">Partner</th><th className="p-3 text-right">Available</th><th className="p-3 text-right">Held</th><th className="p-3">Instant pay</th><th className="p-3">Last change</th></tr>
                        </thead>
                        <tbody className="divide-y">
                            {overview.partners.map(p => (
                                <tr key={p.id}>
                                    <td className="p-3"><Link className="font-bold text-primary underline" href={`/admin/wallet?partner=${encodeURIComponent(p.id)}`}>{p.name}</Link>
                                        <div className="text-xs text-muted-foreground">{p.phone ?? p.email}</div></td>
                                    <td className="p-3 text-right font-bold">{inr(p.available)}</td>
                                    <td className="p-3 text-right">{p.held > 0 ? `${inr(p.held)} (${p.heldOrders})` : '—'}</td>
                                    <td className="p-3">{p.instantPay ? 'On' : 'Off'}</td>
                                    <td className="p-3 text-muted-foreground">{when(p.lastEntryAt) || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : payouts === null ? (
                <p className="text-muted-foreground">Payouts could not be loaded. Please try again.</p>
            ) : payouts.length === 0 ? (
                <p className="text-muted-foreground">{tab === 'open' ? 'No customer payouts waiting.' : 'No wallet payouts yet.'}</p>
            ) : payouts.map(p => (
                <article key={p.id} className={box}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold">Order {orderRef(p)} · {inr(p.amount)}</p>
                        <span className={`text-sm font-bold ${p.status === 'failed' ? 'text-red-600' : p.status === 'paid' ? 'text-primary' : ''}`}>
                            {p.status === 'due' ? 'Transfer by hand' : p.status === 'sending' ? 'Sending (RazorpayX)' : p.status === 'failed' ? 'Failed' : 'Paid'}
                        </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{[p.device, p.partnerName, when(p.createdAt)].filter(Boolean).join(' · ')}</p>
                    <p className="select-all text-sm">
                        To {p.customerName ?? 'the customer'}: {p.method === 'upi'
                            ? `UPI ${p.details?.upiId ?? p.destination}`
                            : [p.details?.accountName, p.details?.bankAccount, p.details?.ifsc].filter(Boolean).join(' · ') || p.destination}
                    </p>
                    {p.failureReason ? <p className="text-sm font-semibold text-red-600">{p.failureReason}</p> : null}
                    {p.utr ? <p className="text-sm text-muted-foreground">UTR {p.utr}{p.paidBy ? ` · ${p.paidBy}` : ''}</p> : null}
                    {p.status === 'due' || p.status === 'failed' ? (
                        <div className="flex flex-wrap items-center gap-2">
                            <input className={`${input} max-w-xs`} placeholder="UTR of your transfer" value={utr[p.id] ?? ''}
                                onChange={e => setUtr(u => ({ ...u, [p.id]: e.target.value }))} aria-label="UTR" />
                            <button type="button" className={primary} disabled={busy !== null || !(utr[p.id] ?? '').trim()}
                                onClick={() => void act(p.id, () => markWalletPayoutPaid(p.id, utr[p.id]!.trim()), `Order ${orderRef(p)} marked paid.`)}>
                                Transferred by hand
                            </button>
                            {s.instantPayouts ? (
                                <button type="button" className={secondary} disabled={busy !== null}
                                    onClick={() => void act(p.id, () => retryWalletPayout(p.id), 'Sent to RazorpayX again.')}>
                                    Send with RazorpayX
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                </article>
            ))}
        </div>
    );
}

export function AdminPartnerWallet({ wallet }: { wallet: Wallet }) {
    const router = useRouter();
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const run = async (task: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
        setBusy(true);
        setMessage(null);
        const result = await task();
        setBusy(false);
        setMessage(result.ok ? { ok: true, text: done } : { ok: false, text: result.error ?? 'Something went wrong.' });
        if (result.ok) router.refresh();
        return result.ok;
    };

    const value = Number(amount.replace(/[,\s₹]/g, ''));
    const save = async () => {
        if (!Number.isInteger(value) || value === 0) return setMessage({ ok: false, text: 'Enter a whole number of rupees other than 0 (minus to take money).' });
        if (!note.trim()) return setMessage({ ok: false, text: 'Say why the balance is corrected (the partner sees it).' });
        if (await run(() => adjustWallet(wallet.partnerId, value, note.trim()), `${value > 0 ? 'Added' : 'Took'} ${inr(Math.abs(value))}.`)) {
            setAmount('');
            setNote('');
        }
    };

    return (
        <div className="space-y-5">
            <Link href="/admin/wallet" className="text-sm font-bold text-primary underline">← All wallets</Link>
            <section className={box}>
                <p className="text-lg font-bold">{wallet.partner?.name ?? 'Partner'}</p>
                <p className="text-sm text-muted-foreground">{wallet.partner?.phone ?? wallet.partner?.email}</p>
                <Balance wallet={wallet} />
                <label className="flex items-start gap-3">
                    <input type="checkbox" className="mt-1 h-5 w-5" checked={wallet.instantPay} disabled={busy}
                        onChange={e => void run(() => setWalletInstantPay(wallet.partnerId, e.target.checked), e.target.checked ? 'Instant pay is on.' : 'Instant pay is off.')} />
                    <span>
                        <span className="block font-bold">Instant pay</span>
                        <span className="text-sm text-muted-foreground">Pay this partner&apos;s UPI and bank customers from the wallet at pickup; the price is held when an executive is assigned, and assigning needs enough balance.</span>
                    </span>
                </label>
            </section>

            <section className={box}>
                <h2 className="font-bold">Correct the balance</h2>
                <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
                    <input className={input} placeholder="₹ (minus to take)" value={amount} onChange={e => setAmount(e.target.value)} aria-label="Amount" />
                    <input className={input} placeholder="Reason, e.g. refund for a cancelled top-up" value={note} onChange={e => setNote(e.target.value)} aria-label="Reason" />
                </div>
                <Message message={message} />
                <button type="button" className={secondary} disabled={busy} onClick={() => void save()}>Save correction</button>
            </section>

            <section className={box}>
                <h2 className="font-bold">History</h2>
                <History entries={wallet.entries} showBy />
            </section>
        </div>
    );
}
