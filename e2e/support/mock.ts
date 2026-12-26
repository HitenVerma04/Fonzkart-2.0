// Talking to the mock backend (e2e/mock-backend/server.cjs) from a test: load orders for a user, make the next booking
// fail, and read back what the website sent.
import { request } from '@playwright/test';
import ordersFixture from '../fixtures/orders.json';
import { MOCK_URL } from './env';

export type ScenarioName = keyof typeof ordersFixture.scenarios;

type AnyOrder = Record<string, any>;

/** An order from e2e/fixtures/orders.json: the scenario merged over the base order. */
export function orderFor(scenario: ScenarioName, overrides: AnyOrder = {}): AnyOrder {
    const base = ordersFixture.base as AnyOrder;
    const s = ordersFixture.scenarios[scenario] as AnyOrder;
    return {
        ...base,
        ...s,
        ...overrides,
        answers: { ...base.answers, ...(s.answers ?? {}), ...(overrides.answers ?? {}) },
    };
}

async function call(method: 'GET' | 'PUT' | 'DELETE', path: string, data?: unknown) {
    const ctx = await request.newContext({ baseURL: MOCK_URL });
    try {
        const res = await ctx.fetch(path, { method, data });
        if (!res.ok()) throw new Error(`mock ${method} ${path}: ${res.status()}`);
        return await res.json();
    } finally {
        await ctx.dispose();
    }
}

export const setUserState = (userId: string, state: Record<string, unknown>) =>
    call('PUT', `/__mock/users/${encodeURIComponent(userId)}`, state);

export const setOrders = (userId: string, orders: AnyOrder[]) =>
    setUserState(userId, { orders: orders.map(o => ({ ...o, userId })) });

export const userState = (userId: string) => call('GET', `/__mock/users/${encodeURIComponent(userId)}`);

export const resetUser = (userId: string) => call('DELETE', `/__mock/users/${encodeURIComponent(userId)}`);

export type MockCall = { method: string; path: string; query: Record<string, string>; body: any; userId: string | null };

export const callsFor = (userId: string): Promise<MockCall[]> => call('GET', `/__mock/calls?userId=${encodeURIComponent(userId)}`);
