// Warms up `next dev` before the tests: the first visit to a page compiles it, which can take longer than a test
// should wait. Also checks the website really talks to the mock backend before any test runs.
import { BASE_URL, MOCK_URL } from './env';

const PAGES = ['/sell?category=smartphone', '/buy', '/orders', '/screen-guard'];

export default async function globalSetup() {
    const health = await fetch(`${MOCK_URL}/__mock/health`);
    if (!health.ok) throw new Error('The mock backend is not running');
    for (const path of PAGES) {
        const res = await fetch(`${BASE_URL}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(180_000) });
        if (res.status >= 500) throw new Error(`Warm-up of ${path} failed with ${res.status}`);
    }
    const calls = await (await fetch(`${MOCK_URL}/__mock/calls`)).json();
    if (!calls.some((c: { path: string }) => c.path === '/api/catalog/brands')) {
        throw new Error('The website did not ask the mock backend for brands: is BACKEND_URL pointed elsewhere?');
    }
}
