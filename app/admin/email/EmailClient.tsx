'use client';

// The staff email page: read and send mail from the Fonzkart mailboxes a staff member may use (lib/mail-admin.ts) and,
// for administrators, add or remove mailboxes. Phones get one column (the list, then the open message with a Back
// button); large screens show the list and the message side by side. Nothing here tests the mail server with logins
// or addresses: its fail2ban blocks an address after a few refusals, so new mail is fetched only for the one mailbox
// chosen, when asked.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
    createMissingMailboxesAction, deleteEmailAccountAction, fetchEmailAttachments, fetchEmailById, fetchEmailSetup, fetchRoleBasedEmails,
    syncImapEmails,
} from '@/actions/email-hub';
import type { AttachmentInfo } from '@/lib/mail-attachments';
import { PasswordInput } from '@/components/ui/PasswordInput';
import {
    ArrowLeft, CircleCheck, Inbox, KeyRound, LoaderCircle, Mail, MailPlus, Paperclip, PenLine, RefreshCw, Reply, Search, Send,
    Trash2, TriangleAlert, X,
} from 'lucide-react';

type Tab = 'inbox' | 'sent' | 'write' | 'mailboxes';
type Message = {
    id: string; subject: string; fromEmail: string; toEmail: string; date: string | Date;
    text: string; snippet: string; isOutbound: boolean; bodyHtml?: string | null;
};
type Notice = { ok: boolean; text: string } | null;
type Setup = Awaited<ReturnType<typeof fetchEmailSetup>>;
type Account = { email: string; createdAt: string };

const card = 'rounded-2xl border bg-card';
const field = 'h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:ring-4 focus:ring-primary/10';
const primaryBtn = 'inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-60';
const plainBtn = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl border bg-card px-3 text-sm font-semibold transition hover:bg-muted disabled:opacity-50';
const label = 'mb-1.5 block text-xs font-bold text-muted-foreground';
const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN'];

function shortDate(value: string | Date) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toDateString() === new Date().toDateString()
        ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
        : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function fileSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function fullDate(value: string | Date) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/** A mailbox that could not be read, in words: a refused login usually means it is not on the mail server. */
function readProblem(email: string, error: string) {
    if (/auth/i.test(error)) return `${email}: the mail server did not accept its password. The mailbox may not exist on the mail server yet, and mail sent to it bounces until it does.`;
    if (/ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EHOSTUNREACH/.test(error)) return `${email}: could not reach the mail server (${error}).`;
    return `${email}: ${error || 'could not be read.'}`;
}

export default function EmailClient({ role, userEmail }: { role: string; userEmail: string }) {
    const isAdmin = ADMIN_ROLES.includes(role);
    const [tab, setTab] = useState<Tab>('inbox');
    const [messages, setMessages] = useState<Message[]>([]);
    const [mailboxes, setMailboxes] = useState<string[]>([]);
    const [account, setAccount] = useState<string | null>(null); // null until the first load picks one; '' = all
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [notice, setNotice] = useState<Notice>(null);
    const [setup, setSetup] = useState<Setup>(null);
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState<Message | null>(null);
    // The open message's attachments: null while they are read from the mail server.
    const [received, setReceived] = useState<{ id: string; items: AttachmentInfo[] | null }>({ id: '', items: [] });

    // Writing
    const [from, setFrom] = useState('');
    const [draft, setDraft] = useState({ to: '', subject: '', text: '' });
    const [files, setFiles] = useState<File[]>([]);
    const [sending, setSending] = useState(false);

    // Mailboxes (administrators)
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [newName, setNewName] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [adding, setAdding] = useState(false);
    const [confirming, setConfirming] = useState<string | null>(null);
    const [changing, setChanging] = useState<string | null>(null); // the mailbox whose password form is open
    const [changePassword, setChangePassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);
    const [repairing, setRepairing] = useState(false);

    const load = async (which: string) => {
        setLoading(true);
        try {
            const result: any = await fetchRoleBasedEmails(which || undefined, true);
            if (result?.error) {
                setNotice({ ok: false, text: result.error });
                setMessages([]);
                return;
            }
            setMessages(result.emails ?? []);
            setMailboxes(result.mailboxes ?? []);
        } catch (e) {
            setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load mail.' });
        } finally {
            setLoading(false);
        }
    };

    // First visit: learn the mailboxes, then open the user's own one (or the only one), else all of them.
    useEffect(() => {
        void (async () => {
            const result: any = await fetchRoleBasedEmails(undefined, true).catch(() => null);
            const boxes: string[] = result?.mailboxes ?? [];
            setMailboxes(boxes);
            setAccount(boxes.includes(userEmail) ? userEmail : boxes.length === 1 ? boxes[0] : '');
            if (isAdmin) setSetup(await fetchEmailSetup().catch(() => null));
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (account === null) return;
        setOpen(null);
        void load(account);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [account]);

    const loadAccounts = async () => {
        const res = await fetch('/api/email/account').catch(() => null);
        const data = res && res.ok ? await res.json().catch(() => null) : null;
        setAccounts(data?.accounts ?? []);
    };

    useEffect(() => {
        if (tab === 'mailboxes' && isAdmin) void loadAccounts();
        if (tab === 'write' && !mailboxes.includes(from)) {
            setFrom(account && mailboxes.includes(account) ? account : mailboxes.includes(userEmail) ? userEmail : mailboxes[0] ?? '');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, mailboxes]);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        return messages
            .filter(m => (tab === 'sent' ? m.isOutbound : !m.isOutbound))
            .filter(m => !q || [m.subject, m.fromEmail, m.toEmail, m.snippet].some(v => (v || '').toLowerCase().includes(q)));
    }, [messages, tab, query]);
    const inboxCount = useMemo(() => messages.filter(m => !m.isOutbound).length, [messages]);

    const go = (next: Tab) => {
        setTab(next);
        setOpen(null);
        setConfirming(null);
        setChanging(null);
    };

    const checkNewMail = async () => {
        if (!account) return;
        setSyncing(true);
        setNotice(null);
        try {
            const results = await syncImapEmails(account);
            const failed = results.filter(r => r.status === 'failed');
            if (failed.length) setNotice({ ok: false, text: failed.map(r => readProblem(r.email, (r as { error?: string }).error ?? '')).join(' ') });
            await load(account);
        } catch (e) {
            setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not check for new mail.' });
        } finally {
            setSyncing(false);
        }
    };

    const openMessage = async (m: Message) => {
        setOpen(m);
        setReceived({ id: m.id, items: null });
        document.querySelector('main')?.scrollTo({ top: 0 });
        try {
            const full: any = await fetchEmailById(m.id);
            if (full) setOpen(o => (o && o.id === m.id ? { ...o, bodyHtml: full.bodyHtml, text: full.bodyText || o.text } : o));
        } catch {
            // The list already has the text.
        }
        // Received mail: its attachments are read from the mail server (messages are saved without them).
        const items = m.isOutbound ? [] : await fetchEmailAttachments(m.id).catch(() => []);
        setReceived(f => (f.id === m.id ? { id: m.id, items } : f));
    };

    const reply = (m: Message) => {
        const quoted = (m.text || m.snippet || '').split('\n').map(line => `> ${line}`).join('\n');
        setDraft({
            to: m.isOutbound ? m.toEmail : m.fromEmail,
            subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`,
            text: `\n\nOn ${fullDate(m.date)}, ${m.fromEmail} wrote:\n${quoted}`,
        });
        const own = m.isOutbound ? m.fromEmail : m.toEmail;
        if (mailboxes.includes(own)) setFrom(own);
        go('write');
    };

    const send = async (e: FormEvent) => {
        e.preventDefault();
        if (!from) return;
        setSending(true);
        setNotice(null);
        try {
            const body = new FormData();
            body.append('fromAccount', from);
            body.append('to', draft.to);
            body.append('subject', draft.subject);
            body.append('text', draft.text);
            files.forEach(f => body.append('attachments', f));
            const res = await fetch('/api/email/send', { method: 'POST', body });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                // 409: the mailbox was missing on the mail server and has just been created there; the draft is kept.
                setNotice({ ok: res.status === 409, text: data.message || `Could not send (error ${res.status}).` });
                return;
            }
            setNotice({ ok: true, text: data.warning ? `Sent to ${draft.to}, but it could not be saved under Sent.` : `Sent to ${draft.to}.` });
            setDraft({ to: '', subject: '', text: '' });
            setFiles([]);
            go('sent');
            void load(account ?? '');
        } catch {
            setNotice({ ok: false, text: 'Could not reach fonzkart.in. Check your internet connection.' });
        } finally {
            setSending(false);
        }
    };

    const addMailbox = async (e: FormEvent) => {
        e.preventDefault();
        setAdding(true);
        setNotice(null);
        try {
            const res = await fetch('/api/email/account', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: newName.trim(), password: newPassword }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setNotice({ ok: false, text: data.message || `Could not add the mailbox (error ${res.status}).` });
                return;
            }
            setNotice(data.vpsStatus === 'success'
                ? { ok: true, text: `${data.email} is ready: it can send and receive mail.` }
                : data.vpsStatus === 'exists'
                ? { ok: true, text: `${data.email} was already on the mail server: its password there is now the one you typed, and it works here.` }
                : { ok: false, text: `${data.email} is saved here but not created on the mail server (this website is not linked to it), so mail to it bounces with "address not found" until it is added there.` });
            setNewName('');
            setNewPassword('');
            await loadAccounts();
            void load(account ?? '');
        } catch {
            setNotice({ ok: false, text: 'Could not reach fonzkart.in. Check your internet connection.' });
        } finally {
            setAdding(false);
        }
    };

    const savePassword = async (e: FormEvent, email: string) => {
        e.preventDefault();
        setSavingPassword(true);
        setNotice(null);
        try {
            const res = await fetch('/api/email/account', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password: changePassword }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setNotice({ ok: false, text: data.message || `Could not change the password (error ${res.status}).` });
                return;
            }
            setNotice({
                ok: true,
                text: data.created
                    ? `${email} was missing on the mail server, so mail to it bounced. It is now created there with this password, and it can send and receive mail.`
                    : setup?.systemMailbox === email
                        ? `${email}'s password is changed. The website sends its own emails from this mailbox: put the new password in SMTP_PASSWORD in Coolify too, or sign-in codes and order emails stop.`
                        : `${email}'s password is changed. Use the new one in mail apps too.`,
            });
            setChanging(null);
            setChangePassword('');
        } catch {
            setNotice({ ok: false, text: 'Could not reach fonzkart.in. Check your internet connection.' });
        } finally {
            setSavingPassword(false);
        }
    };

    const createMissing = async () => {
        setRepairing(true);
        setNotice(null);
        try {
            const res = await createMissingMailboxesAction();
            if ('error' in res) {
                setNotice({ ok: false, text: res.error || 'Could not check the mailboxes.' });
                return;
            }
            const parts = [
                res.created.length ? `Created on the mail server: ${res.created.join(', ')}. They can send and receive mail in a few seconds.` : 'No mailbox was missing on the mail server.',
                res.existing ? `${res.existing} already there.` : '',
                res.failed.length ? `Could not create: ${res.failed.join(', ')}.` : '',
            ];
            setNotice({ ok: !res.failed.length, text: parts.filter(Boolean).join(' ') });
        } catch {
            setNotice({ ok: false, text: 'Could not reach fonzkart.in. Check your internet connection.' });
        } finally {
            setRepairing(false);
        }
    };

    const removeMailbox = async (email: string) => {
        setConfirming(null);
        setNotice(null);
        const res = await deleteEmailAccountAction(email).catch(() => ({ error: 'Could not reach fonzkart.in.' }));
        if ('success' in res && res.success) {
            setNotice({ ok: true, text: `${email} is removed, with its stored mail${setup && !setup.mailServerLinked ? ' (only here: the mail server was not changed)' : ''}.` });
            if (account === email) setAccount('');
            await loadAccounts();
            void load(account === email ? '' : account ?? '');
        } else {
            setNotice({ ok: false, text: ('error' in res && res.error) || `Could not remove ${email}.` });
        }
    };

    const tabs: { id: Tab; label: string; icon: typeof Inbox; count?: number }[] = [
        { id: 'inbox', label: 'Inbox', icon: Inbox, count: inboxCount },
        { id: 'sent', label: 'Sent', icon: Send },
        { id: 'write', label: 'Write', icon: PenLine },
        ...(isAdmin ? [{ id: 'mailboxes' as Tab, label: 'Mailboxes', icon: MailPlus }] : []),
    ];
    const reading = tab === 'inbox' || tab === 'sent';

    return (
        <div className="space-y-4">
            <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-2xl font-black sm:text-3xl">Email</h1>
                    <p className="text-sm text-muted-foreground">Read and send mail from your Fonzkart mailboxes.</p>
                </div>
                {reading && (mailboxes.length > 1 || isAdmin) ? (
                    <div className="flex w-full gap-2 sm:w-auto">
                        <select aria-label="Mailbox" className={`${field} min-w-0 sm:w-72`} value={account ?? ''} onChange={e => setAccount(e.target.value)}>
                            <option value="">All mailboxes</option>
                            {mailboxes.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                        <button type="button" className={`${plainBtn} h-11 shrink-0`} onClick={() => void checkNewMail()} disabled={!account || syncing}
                            title={account ? `Check ${account} for new mail` : 'Choose one mailbox to check it for new mail'}>
                            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                            <span className="hidden sm:inline">{syncing ? 'Checking…' : 'Check mail'}</span>
                        </button>
                    </div>
                ) : reading && account ? (
                    <button type="button" className={`${plainBtn} h-11`} onClick={() => void checkNewMail()} disabled={syncing}>
                        <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Checking…' : 'Check mail'}
                    </button>
                ) : null}
            </header>

            {setup?.sendingOff ? (
                <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                    <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <p className="min-w-0 break-words">
                        <b>Sending is off on this server.</b> Mail goes to {setup.server}, a closed address used by test copies of the site,
                        so nothing is sent (sign-in codes and order emails included). Set SMTP_HOST and SMTP_PORT to the mail server in
                        Coolify and redeploy.
                    </p>
                </div>
            ) : null}

            {notice ? (
                <div role="status" className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${notice.ok
                    ? 'border-primary/30 bg-primary/10 text-primary'
                    : 'border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'}`}>
                    {notice.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" /> : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
                    <p className="min-w-0 flex-1 break-words">{notice.text}</p>
                    <button type="button" aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100" onClick={() => setNotice(null)}><X className="h-4 w-4" /></button>
                </div>
            ) : null}

            {/* Phones: an even bar with the icon over the label, so all tabs fit beside the admin menu; wider: a row of pills. */}
            <nav aria-label="Email" className={`grid gap-1 rounded-2xl border bg-card p-1 sm:inline-flex ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'}`}>
                {tabs.map(t => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    return (
                        <button key={t.id} type="button" aria-current={active ? 'page' : undefined} onClick={() => go(t.id)}
                            className={`relative flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold transition sm:h-10 sm:flex-row sm:gap-2 sm:px-4 sm:text-sm ${active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="max-w-full truncate">{t.label}</span>
                            {t.count ? (
                                <span className={`absolute right-1 top-1 rounded-full px-1.5 text-[10px] leading-4 sm:static sm:text-xs ${active ? 'bg-primary-foreground/20' : 'bg-muted'}`}>{t.count}</span>
                            ) : null}
                        </button>
                    );
                })}
            </nav>

            {reading ? (
                <div className="grid gap-4 lg:h-[max(30rem,calc(100dvh-20rem))] lg:grid-cols-[minmax(18rem,24rem)_1fr]">
                    <section className={`${card} min-h-0 flex-col overflow-hidden ${open ? 'hidden lg:flex' : 'flex'}`}>
                        <div className="border-b p-3">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                <input type="search" aria-label={`Search ${tab}`} placeholder={tab === 'sent' ? 'Search sent mail' : 'Search the inbox'}
                                    className={`${field} pl-9`} value={query} onChange={e => setQuery(e.target.value)} />
                            </div>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {loading ? (
                                <div className="flex justify-center py-16"><LoaderCircle className="h-7 w-7 animate-spin text-primary" /></div>
                            ) : shown.length === 0 ? (
                                <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
                                    <Mail className="h-8 w-8 text-muted-foreground/50" />
                                    <p className="font-bold">{query ? 'Nothing matches' : tab === 'sent' ? 'Nothing sent yet' : 'No mail here yet'}</p>
                                    {!query && tab === 'inbox' && account ? <p className="max-w-xs text-sm text-muted-foreground">Use “Check mail” to fetch new mail for {account}.</p> : null}
                                </div>
                            ) : (
                                <ul className="divide-y">
                                    {shown.map(m => {
                                        const selected = open?.id === m.id;
                                        return (
                                            <li key={m.id}>
                                                <button type="button" onClick={() => void openMessage(m)}
                                                    className={`block w-full border-l-4 px-4 py-3 text-left transition ${selected ? 'border-primary bg-primary/5' : 'border-transparent hover:bg-muted/60'}`}>
                                                    <span className="flex items-baseline justify-between gap-3">
                                                        <span className="truncate text-sm font-bold">{m.isOutbound ? `To ${m.toEmail}` : m.fromEmail}</span>
                                                        <span className="shrink-0 text-xs text-muted-foreground">{shortDate(m.date)}</span>
                                                    </span>
                                                    <span className="block truncate text-sm font-semibold">{m.subject}</span>
                                                    <span className="line-clamp-1 text-xs text-muted-foreground">{m.snippet || m.text?.slice(0, 140) || 'No text'}</span>
                                                    {!account && mailboxes.length > 1 && !m.isOutbound
                                                        ? <span className="mt-1 block truncate text-[11px] font-semibold text-primary">to {m.toEmail}</span> : null}
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    </section>

                    <section className={`${card} min-h-0 flex-col overflow-hidden ${open ? 'flex' : 'hidden lg:flex'}`}>
                        {open ? (
                            <>
                                <div className="flex items-center gap-2 border-b p-3">
                                    <button type="button" className={`${plainBtn} lg:hidden`} onClick={() => setOpen(null)}><ArrowLeft className="h-4 w-4" /> Back</button>
                                    <div className="ml-auto flex gap-2">
                                        <button type="button" className={plainBtn} onClick={() => reply(open)}><Reply className="h-4 w-4" /> Reply</button>
                                        <button type="button" aria-label="Close" onClick={() => setOpen(null)}
                                            className="hidden h-10 items-center justify-center rounded-xl border bg-card px-3 transition hover:bg-muted lg:inline-flex"><X className="h-4 w-4" /></button>
                                    </div>
                                </div>
                                <article className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                                    <h2 className="break-words text-xl font-black leading-tight sm:text-2xl">{open.subject}</h2>
                                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                                        <dt className="text-muted-foreground">From</dt><dd className="min-w-0 break-all font-semibold">{open.fromEmail}</dd>
                                        <dt className="text-muted-foreground">To</dt><dd className="min-w-0 break-all">{open.toEmail}</dd>
                                        <dt className="text-muted-foreground">Date</dt><dd>{fullDate(open.date)}</dd>
                                    </dl>
                                    <div className="mt-5 border-t pt-5">
                                        {/* Email HTML comes from anyone who can send mail: it is shown in a sandboxed frame (no scripts, no forms,
                                            not this site's origin), so it can never act as the signed-in admin. Links open in a new tab. */}
                                        {open.bodyHtml
                                            ? <iframe title="Email content" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"
                                                srcDoc={`<base target="_blank">${open.bodyHtml}`} className="h-[65vh] w-full rounded-xl border-0 bg-white" />
                                            : <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{open.text || 'No text'}</p>}
                                    </div>
                                    {!open.isOutbound && received.id === open.id ? (
                                        received.items === null ? (
                                            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Looking for attachments…</p>
                                        ) : received.items.length ? (
                                            <div className="mt-5 border-t pt-4">
                                                <p className={label}>Attachments ({received.items.length})</p>
                                                <ul className="flex flex-wrap gap-2">
                                                    {received.items.map(f => (
                                                        <li key={f.index} className="min-w-0 max-w-full">
                                                            <a href={`/api/email/attachment?id=${encodeURIComponent(open.id)}&n=${f.index}`} target="_blank" rel="noopener noreferrer"
                                                                className="flex min-w-0 items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-sm font-semibold hover:bg-muted">
                                                                <Paperclip className="h-4 w-4 shrink-0" />
                                                                <span className="truncate">{f.filename}</span>
                                                                <span className="shrink-0 text-xs font-normal text-muted-foreground">{fileSize(f.size)}</span>
                                                            </a>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ) : null
                                    ) : null}
                                </article>
                            </>
                        ) : (
                            <div className="m-auto flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
                                <Mail className="h-8 w-8 opacity-50" />
                                Choose a message to read it.
                            </div>
                        )}
                    </section>
                </div>
            ) : null}

            {tab === 'write' ? (
                <form onSubmit={e => void send(e)} className={`${card} mx-auto max-w-2xl space-y-4 p-4 sm:p-6`}>
                    <h2 className="text-lg font-black">New message</h2>
                    {!mailboxes.length ? (
                        <p className="text-sm text-muted-foreground">
                            You don’t have a Fonzkart mailbox yet, so you can’t send from here. {isAdmin ? 'Add one under Mailboxes.' : 'Ask an administrator to add one for you.'}
                        </p>
                    ) : (
                        <>
                            <div>
                                <label className={label} htmlFor="mail-from">From</label>
                                <select id="mail-from" className={field} value={from} onChange={e => setFrom(e.target.value)}>
                                    {mailboxes.map(m => <option key={m} value={m}>{m}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className={label} htmlFor="mail-to">To</label>
                                <input id="mail-to" type="email" multiple required inputMode="email" autoComplete="email" placeholder="name@example.com"
                                    className={field} value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })} />
                                <p className="mt-1 text-xs text-muted-foreground">For several people, separate the addresses with commas.</p>
                            </div>
                            <div>
                                <label className={label} htmlFor="mail-subject">Subject</label>
                                <input id="mail-subject" required className={field} value={draft.subject} onChange={e => setDraft({ ...draft, subject: e.target.value })} />
                            </div>
                            <div>
                                <label className={label} htmlFor="mail-text">Message</label>
                                <textarea id="mail-text" required rows={10} value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })}
                                    className="min-h-[12rem] w-full rounded-xl border bg-background p-3 text-sm leading-relaxed outline-none focus:ring-4 focus:ring-primary/10" />
                            </div>
                            <div className="space-y-2">
                                <label className={`${plainBtn} cursor-pointer`}>
                                    <Paperclip className="h-4 w-4" /> Attach files
                                    <input type="file" multiple className="sr-only" onChange={e => { setFiles(f => [...f, ...Array.from(e.target.files ?? [])]); e.target.value = ''; }} />
                                </label>
                                {files.length ? (
                                    <ul className="flex flex-wrap gap-2">
                                        {files.map((f, i) => (
                                            <li key={`${f.name}-${i}`} className="flex max-w-full items-center gap-1.5 rounded-full border bg-muted/50 py-1 pl-3 pr-1 text-xs font-semibold">
                                                <span className="truncate">{f.name}</span>
                                                <button type="button" aria-label={`Remove ${f.name}`} className="rounded-full p-1 hover:bg-muted" onClick={() => setFiles(list => list.filter((_, j) => j !== i))}>
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : null}
                            </div>
                            <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                                <button type="button" className={`${plainBtn} h-11`} onClick={() => { setDraft({ to: '', subject: '', text: '' }); setFiles([]); go('inbox'); }}>Discard</button>
                                <button type="submit" className={primaryBtn} disabled={sending || !from}>
                                    {sending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    {sending ? 'Sending…' : 'Send'}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            ) : null}

            {tab === 'mailboxes' && isAdmin ? (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,24rem)_1fr]">
                    <form onSubmit={e => void addMailbox(e)} className={`${card} h-fit space-y-4 p-4 sm:p-6`}>
                        <h2 className="text-lg font-black">Add a mailbox</h2>
                        <div>
                            <label className={label} htmlFor="box-name">Address</label>
                            <div className="flex">
                                <input id="box-name" required autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="support"
                                    className={`${field} min-w-0 rounded-r-none`} value={newName} onChange={e => setNewName(e.target.value)} />
                                <span className="inline-flex h-11 shrink-0 items-center rounded-r-xl border border-l-0 bg-muted px-3 text-sm font-semibold text-muted-foreground">@fonzkart.in</span>
                            </div>
                        </div>
                        <div>
                            <label className={label} htmlFor="box-password">Password</label>
                            <PasswordInput id="box-password" required minLength={8} autoComplete="new-password"
                                className={field} value={newPassword} onChange={e => setNewPassword(e.target.value)} />
                            <p className="mt-1 text-xs text-muted-foreground">At least 8 characters. It signs in to this mailbox here and in mail apps.</p>
                        </div>
                        {setup && !setup.mailServerLinked ? (
                            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                                This website is not linked to the mail server (MAILSERVER_SSH_HOST is not set), so a mailbox added here is saved but
                                not created on the mail server. Mail to it bounces with “address not found” until it is added there too.
                            </p>
                        ) : null}
                        <button type="submit" className={`${primaryBtn} w-full`} disabled={adding}>
                            {adding ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MailPlus className="h-4 w-4" />}
                            {adding ? 'Adding…' : 'Add mailbox'}
                        </button>
                    </form>

                    <section className={`${card} p-4 sm:p-6`}>
                        <div className="mb-2 flex items-baseline justify-between gap-3">
                            <h2 className="text-lg font-black">Mailboxes</h2>
                            <span className="text-sm text-muted-foreground">{accounts.length}</span>
                        </div>
                        {setup?.mailServerLinked && accounts.length ? (
                            <div className="mb-2 flex flex-col gap-2 rounded-xl border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-xs text-muted-foreground">
                                    Mailboxes added here before the website was linked to the mail server may be missing there, so their mail bounces.
                                </p>
                                <button type="button" className={`${plainBtn} shrink-0`} disabled={repairing} onClick={() => void createMissing()}>
                                    {repairing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                                    {repairing ? 'Checking…' : 'Create missing ones'}
                                </button>
                            </div>
                        ) : null}
                        {accounts.length === 0 ? <p className="py-6 text-sm text-muted-foreground">No mailboxes yet.</p> : (
                            <ul className="divide-y">
                                {accounts.map(a => (
                                    <li key={a.email} className="py-3">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="break-all font-semibold">{a.email}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    Added {fullDate(a.createdAt)}{setup?.systemMailbox === a.email ? ' · sends the website’s own emails' : ''}
                                                </p>
                                            </div>
                                            {confirming === a.email ? (
                                                <div className="flex shrink-0 items-center gap-2">
                                                    <span className="text-xs font-semibold text-red-700 dark:text-red-300">Delete it and its mail?</span>
                                                    <button type="button" className="h-10 rounded-xl bg-red-600 px-3 text-sm font-bold text-white hover:bg-red-700" onClick={() => void removeMailbox(a.email)}>Delete</button>
                                                    <button type="button" className={plainBtn} onClick={() => setConfirming(null)}>Keep</button>
                                                </div>
                                            ) : (
                                                <div className="flex shrink-0 gap-2">
                                                    <button type="button" className={plainBtn} aria-expanded={changing === a.email}
                                                        onClick={() => { setChanging(changing === a.email ? null : a.email); setChangePassword(''); setConfirming(null); }}>
                                                        <KeyRound className="h-4 w-4" /> <span className="hidden sm:inline">Change password</span><span className="sm:hidden">Password</span>
                                                    </button>
                                                    <button type="button" aria-label={`Delete ${a.email}`} className={`${plainBtn} text-red-600`} onClick={() => { setConfirming(a.email); setChanging(null); }}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        {changing === a.email ? (
                                            <form onSubmit={e => void savePassword(e, a.email)} className="mt-3 space-y-2 rounded-xl border bg-muted/30 p-3">
                                                <label className={label} htmlFor={`pw-${a.email}`}>New password for {a.email}</label>
                                                <div className="space-y-2">
                                                    <PasswordInput id={`pw-${a.email}`} required minLength={8} autoComplete="new-password" autoFocus
                                                        className={field} value={changePassword} onChange={e => setChangePassword(e.target.value)} />
                                                    <div className="flex gap-2">
                                                        <button type="submit" className={`${primaryBtn} flex-1 sm:flex-none`} disabled={savingPassword}>
                                                            {savingPassword ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} Save
                                                        </button>
                                                        <button type="button" className={`${plainBtn} h-11`} onClick={() => { setChanging(null); setChangePassword(''); }}>Cancel</button>
                                                    </div>
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                    At least 8 characters. It changes on the mail server too, so mail apps signed in to this mailbox need the new one.
                                                    {setup?.systemMailbox === a.email ? ' The website sends its own emails from this mailbox: also put the new password in SMTP_PASSWORD in Coolify.' : ''}
                                                </p>
                                            </form>
                                        ) : null}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            ) : null}
        </div>
    );
}
