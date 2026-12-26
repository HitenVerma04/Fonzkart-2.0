// Batch-generates and validates the JSON-LD of every smartphone buyback page (/sell/[brand]/[model]), with the same
// code the pages use (lib/seo/model-seo.ts), and writes a report of what is missing.
//
//   node scripts/seo/generate-jsonld.ts                 from the offline fixture (default; no network)
//   node scripts/seo/generate-jsonld.ts --api           one catalog read from $BACKEND_URL (brands, models, variants:
//                                                       three GETs, once); never run in a loop against the live API
//   node scripts/seo/generate-jsonld.ts --api --save-fixture   the same, and refresh the fixture with that catalog
//   node scripts/seo/generate-jsonld.ts --fixture-from-catalog2026   rebuild the fixture from lib/catalog2026.ts
//   node scripts/seo/generate-jsonld.ts --self-test     check the validator catches bad data, then exit
//   --out <dir>                                         where to write (default scripts/seo/out, git-ignored)
//
// Needs Node 22.18+ (runs TypeScript directly). Exit code 1 when any page's JSON-LD is invalid.
import nodeModule from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// lib/seo imports its siblings without a file extension, as Next.js expects; let Node find the .ts file.
// (module.registerHooks is Node 22.15+; the project's @types/node predates it.)
type NextResolve = (specifier: string, context: unknown) => unknown;
const { registerHooks } = nodeModule as unknown as {
    registerHooks: (hooks: { resolve: (specifier: string, context: unknown, nextResolve: NextResolve) => unknown }) => void;
};
registerHooks({
    resolve(specifier, context, nextResolve) {
        try {
            return nextResolve(specifier, context);
        } catch (error) {
            if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
            throw error;
        }
    },
});

// The website's package.json has no "type", so Node notes that each lib/seo file is an ES module; that note is noise here.
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const code = typeof rest[0] === 'object' && rest[0] ? (rest[0] as { code?: string }).code : rest[1];
    if (code === 'MODULE_TYPELESS_PACKAGE_JSON' || String(warning).includes('Module type of file')) return;
    (emitWarning as (...a: unknown[]) => void)(warning, ...rest);
}) as typeof process.emitWarning;

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, 'fixtures', 'catalog.json');

const { buildSellModelSeo } = await import('../../lib/seo/model-seo.ts');
const { validateJsonLd, serializeJsonLd, organizationJsonLd, websiteJsonLd } = await import('../../lib/seo/jsonld.ts');
const { modelSlug, slugify } = await import('../../lib/seo/site.ts');
const { resolveModelImage, CATALOG_2026_MODELS } = await import('../../lib/catalog2026.ts');

type Catalog = {
    source: string;
    brands: { id: string; name: string }[];
    models: { id: string; brandId: string; name: string; img: string; category: string }[];
    variants: { id: string; modelId: string; name: string; basePrice: number }[];
};

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const OUT = resolve(option('--out') ?? join(HERE, 'out'));

// Brand names for the built-in catalog's brand ids (the same names the website's brand list uses).
const BRAND_NAMES: Record<string, string> = {
    apple: 'Apple', samsung: 'Samsung', xiaomi: 'Xiaomi', vivo: 'Vivo', oneplus: 'OnePlus', realme: 'Realme', poco: 'Poco',
    oppo: 'Oppo', google: 'Google', motorola: 'Motorola', nothing: 'Nothing', iqoo: 'iQOO',
};

function catalogFromCatalog2026(): Catalog {
    const smartphones = CATALOG_2026_MODELS.filter(m => m.category === 'smartphone');
    const brandIds = [...new Set(smartphones.map(m => m.brandId))];
    return {
        source: 'lib/catalog2026.ts',
        brands: brandIds.map(id => ({ id, name: BRAND_NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1) })),
        models: smartphones.map(({ id, brandId, name, img, category }) => ({ id, brandId, name, img, category })),
        variants: smartphones.flatMap(m => m.variants.map(v => ({ id: v.id, modelId: m.id, name: v.name, basePrice: v.basePrice }))),
    };
}

/** One read of the catalog from the backend: three GETs, sequential, with a timeout. */
async function catalogFromApi(): Promise<Catalog> {
    const base = process.env.BACKEND_URL;
    if (!base) throw new Error('--api needs BACKEND_URL (the Spring Boot backend address)');
    const get = async <T>(path: string): Promise<T> => {
        const res = await fetch(new URL(path, base), { signal: AbortSignal.timeout(20_000), headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(`GET ${path}: ${res.status}`);
        return (await res.json()) as T;
    };
    const brands = await get<Catalog['brands']>('/api/catalog/brands?category=smartphone');
    const models = await get<Catalog['models']>('/api/catalog/models?category=smartphone');
    const variants = await get<Catalog['variants']>('/api/catalog/variants');
    const modelIds = new Set(models.map(m => m.id));
    return {
        source: `${new URL(base).host} at ${new Date().toISOString()}`,
        brands: brands.map(({ id, name }) => ({ id, name })),
        models: models.map(({ id, brandId, name, img, category }) => ({ id, brandId, name, img, category })),
        variants: variants.filter(v => modelIds.has(v.modelId)).map(({ id, modelId, name, basePrice }) => ({ id, modelId, name, basePrice })),
    };
}

function selfTest(): void {
    const bad = {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: 'Sell for cash',
        url: '/sell/apple/iphone-15',
        provider: { '@id': 'https://fonzkart.in/#organization' },
        areaServed: { '@type': 'Country', name: 'India' },
        aggregateRating: { '@type': 'AggregateRating', ratingValue: 5 },
        offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: '100', highPrice: 50, offerCount: 0, itemCondition: 'https://schema.org/UsedCondition' },
    };
    const issues = validateJsonLd(bad).map(i => `${i.path}: ${i.message}`);
    const expect = ['serviceType', 'cash', 'absolute https', 'ratings', 'INR', 'lowPrice', 'offerCount'];
    const missed = expect.filter(e => !issues.some(i => i.includes(e)));
    const good = validateJsonLd([organizationJsonLd(), websiteJsonLd()]);
    if (missed.length || good.length) {
        console.error('Self-test FAILED', { missed, unexpected: good, issues });
        process.exit(1);
    }
    console.log(`Self-test passed: ${issues.length} problems caught in the bad sample, site-wide JSON-LD valid.`);
}

if (flag('--self-test')) { selfTest(); process.exit(0); }

let catalog: Catalog;
if (flag('--fixture-from-catalog2026')) {
    catalog = catalogFromCatalog2026();
    mkdirSync(dirname(FIXTURE), { recursive: true });
    writeFileSync(FIXTURE, `${JSON.stringify(catalog, null, 2)}\n`);
    console.log(`Fixture rebuilt from lib/catalog2026.ts: ${catalog.models.length} models → ${FIXTURE}`);
} else if (flag('--api')) {
    catalog = await catalogFromApi();
    if (flag('--save-fixture')) {
        writeFileSync(FIXTURE, `${JSON.stringify(catalog, null, 2)}\n`);
        console.log(`Fixture saved: ${FIXTURE}`);
    }
} else {
    if (!existsSync(FIXTURE)) throw new Error(`No fixture at ${FIXTURE}; run with --fixture-from-catalog2026 first`);
    catalog = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Catalog;
}

type Row = { url: string; model: string; maxValue: number | null; issues: string[]; warnings: string[] };
const rows: Row[] = [];
const brandById = new Map(catalog.brands.map(b => [b.id, b]));
const variantsByModel = new Map<string, Catalog['variants']>();
for (const v of catalog.variants) variantsByModel.set(v.modelId, [...(variantsByModel.get(v.modelId) ?? []), v]);
const seenPaths = new Map<string, string>();

mkdirSync(join(OUT, 'jsonld'), { recursive: true });
const siteWide = [organizationJsonLd(), websiteJsonLd()];
writeFileSync(join(OUT, 'jsonld', '_site.json'), `${JSON.stringify(siteWide, null, 2)}\n`);
const siteIssues = validateJsonLd(siteWide);

for (const model of catalog.models) {
    const brand = brandById.get(model.brandId);
    const warnings: string[] = [];
    if (!brand) {
        rows.push({ url: '-', model: `${model.brandId}/${model.name}`, maxValue: null, issues: [`brand "${model.brandId}" not in the brand list: no page`], warnings });
        continue;
    }
    const variants = variantsByModel.get(model.id) ?? [];
    const image = resolveModelImage(brand.id, model.name, model.img, model.category || 'smartphone');
    if (image.includes('/generic-device/')) warnings.push('no own photo: the neutral drawing is shown');
    const unpriced = variants.filter(v => !(v.basePrice > 0));
    if (!variants.length) warnings.push('no variants: page is noindex until priced');
    else if (unpriced.length) warnings.push(`${unpriced.length} variant(s) without a price: ${unpriced.map(v => v.name).join(', ')}`);

    const seo = buildSellModelSeo({ brandName: brand.name, modelName: model.name, imagePath: image, variants });
    const duplicateOf = seenPaths.get(seo.path);
    if (duplicateOf) warnings.push(`same URL as "${duplicateOf}": only the first model gets the page`);
    else seenPaths.set(seo.path, model.name);
    if (!seo.maxValue) warnings.push('no price: no AggregateOffer, page is noindex');
    if (seo.title.length > 65) warnings.push(`title is ${seo.title.length} characters (search results show about 60)`);
    if (seo.description.length > 160) warnings.push(`description is ${seo.description.length} characters (about 155 show)`);

    const issues = validateJsonLd(seo.jsonLd).map(i => `${i.path}: ${i.message}`);
    // The script tag's text must parse back to the same data.
    try { JSON.parse(serializeJsonLd(seo.jsonLd)); } catch { issues.push('serialised JSON-LD does not parse'); }

    const file = join(OUT, 'jsonld', slugify(brand.name), `${modelSlug(brand.name, model.name)}.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(seo.jsonLd, null, 2)}\n`);
    rows.push({ url: seo.path, model: seo.deviceName, maxValue: seo.maxValue, issues, warnings });
}

const invalid = rows.filter(r => r.issues.length);
const warned = rows.filter(r => r.warnings.length);
const summary = {
    source: catalog.source,
    generatedAt: new Date().toISOString(),
    models: rows.length,
    valid: rows.length - invalid.length,
    invalid: invalid.length,
    withWarnings: warned.length,
    siteWideIssues: siteIssues,
};
writeFileSync(join(OUT, 'report.json'), `${JSON.stringify({ summary, rows }, null, 2)}\n`);

const md = [
    '# JSON-LD report (buyback model pages)',
    '',
    `Source: ${summary.source}. Generated ${summary.generatedAt}.`,
    '',
    `- Models: ${summary.models}`,
    `- Valid JSON-LD: ${summary.valid}`,
    `- Invalid: ${summary.invalid}`,
    `- With warnings (missing photo, price, variants…): ${summary.withWarnings}`,
    `- Site-wide Organization + WebSite: ${siteIssues.length ? siteIssues.map(i => `${i.path}: ${i.message}`).join('; ') : 'valid'}`,
    '',
    ...(invalid.length ? ['## Invalid', '', ...invalid.map(r => `- ${r.url} (${r.model}): ${r.issues.join('; ')}`), ''] : []),
    ...(warned.length ? ['## Missing or weak data', '', ...warned.map(r => `- ${r.url} (${r.model}): ${r.warnings.join('; ')}`), ''] : []),
].join('\n');
writeFileSync(join(OUT, 'report.md'), `${md}\n`);

console.log(`JSON-LD for ${rows.length} models from ${catalog.source}: ${summary.valid} valid, ${summary.invalid} invalid, ${summary.withWarnings} with warnings.`);
console.log(`Report: ${join(OUT, 'report.md')}`);
if (invalid.length || siteIssues.length) process.exit(1);
