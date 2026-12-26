// The Playwright `test` every spec uses. It adds:
//  - a network guard on every page: requests to the local website go through; the browser-side calls to outside
//    services are stubbed from e2e/fixtures (OpenStreetMap reverse geocoding) or blocked (Google tag, map tiles,
//    remote images). Anything aimed at fonzkart.in fails the test.
//  - `customer`: a signed-in test user of its own (unique per test and project), so the mock backend keeps its
//    orders apart from every other test running in parallel.
import { test as base, expect } from '@playwright/test';
import nominatim from '../fixtures/nominatim-reverse.json';
import { resetUser } from './mock';
import { signIn, type TestUser } from './session';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

type Fixtures = {
    networkGuard: { blocked: string[] };
    customer: TestUser;
};

export const test = base.extend<Fixtures>({
    networkGuard: [async ({ context }, use) => {
        const blocked: string[] = [];
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (LOCAL_HOSTS.has(url.hostname)) {
                // The festive theme is asked for by the browser on every page; answer it here (no animation to wait for).
                if (url.pathname === '/api/festive') return route.fulfill({ json: { theme: 'none' } });
                return route.continue();
            }
            if (url.hostname === 'nominatim.openstreetmap.org') return route.fulfill({ json: nominatim });
            blocked.push(url.href);
            return route.abort('blockedbyclient');
        });
        await use({ blocked });
        const live = blocked.filter(href => /(^|\.)fonzkart\.in\b/.test(new URL(href).hostname));
        expect(live, 'the browser must never call the live site or API').toEqual([]);
    }, { auto: true }],

    customer: async ({ context }, use, testInfo) => {
        const slug = `${testInfo.project.name}-${testInfo.testId}-${testInfo.retry}`.replace(/[^a-z0-9-]/gi, '');
        const user: TestUser = { id: `e2e-${slug}`, email: `e2e-${slug}@example.test`, name: 'Asha Tester' };
        await resetUser(user.id);
        await signIn(context, user);
        await use(user);
        await resetUser(user.id);
    },
});

export { expect };
