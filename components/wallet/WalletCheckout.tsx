'use client';

// Paying a partner wallet top-up with Razorpay Checkout (checkout.razorpay.com). The Partner app opens this page in
// the browser; the website's own wallet page sends partners here too. Checkout's result goes to the backend, which
// checks Razorpay's signature and the payment itself before adding the money. Card / UPI details stay with Razorpay.
import { useCallback, useEffect, useRef, useState } from 'react';
import { verifyTopUp } from '@/actions/wallet';
import { PARTNER_APP_WALLET_LINK, inr, type TopUpCheckout } from '@/lib/wallet';

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open(): void; on(event: string, handler: (r: { error?: { description?: string } }) => void): void };
declare global {
    interface Window {
        Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
    }
}

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

function loadCheckout(): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (window.Razorpay) return Promise.resolve(true);
    return new Promise(resolve => {
        const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
        const script = existing ?? document.createElement('script');
        script.addEventListener('load', () => resolve(!!window.Razorpay));
        script.addEventListener('error', () => resolve(false));
        if (!existing) {
            script.src = SCRIPT;
            script.async = true;
            document.body.appendChild(script);
        }
    });
}

type State =
    | { step: 'ready' }
    | { step: 'paying' }
    | { step: 'checking' }
    | { step: 'done'; processing: boolean }
    | { step: 'error'; message: string };

export function WalletCheckout({ checkout, backHref }: { checkout: TopUpCheckout; backHref?: string }) {
    const [state, setState] = useState<State>(checkout.status === 'paid' ? { step: 'done', processing: false } : { step: 'ready' });

    const pay = useCallback(async () => {
        if (!checkout.razorpayOrderId) {
            setState({ step: 'error', message: 'This top-up could not be started. Go back and add money again.' });
            return;
        }
        setState({ step: 'paying' });
        if (!(await loadCheckout()) || !window.Razorpay) {
            setState({ step: 'error', message: 'Razorpay could not be loaded. Check your internet connection and try again.' });
            return;
        }
        const rzp = new window.Razorpay({
            key: checkout.keyId,
            amount: checkout.amountPaise,
            currency: checkout.currency,
            order_id: checkout.razorpayOrderId,
            name: 'Fonzkart',
            description: 'Partner wallet top-up',
            prefill: { name: checkout.partnerName ?? undefined, email: checkout.email ?? undefined, contact: checkout.phone ?? undefined },
            theme: { color: '#16a34a' },
            handler: async (response: RazorpayResponse) => {
                setState({ step: 'checking' });
                const result = await verifyTopUp(response);
                if (result.ok) setState({ step: 'done', processing: result.data?.status !== 'paid' });
                else setState({ step: 'error', message: result.error });
            },
            modal: { ondismiss: () => setState(s => (s.step === 'paying' ? { step: 'ready' } : s)) },
        });
        rzp.on('payment.failed', r => setState({
            step: 'error',
            message: `The payment did not go through${r.error?.description ? `: ${r.error.description}` : ''}. No money was added; you can try again.`,
        }));
        rzp.open();
    }, [checkout]);

    // Opened from the app to pay: start straight away, once (the button stays for a second try).
    const started = useRef(false);
    useEffect(() => {
        if (checkout.status === 'created' && !started.current) {
            started.current = true;
            void pay();
        }
    }, [checkout.status, pay]);

    const back = backHref ?? PARTNER_APP_WALLET_LINK;
    return (
        <div className="mx-auto max-w-md space-y-5 rounded-3xl border bg-card p-6 text-center shadow-sm">
            {checkout.testMode ? <p className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Razorpay test mode: no real money moves</p> : null}
            <div>
                <p className="text-sm text-muted-foreground">Add to the Fonzkart wallet of</p>
                <p className="text-lg font-bold">{checkout.partnerName ?? 'your partner account'}</p>
            </div>
            <p className="text-4xl font-black">{inr(checkout.amount)}</p>

            {state.step === 'done' ? (
                <div className="space-y-3">
                    <p className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary">
                        {state.processing
                            ? 'Payment received. Your wallet updates as soon as Razorpay confirms it (usually within a minute).'
                            : `${inr(checkout.amount)} was added to your wallet.`}
                    </p>
                    <a href={back} className="block rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Back to the wallet</a>
                </div>
            ) : checkout.status === 'failed' ? (
                <p className="text-sm text-muted-foreground">This top-up could not be started. Go back and add money again.</p>
            ) : (
                <div className="space-y-3">
                    {state.step === 'error' ? (
                        <p className="rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{state.message}</p>
                    ) : null}
                    <button type="button" onClick={() => void pay()} disabled={state.step === 'paying' || state.step === 'checking'}
                        className="w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-60">
                        {state.step === 'checking' ? 'Confirming the payment…' : state.step === 'paying' ? 'Opening Razorpay…' : `Pay ${inr(checkout.amount)}`}
                    </button>
                    <p className="text-xs text-muted-foreground">UPI, card or net banking on Razorpay&apos;s secure page. No fee.</p>
                    <a href={back} className="block text-sm font-semibold text-muted-foreground underline">Cancel and go back</a>
                </div>
            )}
        </div>
    );
}
