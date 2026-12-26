import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, defineConfig, devices } from '@playwright/test';
import { BASE_URL, E2E_AUTH_SECRET, MOCK_PORT, MOCK_URL, WEB_PORT } from './e2e/support/env';

/**
 * The browser: Playwright's own Chromium (`npx playwright install chromium`). Windows Smart App Control blocks that
 * unsigned build on some machines (spawn fails with UNKNOWN); there the installed Google Chrome is used instead.
 * E2E_BROWSER_CHANNEL overrides both (e.g. "chrome", "msedge", or "chromium" to force the bundled one).
 */
function browserChannel(): string | undefined {
    if (process.env.E2E_BROWSER_CHANNEL) return process.env.E2E_BROWSER_CHANNEL === 'chromium' ? undefined : process.env.E2E_BROWSER_CHANNEL;
    if (process.platform !== 'win32') return undefined;
    const probe = spawnSync(chromium.executablePath(), ['--headless', '--version'], { timeout: 3000 });
    const code = (probe.error as NodeJS.ErrnoException | undefined)?.code;
    return code === 'UNKNOWN' || code === 'EACCES' || code === 'EPERM' ? 'chrome' : undefined;
}
const channel = browserChannel();

// `next dev` writes AGENTS.md at the root; remember whether it was there before, so global-teardown can remove it.
process.env.E2E_AGENTS_MD_EXISTED ??= existsSync(join(__dirname, 'AGENTS.md')) ? '1' : '0';

// End-to-end tests of the website (see e2e/README.md). Playwright starts two local servers and never reaches the live
// site or API: the mock backend (e2e/mock-backend, answers from e2e/fixtures) and `next dev` pointed at it.
const API_PARTS = ['CATALOG', 'ORDERS', 'CONTENT', 'UPLOADS', 'AUTH', 'STAFF'];

const websiteEnv: Record<string, string> = {
    ...(process.env as Record<string, string>),
    NODE_ENV: 'development',
    NEXT_TELEMETRY_DISABLED: '1',
    // Every part of the website goes to the mock backend (lib/backend.ts → usesApi), never to Prisma.
    BACKEND_URL: MOCK_URL,
    ...Object.fromEntries(API_PARTS.map(part => [`USE_API_${part}`, '1'])),
    AUTH_SECRET: E2E_AUTH_SECRET,
    // Dead ends, so nothing can reach a real database or mail server even if a code path skips the backend.
    DATABASE_URL: 'postgresql://e2e:e2e@127.0.0.1:9/e2e_unreachable',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: '9',
    SMTP_USER: '',
    SMTP_PASSWORD: '',
    SMTP_PASS: '',
    NEXT_PUBLIC_SUPABASE_URL: '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
};

export default defineConfig({
    testDir: './e2e',
    outputDir: './e2e/.results',
    globalSetup: './e2e/support/global-setup.ts',
    globalTeardown: './e2e/support/global-teardown.ts',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    // `next dev` compiles each page on first visit; a few workers keep it from timing out on a cold start.
    workers: process.env.CI ? 2 : 3,
    timeout: 90_000,
    expect: { timeout: 15_000 },
    reporter: [['list'], ['html', { outputFolder: 'e2e/.report', open: 'never' }]],
    use: {
        baseURL: BASE_URL,
        // The slots and express pickup depend on the hour in India; tests fix the clock where it matters.
        timezoneId: 'Asia/Kolkata',
        locale: 'en-IN',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        navigationTimeout: 60_000,
        actionTimeout: 20_000,
    },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 }, channel } },
        { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
    ],
    webServer: [
        {
            command: 'node e2e/mock-backend/server.cjs',
            url: `${MOCK_URL}/__mock/health`,
            env: { ...(process.env as Record<string, string>), MOCK_PORT: String(MOCK_PORT) },
            reuseExistingServer: false,
            stdout: 'pipe',
            timeout: 30_000,
        },
        {
            command: `npx next dev --port ${WEB_PORT}`,
            url: `${BASE_URL}/api/festive`,
            env: websiteEnv,
            // Never reuse a server already on this port: it might not be pointed at the mock backend.
            reuseExistingServer: false,
            stdout: 'pipe',
            timeout: 240_000,
        },
    ],
});
