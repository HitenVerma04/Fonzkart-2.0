'use server';

import { getSession } from '@/lib/session';
import { prisma } from '@/lib/db';
import { execSSH } from '@/lib/ssh';
import { createMissingMailbox, mailboxAddress, mailserverCommand, mailserverSshHost, reachableMailboxes, requireMailAdmin, requireMailbox } from '@/lib/mail-admin';
import { revalidatePath } from 'next/cache';
import { describeAttachments, readAttachments, type AttachmentInfo } from '@/lib/mail-attachments';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';

/**
 * Syncs IMAP emails to the database for all or a specific account
 */
export async function syncImapEmails(targetAccount?: string) {
    // A server action anyone could call: one mailbox the caller may use, or all of them for administrators.
    if (targetAccount) await requireMailbox(targetAccount);
    else await requireMailAdmin();
    const accounts = await prisma.emailAccount.findMany({
        where: targetAccount ? { email: targetAccount } : {}
    });

    const results = [];

    for (const acc of accounts) {
        try {
            const imapHost = (!process.env.SMTP_HOST || process.env.SMTP_HOST === '10.0.5.2')
                ? '89.116.27.217'
                : process.env.SMTP_HOST;

            const client = new ImapFlow({
                host: imapHost,
                port: 143,
                secure: false,
                auth: { user: acc.email, pass: acc.password },
                tls: { rejectUnauthorized: false },
                logger: false
            });
            await client.connect();
            let lock = await client.getMailboxLock('INBOX');
            try {
                const mailbox = client.mailbox as any;
                if (mailbox && mailbox.exists > 0) {
                    const limit = 50; 
                    const seq = mailbox.exists > limit ? `${mailbox.exists - (limit - 1)}:*` : '1:*';
                    
                    for await (let msg of client.fetch(seq, { source: true, uid: true })) {
                        if (msg.source) {
                            const parsed = await simpleParser(msg.source);
                            const fromEmail = (parsed.from as any)?.value?.[0]?.address || (parsed.from as any)?.text || '';
                            const toEmail = (parsed.to as any)?.value?.[0]?.address || (parsed.to as any)?.text || acc.email;
                            const messageId = msg.uid.toString() + '-' + acc.email;

                            await prisma.emailMessage.upsert({
                                where: { messageId },
                                create: {
                                    messageId,
                                    from: fromEmail,
                                    to: toEmail,
                                    subject: parsed.subject || 'No Subject',
                                    bodyText: parsed.text || '',
                                    bodyHtml: typeof parsed.html === 'string' ? parsed.html : undefined,
                                    bodySnippet: (parsed.text || '').substring(0, 150),
                                    receivedAt: parsed.date || new Date(),
                                    isOutbound: false,
                                    status: 'received'
                                },
                                update: {}
                            });
                        }
                    }
                }
                results.push({ email: acc.email, status: 'success' });
            } finally {
                lock.release();
            }
            await client.logout();
        } catch (e: any) {
            console.error(`IMAP sync failed for ${acc.email}: ${e}`);
            // Login refused: a mailbox only on the email page is created on the mail server (not read again at once:
            // the server takes a few seconds to load it, and refused logins count towards its fail2ban block).
            const refused = e?.authenticationFailed || /auth/i.test(String(e?.message || '') + String(e?.responseText || ''));
            const repaired = refused ? await createMissingMailbox(acc.email, acc.password) : null;
            results.push({
                email: acc.email, status: 'failed',
                error: repaired === 'created'
                    ? 'it was missing on the mail server and is now created there. Check mail again in a few seconds.'
                    : repaired === 'exists'
                        ? 'its password on the mail server is different from the one saved here. Use Change password under Mailboxes.'
                        : e.message,
            });
        }
    }
    return results;
}

export async function fetchRoleBasedEmails(selectedAccount?: string, skipSync: boolean = false) {
    try {
        const session = await getSession();
        if (!session || !session.user) return { error: 'Unauthorized', emails: [] };

        const currentUser: any = await prisma.user.findUnique({
            where: { id: session.user.id },
            include: { managedCities: { include: { users: { where: { role: 'PARTNER' } } } } }
        });
        if (!currentUser) return { error: 'User not found in database', emails: [] };

        const role = currentUser.role;
        const isAdmin = role === 'SUPER_ADMIN' || role === 'ADMIN';

        // Fetch reachable accounts for this user
        let reachableEmails: string[] = [currentUser.email];
        
        if (role === 'ZONAL_HEAD') {
            const partnerIds = currentUser.managedCities.flatMap((c: any) => c.users.map((u: any) => u.id));
            const partners = await prisma.user.findMany({ where: { id: { in: partnerIds } }, select: { email: true } });
            const riders = await prisma.rider.findMany({ where: { partnerId: { in: partnerIds } }, select: { phone: true } });
            
            reachableEmails.push(...partners.map(p => p.email));
            reachableEmails.push(...riders.map(r => `${r.phone}@fonzkart.in`));
        } else if (role === 'PARTNER') {
            const riders = await prisma.rider.findMany({ where: { partnerId: currentUser.id }, select: { phone: true } });
            reachableEmails.push(...riders.map(r => `${r.phone}@fonzkart.in`));
        } else if (isAdmin) {
            const allAccounts = await prisma.emailAccount.findMany({ select: { email: true } });
            reachableEmails = allAccounts.map(a => a.email);
        }

        // Trigger sync only if requested and user has rights
        if (!skipSync && selectedAccount && (isAdmin || reachableEmails.includes(selectedAccount))) {
            await syncImapEmails(selectedAccount);
        }

        // Build where clause
        let whereClause: any = {};
        if (selectedAccount) {
            // Security check: is selectedAccount reachable?
            if (!reachableEmails.includes(selectedAccount) && !isAdmin) {
                 return { error: 'Access denied to this mailbox', emails: [] };
            }
            whereClause = {
                OR: [ { from: selectedAccount }, { to: selectedAccount } ]
            };
        } else if (!isAdmin) {
            // If No account selected and not admin, show all emails for reachable accounts
            whereClause = {
                OR: [
                    { from: { in: reachableEmails } },
                    { to: { in: reachableEmails } }
                ]
            };
        }

        const messages = await prisma.emailMessage.findMany({
            where: whereClause,
            orderBy: { receivedAt: 'desc' },
            take: 300 
        });

        const totalInDb = await prisma.emailMessage.count();
        const totalAccounts = reachableEmails.length;
        // The reachable addresses that are real mailboxes (a staff member's own address may be a Gmail address).
        const mailboxRows = await prisma.emailAccount.findMany({ where: { email: { in: reachableEmails } }, select: { email: true } });

        const allEmails = messages.map(msg => ({
            id: msg.id,
            subject: msg.subject || 'No Subject',
            fromEmail: msg.from,
            toEmail: msg.to,
            date: msg.receivedAt,
            text: msg.bodyText || '',
            snippet: msg.bodySnippet || '',
            isOutbound: msg.isOutbound,
            bodyHtml: msg.bodyHtml
        }));

        return { 
            emails: allEmails, 
            totalInDb, 
            totalAccounts,
            userRole: role,
            userEmail: currentUser.email,
            reachableEmails,
            mailboxes: mailboxRows.map(m => m.email).sort()
        };
    } catch (e: any) {
        return { error: e.message, emails: [], totalInDb: 0 };
    }
}

/**
 * For administrators: whether this server can send mail and create mailboxes, from its settings (no secrets, and no
 * test connection: the mail server's fail2ban blocks an address after a few refused logins or unknown recipients).
 * Null for everyone else.
 */
export async function fetchEmailSetup() {
    try {
        await requireMailAdmin();
    } catch {
        return null;
    }
    const host = (process.env.SMTP_HOST || '').trim();
    const port = (process.env.SMTP_PORT || '').trim();
    // Test stacks point mail at a closed local port (127.0.0.1:1) so they never email anyone.
    const closed = /^(127\.|0\.0\.0\.0$|localhost$|::1$)/i.test(host) || port === '1';
    return {
        sendingOff: closed,
        server: `${host || '89.116.27.217'}:${port || '587'}`,
        mailServerLinked: !!mailserverSshHost(),
        // The mailbox the website's own emails (sign-in codes, orders) are sent from: its password is also in Coolify.
        systemMailbox: (process.env.SMTP_USER || '').trim().toLowerCase() || null,
    };
}

/**
 * For administrators: creates on the mail server every mailbox of the email page that is missing there (added before
 * the website was linked to the mail server), each with its saved password. Mailboxes already on the server are left
 * as they are. Uses only the server link (SSH), never test logins, so the mail server's fail2ban is not involved.
 */
export async function createMissingMailboxesAction() {
    try {
        await requireMailAdmin();
        if (!mailserverSshHost()) return { error: 'This website is not linked to the mail server (MAILSERVER_SSH_HOST is not set).' };
        const accounts = await prisma.emailAccount.findMany({ select: { email: true, password: true }, orderBy: { email: 'asc' } });
        const created: string[] = [];
        const failed: string[] = [];
        let existing = 0;
        for (const a of accounts) {
            const result = await createMissingMailbox(a.email, a.password);
            if (result === 'created') created.push(a.email);
            else if (result === 'exists') existing++;
            else failed.push(a.email);
        }
        return { success: true, created, existing, failed };
    } catch (e: any) {
        return { error: e?.message || 'Could not check the mailboxes.' };
    }
}

/** The files attached to a received message (read from the mail server); [] when none or not readable. */
export async function fetchEmailAttachments(id: string): Promise<AttachmentInfo[]> {
    try {
        const files = await readAttachments(id);
        return files ? describeAttachments(files) : [];
    } catch (e) {
        console.warn('Could not read attachments:', e instanceof Error ? e.message : e);
        return [];
    }
}

export async function fetchEmailById(id: string) {
    const access = await reachableMailboxes(); // throws 'Unauthorized' without a session
    const message = typeof id === 'string' && id ? await prisma.emailMessage.findUnique({ where: { id } }) : null;
    // Only messages from or to a mailbox the caller may use (administrators: all).
    if (!message || (!access.all && !access.emails.includes(message.from) && !access.emails.includes(message.to))) return null;
    return message;
}

export async function deleteEmailAccountAction(email: string) {
    try {
        await requireMailAdmin(); // the role as stored now, not as remembered in the session cookie
        const mailbox = mailboxAddress(email);
        if (!mailbox) throw new Error('Invalid: Mailbox');
        email = mailbox;

        // 1. Delete from LOCAL DB
        const deleted = await prisma.emailAccount.delete({
            where: { email }
        }).catch(e => {
            console.error("Local DB Deletion failed:", e.message);
            return null;
        });

        if (!deleted) {
            throw new Error('Account not found in database.');
        }

        // 2. SSH into VPS and remove account from mailserver
        const host = mailserverSshHost();
        if (host) {
            try {
                await execSSH(host, mailserverCommand('del', email));
            } catch (e: any) {
                console.warn("VPS removal failed, continuing...", e.message);
            }
        }

        // 3. Clear associated messages
        await prisma.emailMessage.deleteMany({
            where: {
                OR: [ { from: email }, { to: email } ]
            }
        });

        revalidatePath('/admin/email');
        return { success: true };
    } catch (e: any) {
        return { error: e.message };
    }
}
