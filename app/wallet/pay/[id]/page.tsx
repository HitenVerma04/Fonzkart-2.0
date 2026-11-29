import type { Metadata } from 'next';
import { fetchTopUpCheckout } from '@/actions/wallet';
import { WalletCheckout } from '@/components/wallet/WalletCheckout';

// Paying a partner wallet top-up (opened by the Partner app, or the website's wallet page with ?from=admin). No
// sign-in needed: the top-up id names the top-up, and the backend only credits a payment Razorpay signed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Add money to your wallet · Fonzkart', robots: { index: false, follow: false } };

export default async function WalletPayPage({ params, searchParams }: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ from?: string }>;
}) {
    const [{ id }, { from }] = await Promise.all([params, searchParams]);
    const checkout = await fetchTopUpCheckout(id);
    return (
        <main className="min-h-[70vh] px-4 py-12">
            {checkout ? (
                <WalletCheckout checkout={checkout} backHref={from === 'admin' ? '/admin/wallet' : undefined} />
            ) : (
                <p className="mx-auto max-w-md rounded-2xl border bg-card p-6 text-center text-muted-foreground">
                    This top-up was not found. Go back to the wallet and add money again.
                </p>
            )}
        </main>
    );
}
