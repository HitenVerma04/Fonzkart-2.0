import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { execSSH } from '@/lib/ssh';
import { mailHttpStatus, mailboxAddress, mailserverCommand, mailserverSshHost, requireMailAdmin } from '@/lib/mail-admin';

// Mailbox accounts of the email system: administrators only (lib/mail-admin.ts). The mail server itself is changed
// only when MAILSERVER_SSH_HOST is set; otherwise the account is kept in the database and vpsStatus says 'skipped'.

function denied(e: unknown) {
  const status = mailHttpStatus(e);
  return NextResponse.json({ message: status === 500 ? 'Internal error' : (e as Error).message }, { status });
}

/**
 * Makes sure the mailbox is on the mail server with this password: a new password when it is there, created when it
 * is not (a mailbox added on this page before the website was linked to the mail server). Throws the mail server's
 * answer when it does neither.
 */
async function setOnMailServer(host: string, email: string, password: string): Promise<'created' | 'updated'> {
  try {
    await execSSH(host, mailserverCommand('update', email, password));
    return 'updated';
  } catch (updateError) {
    try {
      await execSSH(host, mailserverCommand('add', email, password));
      return 'created';
    } catch {
      throw updateError;
    }
  }
}

export async function GET() {
  try {
    await requireMailAdmin();
    const accounts = await prisma.emailAccount.findMany({
      select: { email: true, createdAt: true },
      orderBy: { createdAt: 'desc' }
    });
    return NextResponse.json({ accounts });
  } catch (e) {
    return denied(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireMailAdmin();
    const body = await req.json().catch(() => ({}));
    const email = mailboxAddress(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!body?.email || !password) {
      return NextResponse.json({ message: 'Email and password required' }, { status: 400 });
    }
    if (!email) {
      return NextResponse.json({ message: 'Invalid: Mailbox must be name@fonzkart.in' }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ message: 'The password needs at least 8 characters.' }, { status: 400 });
    }

    // 1. The mail server first (production only): created, or, when it is already there (made by hand, or left over),
    //    given this password, so the mail server and this page agree. Nothing is saved here if the server refuses.
    let vpsStatus = 'skipped';
    const host = mailserverSshHost();
    if (host) {
      try {
        vpsStatus = (await setOnMailServer(host, email, password)) === 'created' ? 'success' : 'exists';
      } catch (e) {
        console.warn('Mail server account creation failed:', e instanceof Error ? e.message : e);
        return NextResponse.json({ message: `The mail server refused to create ${email}, so nothing was changed.` }, { status: 502 });
      }
    }

    // 2. This page's copy (a mailbox already on the page gets the new password).
    await prisma.emailAccount.upsert({ where: { email }, create: { email, password }, update: { password } });

    return NextResponse.json({ success: true, email, vpsStatus });
  } catch (e) {
    return denied(e);
  }
}

/**
 * A new password for a mailbox: changed on the mail server first, then here, so the two never disagree (the email
 * page reads and sends with the password stored here). Needs the link to the mail server (MAILSERVER_SSH_HOST).
 */
export async function PATCH(req: NextRequest) {
  try {
    await requireMailAdmin();
    const body = await req.json().catch(() => ({}));
    const email = mailboxAddress(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email) return NextResponse.json({ message: 'Invalid: Mailbox must be name@fonzkart.in' }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ message: 'The new password needs at least 8 characters.' }, { status: 400 });

    const account = await prisma.emailAccount.findUnique({ where: { email } });
    if (!account) return NextResponse.json({ message: `${email} is not on the email page.` }, { status: 404 });

    const host = mailserverSshHost();
    if (!host) {
      return NextResponse.json({ message: 'This website is not linked to the mail server (MAILSERVER_SSH_HOST), so passwords can only be changed on the mail server.' }, { status: 409 });
    }
    let result: 'created' | 'updated';
    try {
      result = await setOnMailServer(host, email, password);
    } catch (e) {
      console.warn('Mail server password change failed:', e instanceof Error ? e.message : e);
      return NextResponse.json({ message: `The mail server did not change ${email}'s password, so nothing was changed.` }, { status: 502 });
    }
    await prisma.emailAccount.update({ where: { email }, data: { password } });
    // created: it was only on this page (added before the website was linked to the mail server) and is now real.
    return NextResponse.json({ success: true, email, created: result === 'created' });
  } catch (e) {
    return denied(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireMailAdmin();
    const { searchParams } = new URL(req.url);
    const email = mailboxAddress(searchParams.get('email'));

    if (!email) {
      return NextResponse.json({ message: 'Email query parameter required (name@fonzkart.in)' }, { status: 400 });
    }

    // 1. Delete from LOCAL DB
    const deleted = await prisma.emailAccount.delete({ where: { email } }).catch(() => null);
    if (!deleted) {
      return NextResponse.json({ message: 'Account not found in local database. It may have already been removed.' }, { status: 404 });
    }

    // 2. Remove the account from the mail server
    let vpsStatus = 'skipped';
    const host = mailserverSshHost();
    if (host) {
      try {
        await execSSH(host, mailserverCommand('del', email));
        vpsStatus = 'success';
      } catch (e) {
        console.warn('Mail server account removal failed; continued with local purge:', e instanceof Error ? e.message : e);
        vpsStatus = 'failed';
      }
    }

    // 3. Clear associated messages
    const msgStats = await prisma.emailMessage.deleteMany({
      where: { OR: [{ from: email }, { to: email }] }
    });

    return NextResponse.json({
      success: true,
      message: `Account ${email} purged.`,
      vpsStatus,
      messagesCleared: msgStats.count
    });
  } catch (e) {
    return denied(e);
  }
}
