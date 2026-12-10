// A partner application's document (certificate of incorporation, GST certificate) behind a signed link that the
// backend gave a reviewer; the link works for 10 minutes. The website passes the request on to the backend, which keeps
// the documents in a private folder.
export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
    const { token } = await context.params;
    if (!process.env.BACKEND_URL || !/^[A-Za-z0-9_.-]+$/.test(token)) {
        return new Response('Not found', { status: 404 });
    }
    const res = await fetch(new URL(`/api/partner-documents/${token}`, process.env.BACKEND_URL), {
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok || !res.body) return new Response('This link has expired. Open the document again from the application.', { status: 404 });
    return new Response(res.body, {
        headers: {
            'Content-Type': res.headers.get('content-type') || 'application/octet-stream',
            'Content-Disposition': res.headers.get('content-disposition') || 'inline',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}
