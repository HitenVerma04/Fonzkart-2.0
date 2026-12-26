// A stand-in for the Spring Boot API (backend/) for the e2e tests. The website calls the backend from the server
// (server components and server actions, lib/backend.ts), where page.route() cannot reach, so Playwright starts this
// server and points the website's BACKEND_URL at it. Answers come from e2e/fixtures; nothing leaves this machine.
//
// State is kept per signed-in user (the `session` cookie the website passes on, decoded without checking: this is a
// test double), so tests running in parallel never see each other's orders. Test-only control routes live under
// /__mock (see e2e/support/mock.ts).
const http = require('node:http');
const { quote } = require('./pricing.cjs');
const catalog = require('../fixtures/catalog.json');
const serviceArea = require('../fixtures/service-area.json');
const buyStore = require('../fixtures/buy-store.json');

const PORT = Number(process.env.MOCK_PORT || 4510);

/** userId → { orders, placed, buyOrders, serviceRequests, failPlaceOrder } */
const users = new Map();
/** Every call that reached the mock (newest last), for tests that check what the website sent. */
const calls = [];
/** Paths nobody answers: printed so a new backend call shows up while writing tests. */
const unknown = new Set();

function state(userId) {
    const id = userId || 'anonymous';
    if (!users.has(id)) users.set(id, { orders: [], placed: [], buyOrders: [], serviceRequests: [], failPlaceOrder: null });
    return users.get(id);
}

function userFromCookie(header) {
    const match = /(?:^|;\s*)session=([^;]+)/.exec(header || '');
    if (!match) return null;
    try {
        const payload = JSON.parse(Buffer.from(match[1].split('.')[1], 'base64url').toString('utf8'));
        return payload && payload.user ? payload.user : null;
    } catch {
        return null;
    }
}

function send(res, status, body) {
    const text = body === undefined ? '' : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(text);
}

function readBody(req) {
    return new Promise(resolve => {
        let data = '';
        req.on('data', chunk => (data += chunk));
        req.on('end', () => {
            try {
                resolve(data ? JSON.parse(data) : null);
            } catch {
                resolve(data);
            }
        });
    });
}

let orderCounter = 5000;

async function handle(req, res) {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const path = url.pathname;
    const q = Object.fromEntries(url.searchParams);
    const method = req.method || 'GET';
    const body = method === 'GET' ? null : await readBody(req);
    const user = userFromCookie(req.headers.cookie);
    const me = state(user && user.id);
    if (!path.startsWith('/__mock')) calls.push({ method, path, query: q, body, userId: user ? user.id : null, at: Date.now() });

    // ------------------------------------------------------------------ test controls
    if (path === '/__mock/health') return send(res, 200, { ok: true });
    if (path === '/__mock/calls') {
        const forUser = q.userId;
        return send(res, 200, calls.filter(c => !forUser || c.userId === forUser));
    }
    let m = /^\/__mock\/users\/([^/]+)$/.exec(path);
    if (m) {
        const s = state(decodeURIComponent(m[1]));
        if (method === 'PUT' && body && typeof body === 'object') Object.assign(s, body);
        if (method === 'DELETE') users.delete(decodeURIComponent(m[1]));
        return send(res, 200, s);
    }

    // ------------------------------------------------------------------ catalog
    if (path === '/api/catalog/brands') {
        return send(res, 200, catalog.brands.filter(b => !q.category || b.categories.includes(q.category)));
    }
    m = /^\/api\/catalog\/brands\/([^/]+)$/.exec(path);
    if (m) {
        const brand = catalog.brands.find(b => b.id === decodeURIComponent(m[1]));
        return brand ? send(res, 200, brand) : send(res, 404, { error: 'Not found' });
    }
    if (path === '/api/catalog/models') {
        return send(res, 200, catalog.models.filter(x => (!q.brandId || x.brandId === q.brandId) && (!q.category || x.category === q.category)));
    }
    if (path === '/api/catalog/models/search') {
        const term = (q.query || '').toLowerCase();
        return send(res, 200, catalog.models.filter(x => x.name.toLowerCase().includes(term)));
    }
    if (path === '/api/catalog/variants') {
        return send(res, 200, catalog.variants.filter(v => !q.modelId || v.modelId === q.modelId));
    }

    // ------------------------------------------------------------------ selling: quote, service area, orders
    if (path === '/api/orders/quote' && method === 'POST') {
        return send(res, 200, { price: quote(body.device, body.variant, body.answers || {}) });
    }
    if (path === '/api/cities/pincode-availability') {
        if (q.pincode === serviceArea.availabilityErrorPincode) return send(res, 500, { error: 'boom' });
        return send(res, 200, serviceArea.servedPincodes.includes(q.pincode));
    }
    if (path === '/api/orders/service-area-requests' && method === 'POST') {
        me.serviceRequests.push(body);
        return send(res, 200, { success: true });
    }
    if (path === '/api/orders' && method === 'POST') {
        if (!user) return send(res, 401, { error: 'Unauthorized' });
        if (me.failPlaceOrder) return send(res, 400, { error: me.failPlaceOrder });
        const order = {
            id: `e2e-placed-${++orderCounter}`,
            orderNumber: orderCounter,
            userId: user.id,
            device: `${body.device} (${body.variant})`,
            price: quote(body.device, body.variant, body.answers || {}),
            date: new Date().toISOString(),
            status: 'Pending Pickup',
            address: body.address,
            pincode: body.pincode,
            location: body.location,
            partnerId: null,
            riderId: null,
            executive: null,
            answers: body.answers,
        };
        me.placed.push(order);
        me.orders.unshift(order);
        return send(res, 200, { success: true, id: order.id });
    }
    if (path === '/api/orders' && method === 'GET') {
        if (!user) return send(res, 401, { error: 'Unauthorized' });
        return send(res, 200, me.orders);
    }

    // ------------------------------------------------------------------ buy refurbished, shop, repair
    if (path === '/api/buy/devices') return send(res, 200, { enabled: buyStore.enabled, items: buyStore.items });
    if (path === '/api/buy/orders' && method === 'POST') {
        if (!user) return send(res, 401, { error: 'Unauthorized' });
        if (body.pincode === buyStore.refusedPincode) return send(res, 400, { error: 'We do not deliver to this pincode yet.' });
        const device = buyStore.items.find(i => i.id === body.deviceId);
        if (!device || !device.isActive || device.stock < 1) return send(res, 400, { error: 'This device is sold out.' });
        const order = {
            id: `e2e-buy-${++orderCounter}`, orderNumber: orderCounter, status: 'placed', deviceId: device.id, deviceName: device.name,
            storage: device.storage, grade: device.grade, warrantyMonths: device.warrantyMonths, imageUrl: null, price: device.price,
            mrp: device.mrp, name: body.name, phone: body.phone, address: body.address, pincode: body.pincode, paymentMethod: 'cod',
            createdAt: new Date().toISOString(),
        };
        me.buyOrders.push(order);
        return send(res, 200, order);
    }
    if (path === '/api/buy/orders') return send(res, 200, me.buyOrders);
    if (path === '/api/repair/prices') return send(res, 200, { enabled: false, items: [] });
    if (path === '/api/repair/bookings') return send(res, 200, []);
    if (path === '/api/shop/orders') return send(res, 200, []);
    if (path === '/api/shop/screen-guards') return send(res, 200, { storeEnabled: false, discountsEnabled: false, items: [] });

    // ------------------------------------------------------------------ odds and ends the layout asks for
    if (path === '/api/app/theme') return send(res, 200, { theme: 'none' });
    if (path === '/api/notifications') return send(res, 200, { success: true, notifications: [] });
    if (path === '/api/content/banner-prices') return send(res, 200, []);
    if (path === '/api/cities') return send(res, 200, []);

    if (!unknown.has(`${method} ${path}`)) {
        unknown.add(`${method} ${path}`);
        console.warn(`[mock-backend] no answer for ${method} ${path}`);
    }
    return send(res, 404, { error: 'Not found' });
}

http.createServer((req, res) => {
    handle(req, res).catch(err => {
        console.error('[mock-backend]', err);
        send(res, 500, { error: 'mock failure' });
    });
}).listen(PORT, '127.0.0.1', () => console.log(`[mock-backend] listening on http://127.0.0.1:${PORT}`));
