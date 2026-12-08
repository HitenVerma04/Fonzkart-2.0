import type { Metadata } from 'next';
import { Download, FileText, ShieldCheck } from 'lucide-react';
import { fetchInvoice } from '@/actions/invoice';
import { invoicePdfPath, type InvoiceCopy } from '@/lib/invoice';

// An invoice's page: where the emailed link and the QR code on the PDF lead. Shows that the invoice is genuine (number,
// date, device, price, the two sides and the payment) and downloads either copy. No sign-in: the token is unguessable
// and the seller's name is shortened here (the PDF has the details).
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Invoice · Fonzkart', robots: { index: false, follow: false } };

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const day = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
};

export default async function InvoicePage({ params, searchParams }: {
    params: Promise<{ token: string }>;
    searchParams: Promise<{ copy?: string }>;
}) {
    const [{ token }, { copy }] = await Promise.all([params, searchParams]);
    const invoice = await fetchInvoice(token);
    if (!invoice) {
        return (
            <main className="min-h-[70vh] px-4 py-16">
                <div className="mx-auto max-w-md space-y-3 rounded-3xl border bg-card p-8 text-center shadow-sm">
                    <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
                    <h1 className="text-xl font-black">Invoice not found</h1>
                    <p className="text-sm text-muted-foreground">
                        Check that the link is complete, or write to <a className="font-semibold text-primary underline" href="mailto:connect@fonzkart.in">connect@fonzkart.in</a> with your invoice number.
                    </p>
                </div>
            </main>
        );
    }

    const mine: InvoiceCopy = copy === 'partner' ? 'partner' : 'customer';
    const other: InvoiceCopy = mine === 'partner' ? 'customer' : 'partner';
    const copyName = (c: InvoiceCopy) => (c === 'partner' ? 'purchase invoice (partner copy)' : 'sale invoice (customer copy)');
    const rows: [string, string][] = [
        ['Invoice no.', invoice.number],
        ['Invoice date', invoice.issuedOn],
        // Our order count stays private: only the partner's copy shows the order number.
        ...(mine === 'partner' && invoice.orderNumber ? [['Order no.', invoice.orderRef ?? `#${invoice.orderNumber}`] as [string, string]] : []),
        ['Date of sale', day(invoice.saleDate)],
        ['Sold by', invoice.seller],
        ['Bought by', invoice.buyer],
        ['Payment', `${invoice.payment.method} · ${invoice.payment.status}${invoice.payment.paid && invoice.payment.paidOn ? ` on ${invoice.payment.paidOn}` : ''}`],
    ];

    return (
        <main className="min-h-[70vh] px-4 py-12">
            <div className="mx-auto max-w-lg space-y-6">
                <div className="overflow-hidden rounded-3xl border bg-card shadow-sm">
                    <div className="flex items-center gap-3 border-b bg-primary/10 px-6 py-4">
                        <ShieldCheck className="h-6 w-6 shrink-0 text-primary" />
                        <div>
                            <p className="font-bold text-primary">Genuine {invoice.tradeName} invoice</p>
                            <p className="text-xs text-muted-foreground">Issued through {invoice.tradeName}{invoice.issuer && invoice.issuer !== invoice.tradeName ? ` (${invoice.issuer})` : ''}</p>
                        </div>
                    </div>
                    <div className="space-y-5 p-6">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Pre-owned {invoice.category.toLowerCase() || 'device'}</p>
                            <h1 className="mt-1 text-2xl font-black leading-tight">{invoice.device}</h1>
                            <p className="mt-3 text-4xl font-black">{inr(invoice.amount)}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{invoice.amountWords}</p>
                        </div>
                        <dl className="divide-y rounded-2xl border text-sm">
                            {rows.map(([label, value]) => (
                                <div key={label} className="flex items-start justify-between gap-4 px-4 py-2.5">
                                    <dt className="text-muted-foreground">{label}</dt>
                                    <dd className={`text-right font-semibold ${label === 'Payment' ? (invoice.payment.paid ? 'text-primary' : 'text-amber-600 dark:text-amber-400') : ''}`}>{value}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="space-y-2">
                            <a href={invoicePdfPath(token, mine)} target="_blank" rel="noopener"
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">
                                <Download className="h-4 w-4" /> Download {copyName(mine)}
                            </a>
                            <a href={invoicePdfPath(token, other)} target="_blank" rel="noopener"
                                className="block text-center text-sm font-semibold text-muted-foreground underline">
                                Or the {copyName(other)}
                            </a>
                        </div>
                    </div>
                </div>
                <p className="px-2 text-center text-xs text-muted-foreground">
                    The seller sold this device to the buyer through {invoice.tradeName}. Both get the same invoice, with the same number, as their own copy.
                </p>
            </div>
        </main>
    );
}
