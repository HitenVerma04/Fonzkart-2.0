'use client';

// What pickup invoices print: the company's details (admins) and a partner's business details on the buyer's side
// (the partner, or an admin for them). Saved through the backend, which checks the role and the CIN / GSTIN format.
import { useState, useTransition } from 'react';
import { saveInvoiceIssuer, savePartnerBusiness } from '@/actions/invoice';
import { ISSUER_FIELDS, type InvoiceIssuer, type PartnerBusiness } from '@/lib/invoice';

const input = 'w-full rounded-xl border bg-background px-3 py-2 text-sm outline-none focus:border-primary';

function Status({ state }: { state: { ok: boolean; message: string } | null }) {
    if (!state) return null;
    return (
        <p className={`rounded-xl px-3 py-2 text-sm ${state.ok
            ? 'border border-primary/30 bg-primary/10 font-semibold text-primary'
            : 'border border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'}`}>
            {state.message}
        </p>
    );
}

export function IssuerForm({ issuer }: { issuer: InvoiceIssuer }) {
    const [values, setValues] = useState<InvoiceIssuer>(issuer);
    const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
    const [pending, start] = useTransition();

    const save = () => start(async () => {
        const result = await saveInvoiceIssuer(values);
        if (result.ok) {
            if (result.data) setValues(result.data);
            setState({ ok: true, message: 'Saved. New invoices use these details (invoices already issued keep theirs).' });
        } else {
            setState({ ok: false, message: result.error });
        }
    });

    return (
        <section className="space-y-4 rounded-3xl border bg-card p-6 shadow-sm">
            <div>
                <h2 className="text-lg font-bold">Company details</h2>
                <p className="text-sm text-muted-foreground">Printed at the top of every invoice. Blank lines are left off, so the CIN and GSTIN appear once you fill them in.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                {ISSUER_FIELDS.map(field => (
                    <label key={field.key} className={`space-y-1 ${field.long ? 'sm:col-span-2' : ''}`}>
                        <span className="text-sm font-semibold">{field.label}</span>
                        {field.long ? (
                            <textarea rows={2} className={input} value={values[field.key]} placeholder={field.hint}
                                onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))} />
                        ) : (
                            <input className={input} value={values[field.key]} placeholder={field.hint}
                                onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))} />
                        )}
                    </label>
                ))}
            </div>
            <Status state={state} />
            <button type="button" onClick={save} disabled={pending}
                className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground disabled:opacity-60">
                {pending ? 'Saving…' : 'Save company details'}
            </button>
        </section>
    );
}

export function PartnerBusinessForm({ business, forAdmin }: { business: PartnerBusiness; forAdmin: boolean }) {
    const [values, setValues] = useState({
        businessName: business.businessName, gstin: business.gstin, address: business.address, state: business.state,
    });
    const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
    const [pending, start] = useTransition();

    const save = () => start(async () => {
        const result = await savePartnerBusiness(values, forAdmin ? business.partnerId : undefined);
        if (result.ok) {
            if (result.data) {
                const d = result.data;
                setValues({ businessName: d.businessName, gstin: d.gstin, address: d.address, state: d.state });
            }
            setState({ ok: true, message: 'Saved. Invoices issued from now on show these details.' });
        } else {
            setState({ ok: false, message: result.error });
        }
    });

    const field = (key: keyof typeof values, label: string, hint: string, long = false) => (
        <label className={`space-y-1 ${long ? 'sm:col-span-2' : ''}`}>
            <span className="text-sm font-semibold">{label}</span>
            {long ? (
                <textarea rows={2} className={input} value={values[key]} placeholder={hint}
                    onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} />
            ) : (
                <input className={input} value={values[key]} placeholder={hint}
                    onChange={e => setValues(v => ({ ...v, [key]: e.target.value }))} />
            )}
        </label>
    );

    return (
        <section className="space-y-4 rounded-3xl border bg-card p-6 shadow-sm">
            <div>
                <h2 className="text-lg font-bold">{forAdmin ? `${business.accountName || 'Partner'}: business details` : 'Your business details'}</h2>
                <p className="text-sm text-muted-foreground">
                    The buyer&apos;s side of {forAdmin ? 'this partner’s' : 'your'} purchase invoices. Leave the business name blank to use the account name ({business.accountName || 'not set'}).
                </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                {field('businessName', 'Business name', business.accountName || 'Shop or company name')}
                {field('gstin', 'GSTIN', '15 characters, if registered')}
                {field('address', 'Business address', 'Shop or office address', true)}
                {field('state', 'State', 'Karnataka')}
            </div>
            <Status state={state} />
            <button type="button" onClick={save} disabled={pending}
                className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground disabled:opacity-60">
                {pending ? 'Saving…' : 'Save business details'}
            </button>
        </section>
    );
}
