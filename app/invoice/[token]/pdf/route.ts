// An invoice's PDF (?copy=customer|partner), made by the backend and passed through, so the link stays on
// fonzkart.in. Public like the invoice page: the token is what counts.
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    if (!process.env.BACKEND_URL || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
        return new Response('Invoice not found', { status: 404 });
    }
    const copy = new URL(request.url).searchParams.get('copy') === 'partner' ? 'partner' : 'customer';
    const url = new URL(`/api/invoices/${encodeURIComponent(token)}/pdf`, process.env.BACKEND_URL);
    url.searchParams.set('copy', copy);
    let res: Response;
    try {
        res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    } catch {
        return new Response('The invoice could not be loaded. Please try again in a minute.', { status: 502 });
    }
    if (res.status === 404) return new Response('Invoice not found', { status: 404 });
    if (!res.ok) return new Response('The invoice could not be loaded. Please try again in a minute.', { status: 502 });
    const headers = new Headers({
        'Content-Type': 'application/pdf',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
    });
    const disposition = res.headers.get('Content-Disposition');
    if (disposition) headers.set('Content-Disposition', disposition);
    return new Response(await res.arrayBuffer(), { status: 200, headers });
}
