// Ports and the test-only session secret shared by playwright.config.ts and the tests. Never a real secret: the
// website under test is started with AUTH_SECRET set to this value, so tests can sign their own session cookies.
export const WEB_PORT = Number(process.env.E2E_WEB_PORT || 3210);
export const MOCK_PORT = Number(process.env.E2E_MOCK_PORT || 4510);
export const BASE_URL = `http://localhost:${WEB_PORT}`;
export const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}`;
export const E2E_AUTH_SECRET = 'e2e-only-session-secret-not-used-anywhere-else';
