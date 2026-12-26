// The mock backend's price for a device and its answers (POST /api/orders/quote). Not the real pricing engine: a small,
// predictable stand-in so the e2e tests can work out the exact price they expect for a set of answers.
const catalog = require('../fixtures/catalog.json');

const SCREEN = { flawless: 0, good: 0.05, average: 0.15, below_average: 0.35 };
const BODY = { flawless: 0, good: 0.03, average: 0.1, below_average: 0.25 };
const ISSUE = 0.08;
const BATTERY = { battery_health_low: 0.1, battery_health_high: 0 };

/** "Apple iPhone 13", as lib/device-name.ts → deviceName writes it. */
function deviceName(brand, model) {
    const b = (brand || '').trim();
    const m = (model || '').trim();
    if (!b) return m;
    if (!m) return b;
    return m.toLowerCase() === b.toLowerCase() || m.toLowerCase().startsWith(`${b.toLowerCase()} `) ? m : `${b} ${m}`;
}

function basePriceOf(device, variant) {
    for (const model of catalog.models) {
        const brand = catalog.brands.find(b => b.id === model.brandId);
        if (deviceName(brand && brand.name, model.name) !== device && model.name !== device) continue;
        const found = catalog.variants.find(v => v.modelId === model.id && v.name === variant);
        if (found) return found.basePrice;
        const only = catalog.variants.filter(v => v.modelId === model.id);
        if (only.length === 1) return only[0].basePrice;
    }
    return 10000;
}

function quote(device, variant, answers = {}) {
    let cut = 0;
    cut += SCREEN[answers.physical_condition] || 0;
    cut += BODY[answers.body_condition] || 0;
    const issues = Array.isArray(answers.functional_issues) ? answers.functional_issues : [];
    for (const id of issues) cut += id in BATTERY ? BATTERY[id] : ISSUE;
    const accessories = Array.isArray(answers.accessories) ? answers.accessories : [];
    if (!accessories.includes('charger')) cut += 0.02;
    if (!accessories.includes('box')) cut += 0.01;
    if (answers.purchase_location === 'global') cut += 0.1;
    if (answers.cover_screen === 'damaged') cut += 0.2;
    if (answers.hinge === 'faulty') cut += 0.25;
    const bonus = answers.warranty === '0_3_months' ? 0.05 : 0;
    const factor = Math.max(0.1, 1 - cut + bonus);
    return Math.round((basePriceOf(device, variant) * factor) / 10) * 10;
}

module.exports = { quote, basePriceOf, deviceName };
