import { NextRequest, NextResponse } from 'next/server';
import { mailHttpStatus } from '@/lib/mail-admin';
import { readAttachments } from '@/lib/mail-attachments';

// One file attached to a received email: GET ?id=<message id>&n=<index>. Only for someone who may read that mailbox
// (lib/mail-attachments.ts). Files come from anyone who can send mail, so they are never served as a page of this
// site: PDFs and plain pictures open in the browser, everything else is downloaded, and nothing may run scripts.

const SHOWN_IN_BROWSER = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp']);

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  const index = Number(req.nextUrl.searchParams.get('n'));
  if (!id || !Number.isInteger(index) || index < 0) {
    return NextResponse.json({ message: 'Invalid: attachment' }, { status: 400 });
  }
  try {
    const files = await readAttachments(id);
    if (!files) return NextResponse.json({ message: 'Forbidden: Not your mailbox' }, { status: 403 });
    const file = files[index];
    if (!file) return NextResponse.json({ message: 'Attachment not found' }, { status: 404 });

    const type = (file.contentType || '').toLowerCase();
    const inline = SHOWN_IN_BROWSER.has(type);
    const name = (file.filename || `attachment-${index + 1}`).replace(/[\r\n"\\]/g, '_');
    const headers: Record<string, string> = {
      'Content-Type': inline ? type : 'application/octet-stream',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Content-Length': String(file.content.length),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    };
    // Pictures and downloads may not run anything; Chrome's PDF viewer does not open under a sandbox policy.
    if (type !== 'application/pdf') headers['Content-Security-Policy'] = "sandbox; default-src 'none'; img-src 'self' data:";
    return new NextResponse(new Uint8Array(file.content), { headers });
  } catch (e) {
    const status = mailHttpStatus(e);
    if (status === 500) console.warn('Could not read the attachment:', e instanceof Error ? e.message : e);
    return NextResponse.json({ message: status === 500 ? 'Could not read the attachment from the mail server.' : (e as Error).message }, { status });
  }
}
