import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import nodemailer from 'nodemailer';
import { createMissingMailbox, mailHttpStatus, requireMailbox } from '@/lib/mail-admin';

// Sends from a Fonzkart mailbox: only one the signed-in staff member may use (lib/mail-admin.ts). When the mail server
// refuses the mailbox's login because the mailbox is missing there, it is created with its saved password first.
export async function POST(req: NextRequest) {
  let account: { email: string; password: string } | null = null;
  try {
    const formData = await req.formData();
    const fromAccount = formData.get('fromAccount') as string;
    const to = formData.get('to') as string;
    const subject = formData.get('subject') as string;
    const text = formData.get('text') as string;

    if (!fromAccount || !to || !subject || !text) {
      return NextResponse.json({ message: 'Missing required fields' }, { status: 400 });
    }
    try {
      await requireMailbox(fromAccount);
    } catch (e) {
      const status = mailHttpStatus(e);
      return NextResponse.json({ message: status === 500 ? 'Internal error' : (e as Error).message }, { status });
    }

    const attachments = [];
    const files = formData.getAll('attachments') as File[];
    
    for (const file of files) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      attachments.push({
        filename: file.name,
        content: buffer,
        contentType: file.type
      });
    }

    account = await prisma.emailAccount.findUnique({ where: { email: fromAccount } });
    if (!account) return NextResponse.json({ message: 'Account not found' }, { status: 404 });

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || '89.116.27.217',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true', // false by default
      auth: {
        user: account.email,
        pass: account.password,
      },
      tls: {
        rejectUnauthorized: false
      }
    });

    const info = await transporter.sendMail({
      from: account.email,
      to,
      subject,
      text,
      attachments,
    });

    // Save to EmailMessage table for history
    try {
      console.log("Saving email to DB...", { messageId: info.messageId });
      await prisma.emailMessage.create({
        data: {
          messageId: info.messageId,
          from: account.email,
          to,
          subject,
          bodyText: text,
          isOutbound: true,
          receivedAt: new Date(),
        }
      });
      console.log("Email saved to DB successfully");
    } catch (dbErr: any) {
      console.error("Database save failed for sent email:", dbErr);
      return NextResponse.json({ 
        success: true, 
        messageId: info.messageId, 
        warning: 'Email sent but failed to save in history log', 
        error: dbErr.message 
      });
    }

    return NextResponse.json({ success: true, messageId: info.messageId });
  } catch (e: any) {
    console.error("SMTP Error:", e);
    // Login refused: a mailbox that is only on the email page is created on the mail server now. The message is not
    // sent again at once (the mail server takes a few seconds to load the new mailbox, and every refused login counts
    // towards its fail2ban block).
    if (e?.code === 'EAUTH' && account) {
      const repaired = await createMissingMailbox(account.email, account.password);
      if (repaired === 'created') {
        return NextResponse.json({
          message: `${account.email} was missing on the mail server, so its login was refused. It is now created there with the password saved here: wait a few seconds, then press Send again.`,
        }, { status: 409 });
      }
      if (repaired === 'exists') {
        return NextResponse.json({
          message: `${account.email}'s password on the mail server is different from the one saved here. Open Mailboxes and use Change password on it to set one password for both, then send again.`,
        }, { status: 500 });
      }
    }
    return NextResponse.json({ message: smtpProblem(e) }, { status: 500 });
  }
}

/** What went wrong, in words the email page can show (the raw nodemailer error is kept in the server log). */
function smtpProblem(e: any): string {
  const message = String(e?.message || '');
  const code = String(e?.code || '');
  if (['ECONNECTION', 'ESOCKET', 'ETIMEDOUT', 'EDNS'].includes(code) || /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EHOSTUNREACH/.test(message)) {
    return `Could not reach the mail server (${message}). The server is set by SMTP_HOST and SMTP_PORT in Coolify.`;
  }
  if (code === 'EAUTH') {
    return 'The mail server did not accept this mailbox\'s password: the mailbox may not exist on the mail server yet, or its password there is different.';
  }
  if (code === 'EENVELOPE') {
    return `The mail server refused an address: ${e?.response || message}`;
  }
  return message || 'The mail server gave an unknown error.';
}
