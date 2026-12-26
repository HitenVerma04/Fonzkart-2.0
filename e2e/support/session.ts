// Signs a session cookie the way lib/session.ts does (HS256 JWT with { user, expires }), with the e2e-only secret,
// so a test can be "signed in" without any sign-in call.
import { createHmac } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';
import { BASE_URL, E2E_AUTH_SECRET } from './env';

export type TestUser = { id: string; email: string; name: string; role?: string };

const b64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

export function sessionToken(user: TestUser): string {
    const now = Math.floor(Date.now() / 1000);
    const header = b64url(JSON.stringify({ alg: 'HS256' }));
    const payload = b64url(JSON.stringify({
        user: { role: 'USER', ...user },
        expires: new Date((now + 7 * 24 * 3600) * 1000).toISOString(),
        iat: now,
        exp: now + 7 * 24 * 3600,
    }));
    const signature = createHmac('sha256', E2E_AUTH_SECRET).update(`${header}.${payload}`).digest('base64url');
    return `${header}.${payload}.${signature}`;
}

export async function signIn(context: BrowserContext, user: TestUser) {
    await context.addCookies([{ name: 'session', value: sessionToken(user), url: BASE_URL, httpOnly: true, sameSite: 'Lax' }]);
}
