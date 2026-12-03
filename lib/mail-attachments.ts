import { ImapFlow } from 'imapflow';
import { simpleParser, type Attachment } from 'mailparser';
import { prisma } from '@/lib/db';
import { reachableMailboxes } from '@/lib/mail-admin';

// The attachments of a received email (actions/email-hub.ts, app/api/email/attachment). Messages are saved without
// their files, so they are read from the mail server when a message is opened: the saved messageId of a message
// fetched over IMAP is "<uid>-<mailbox>", which names the mailbox and the message in its INBOX. Only someone who may
// use that mailbox (lib/mail-admin.ts) gets them.

export type AttachmentInfo = { index: number; filename: string; contentType: string; size: number };

const imapHost = () => (!process.env.SMTP_HOST || process.env.SMTP_HOST === '10.0.5.2') ? '89.116.27.217' : process.env.SMTP_HOST;

/** The files of a message the caller may read; null when it is not theirs, [] when it has none (or was sent from here). */
export async function readAttachments(id: unknown): Promise<Attachment[] | null> {
    const access = await reachableMailboxes(); // throws 'Unauthorized' without a session
    const message = typeof id === 'string' && id ? await prisma.emailMessage.findUnique({ where: { id } }) : null;
    if (!message || (!access.all && !access.emails.includes(message.from) && !access.emails.includes(message.to))) return null;
    const where = /^(\d+)-([^\s@]+@fonzkart\.in)$/i.exec(message.messageId ?? '');
    if (message.isOutbound || !where) return [];
    const [, uid, mailbox] = where;
    if (!access.all && !access.emails.includes(mailbox)) return null;
    const account = await prisma.emailAccount.findUnique({ where: { email: mailbox } });
    if (!account) return [];

    const client = new ImapFlow({
        host: imapHost(), port: 143, secure: false,
        auth: { user: account.email, pass: account.password },
        tls: { rejectUnauthorized: false }, logger: false,
    });
    await client.connect();
    try {
        const lock = await client.getMailboxLock('INBOX');
        try {
            const fetched = await client.fetchOne(uid, { source: true }, { uid: true });
            if (!fetched || !fetched.source) return [];
            // Files sent with the message; pictures placed inside the text ("related") are part of the text.
            return (await simpleParser(fetched.source)).attachments.filter(a => !a.related);
        } finally {
            lock.release();
        }
    } finally {
        await client.logout().catch(() => undefined);
    }
}

export const describeAttachments = (files: Attachment[]): AttachmentInfo[] =>
    files.map((a, index) => ({
        index,
        filename: a.filename || `attachment-${index + 1}`,
        contentType: a.contentType || 'application/octet-stream',
        size: a.size ?? a.content.length,
    }));
