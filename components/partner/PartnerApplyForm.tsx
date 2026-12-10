'use client';

// Partner onboarding form on the website: a business applying (/become-a-partner, then the code from its email) or an
// admin onboarding a partner (/admin/partner-applications). Documents: the certificate of incorporation (required) and,
// for a business with GST, its GSTIN and GST certificate. Checked here first; the backend checks everything again.
import { useState } from 'react';
import { CheckCircle2, FileText, Loader2, Upload } from 'lucide-react';
import { applyAsPartner, onboardPartner, resendPartnerApplicationCode, verifyPartnerApplication } from '@/actions/partner-applications';

const box = 'w-full h-12 px-4 rounded-lg border bg-background focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all';
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,image/heic';

type Fields = { name: string; email: string; phone: string; businessName: string; gstin: string; address: string; cityId: string; pincodes: string; password: string; password2: string };

export default function PartnerApplyForm({ mode, cities, onDone }: {
    mode: 'apply' | 'onboard';
    cities: { id: string; name: string }[];
    /** Onboarding: called once the application is sent for approval. */
    onDone?: (email: string) => void;
}) {
    const applying = mode === 'apply';
    const [f, setF] = useState<Fields>({ name: '', email: '', phone: '', businessName: '', gstin: '', address: '', cityId: '', pincodes: '', password: '', password2: '' });
    const [incorporation, setIncorporation] = useState<File | null>(null);
    const [gstFile, setGstFile] = useState<File | null>(null);
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState<{ id: string; email: string } | null>(null);
    const [done, setDone] = useState(false);

    const set = (key: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setF(now => ({ ...now, [key]: key === 'gstin' ? e.target.value.toUpperCase() : e.target.value }));
    const phone = f.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    const badPin = f.pincodes.split(/[\s,]+/).find(p => p && !/^[1-9][0-9]{5}$/.test(p));
    const problems: Partial<Record<keyof Fields | 'incorporation', string>> = {
        name: f.name.trim().length < 2 ? 'Enter your full name.' : undefined,
        email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim()) ? undefined : 'Enter a valid email address.',
        phone: /^[6-9][0-9]{9}$/.test(phone) ? undefined : 'Enter a 10-digit mobile number.',
        businessName: f.businessName.trim().length < 2 ? 'Enter the business name as on the certificate of incorporation.' : undefined,
        gstin: f.gstin && !GSTIN.test(f.gstin.trim()) ? 'A GSTIN has 15 characters, like 29ABCDE1234F1Z5.' : undefined,
        cityId: f.cityId ? undefined : 'Choose the city you will work in.',
        pincodes: badPin ? `Pincodes have 6 digits: ${badPin} is not one.` : undefined,
        password: applying || f.password
            ? f.password.length < 8 ? 'Choose a password of at least 8 characters.' : f.password !== f.password2 ? 'The two passwords are not the same.' : undefined
            : undefined,
        incorporation: incorporation ? undefined : 'Attach the certificate of incorporation.',
    };
    const first = Object.values(problems).find(Boolean);
    const show = (key: keyof typeof problems) => (tried ? problems[key] : undefined);

    const pick = (setFile: (file: File | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        setError('');
        if (file && file.size > MAX_BYTES) {
            setError(`${file.name} is over 5 MB. Choose a smaller PDF or photo.`);
            e.target.value = '';
            return;
        }
        setFile(file);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setTried(true);
        setError('');
        if (first) return;
        const form = new FormData();
        form.set('name', f.name.trim());
        form.set('email', f.email.trim());
        form.set('phone', phone);
        form.set('businessName', f.businessName.trim());
        if (f.gstin.trim()) form.set('gstin', f.gstin.trim());
        if (f.address.trim()) form.set('address', f.address.trim());
        form.set('cityId', f.cityId);
        if (f.pincodes.trim()) form.set('pincodes', f.pincodes.trim());
        if (f.password) form.set('password', f.password);
        form.set('incorporation', incorporation!);
        if (gstFile) form.set('gstCertificate', gstFile);
        setBusy(true);
        try {
            if (applying) {
                const r = await applyAsPartner(form);
                if (r.success) setSent({ id: r.id, email: r.email });
                else setError(r.error);
            } else {
                const r = await onboardPartner(form);
                if (r.success) onDone?.(f.email.trim());
                else setError(r.error);
            }
        } finally {
            setBusy(false);
        }
    };

    if (done) {
        return (
            <div className="rounded-2xl border bg-card p-8 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-primary mx-auto" />
                <h2 className="text-xl font-bold">Application sent</h2>
                <p className="text-muted-foreground">
                    Thank you. We will email {sent?.email} when your partner account is approved, usually within two working days.
                    Then sign in to the Fonzkart Partner app with that email and the password you chose.
                </p>
            </div>
        );
    }
    if (sent) return <CodeStep id={sent.id} email={sent.email} onDone={() => setDone(true)} />;

    const field = (key: keyof Fields, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
        <div>
            <label className="block text-sm font-medium mb-1" htmlFor={`pa-${key}`}>{label}</label>
            <input id={`pa-${key}`} value={f[key]} onChange={set(key)} aria-invalid={!!show(key)}
                className={`${box} ${show(key) ? 'border-red-500' : ''}`} {...props} />
            {show(key) ? <p className="text-xs text-red-600 mt-1">{show(key)}</p> : hint ? <p className="text-xs text-muted-foreground mt-1">{hint}</p> : null}
        </div>
    );

    return (
        <form onSubmit={submit} noValidate className="space-y-8">
            <section className="space-y-4">
                <h2 className="text-lg font-bold">{applying ? 'You' : 'Contact person'}</h2>
                {field('name', 'Full name', { autoComplete: 'name' })}
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('email', 'Email', { type: 'email', autoComplete: 'email' }, applying ? 'We send a code here, and you sign in with it.' : 'The partner signs in with this email.')}
                    {field('phone', 'Mobile number', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '10 digits' })}
                </div>
            </section>

            <section className="space-y-4">
                <h2 className="text-lg font-bold">Business</h2>
                {field('businessName', 'Business name', {}, 'As on the certificate of incorporation.')}
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('gstin', 'GSTIN (if the business has GST)', { maxLength: 15, autoCapitalize: 'characters' })}
                    <div>
                        <label className="block text-sm font-medium mb-1" htmlFor="pa-cityId">City</label>
                        <select id="pa-cityId" value={f.cityId} onChange={set('cityId')} aria-invalid={!!show('cityId')}
                            className={`${box} ${show('cityId') ? 'border-red-500' : ''}`}>
                            <option value="">Choose a city</option>
                            {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        {show('cityId') ? <p className="text-xs text-red-600 mt-1">{show('cityId')}</p> : null}
                    </div>
                </div>
                {field('address', 'Business address', { autoComplete: 'street-address' })}
                {field('pincodes', 'Pincodes you want to serve (optional)', { placeholder: '560001, 560002' }, 'Separate them with commas. Fonzkart confirms them when approving.')}
            </section>

            <section className="space-y-4">
                <h2 className="text-lg font-bold">Documents</h2>
                <DocInput label="Certificate of incorporation" required file={incorporation} onChange={pick(setIncorporation)} error={show('incorporation')} />
                <DocInput label="GST certificate" file={gstFile} onChange={pick(setGstFile)}
                    hint={f.gstin ? 'Recommended, as you entered a GSTIN.' : 'Only if the business has GST.'} />
                <p className="text-xs text-muted-foreground">PDF or a clear photo, up to 5 MB each. Only the Fonzkart team reviewing the application can open them.</p>
            </section>

            <section className="space-y-4">
                <h2 className="text-lg font-bold">{applying ? 'Password' : 'First password (optional)'}</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('password', 'Password', { type: 'password', autoComplete: 'new-password' },
                        applying ? 'At least 8 characters. You sign in to the Partner app with it once approved.' : 'Leave empty and the partner chooses one with "Forgot password".')}
                    {applying || f.password ? field('password2', 'Password again', { type: 'password', autoComplete: 'new-password' }) : null}
                </div>
            </section>

            {tried && first ? <p className="text-sm text-red-600 font-medium" role="alert">{first}</p> : null}
            {error ? <p className="text-sm text-red-600 font-medium" role="alert">{error}</p> : null}
            <button type="submit" disabled={busy}
                className="w-full h-12 rounded-lg bg-primary text-primary-foreground font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                {applying ? 'Send application' : 'Send for approval'}
            </button>
            <p className="text-xs text-muted-foreground text-center">
                {applying
                    ? 'A Fonzkart Super Admin, Accountant or the Zonal Head of your city checks the documents and approves the application.'
                    : 'A Super Admin, an Accountant or the Zonal Head of the city approves it. The partner gets an email when it is approved.'}
            </p>
        </form>
    );
}

function DocInput({ label, required, file, onChange, error, hint }: {
    label: string;
    required?: boolean;
    file: File | null;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    error?: string;
    hint?: string;
}) {
    return (
        <label className={`flex items-center gap-4 rounded-xl border p-4 cursor-pointer hover:bg-muted/40 transition-colors ${error ? 'border-red-500' : ''}`}>
            {file ? <FileText className="w-6 h-6 text-primary shrink-0" /> : <Upload className="w-6 h-6 text-muted-foreground shrink-0" />}
            <span className="flex-1 min-w-0">
                <span className="block font-medium">{label}{required ? ' *' : ''}</span>
                <span className={`block text-xs truncate ${file ? 'text-primary' : 'text-muted-foreground'}`}>
                    {file ? file.name : error ?? hint ?? 'Choose a PDF or photo'}
                </span>
            </span>
            <span className="text-sm font-semibold text-primary">{file ? 'Change' : 'Attach'}</span>
            <input type="file" accept={ACCEPT} onChange={onChange} className="sr-only" />
        </label>
    );
}

function CodeStep({ id, email, onDone }: { id: string; email: string; onDone: () => void }) {
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
    const confirm = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        const r = await verifyPartnerApplication(id, code);
        setBusy(false);
        if (r.success) onDone();
        else setMessage({ error: true, text: r.error });
    };
    const resend = async () => {
        setMessage(null);
        const r = await resendPartnerApplicationCode(id);
        setMessage(r.success ? { error: false, text: `A new code is on its way to ${r.email}.` } : { error: true, text: r.error });
    };
    return (
        <form onSubmit={confirm} className="rounded-2xl border bg-card p-8 space-y-4">
            <h2 className="text-xl font-bold">Confirm your email</h2>
            <p className="text-muted-foreground">We sent a 6-digit code to {email}. Enter it to send your application for review.</p>
            <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric"
                autoComplete="one-time-code" placeholder="6-digit code" className={`${box} text-center text-2xl tracking-[0.4em] font-mono`} />
            {message ? <p className={`text-sm ${message.error ? 'text-red-600' : 'text-muted-foreground'}`} role="status">{message.text}</p> : null}
            <button type="submit" disabled={busy || code.length !== 6}
                className="w-full h-12 rounded-lg bg-primary text-primary-foreground font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : null}Confirm
            </button>
            <button type="button" onClick={resend} className="w-full text-sm font-semibold text-primary">Send a new code</button>
        </form>
    );
}
