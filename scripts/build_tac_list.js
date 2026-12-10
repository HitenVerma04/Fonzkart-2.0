// Builds backend/src/main/resources/imei/tac.tsv.gz (the IMEI check's model list) from tac_full.csv of
// https://github.com/MoazEb/tac-database (MIT): one line per TAC, tac<TAB>brand<TAB>model name, names cleaned.
// Usage: node scripts/build_tac_list.js tac_full.csv tac.tsv && gzip -9 -n tac.tsv
const fs = require('fs');

function parse(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}

const BRAND_WORDS = ['APPLE', 'SAMSUNG', 'XIAOMI', 'REDMI', 'POCO', 'MI', 'ONEPLUS', 'OPPO', 'VIVO', 'IQOO', 'REALME',
  'MOTOROLA', 'MOTO', 'GOOGLE', 'NOTHING', 'CMF', 'NOKIA', 'HMD', 'HONOR', 'HUAWEI', 'INFINIX', 'TECNO', 'ITEL', 'LAVA',
  'MICROMAX', 'ASUS', 'SONY', 'LENOVO', 'LG', 'HTC', 'ZTE', 'TCL', 'ALCATEL', 'GALAXY', 'IPHONE', 'IPAD', 'PIXEL'];
const SUB_BRANDS = ['REALME', 'REDMI', 'POCO', 'IQOO', 'HONOR', 'ONEPLUS', 'CMF'];
const SPECIAL = { IPHONE: 'iPhone', IPAD: 'iPad', IQOO: 'iQOO', ONEPLUS: 'OnePlus', NXTPAPER: 'NXTPAPER' };
const UPPER = new Set(['CE', 'XL', 'SE', 'LG', 'HTC', 'ZTE', 'TCL', 'HMD', 'CMF', 'FE', 'TV', 'GT', 'XR', 'XS', 'NFC', 'LTE', 'II', 'III', 'IV', 'UW', 'VE', 'NE']);
const CODE = /^[A-Z]{0,4}-?[A-Z]?\d{3,}[A-Z0-9]*(\/[A-Z0-9]+)?$/i;
const MAKER_FIELD = /\b(mobile|chongqing|technology|comm|model|modem|qc sd|tensor|international|sprint|mt [a-z]|exynos)\b/i;

function stripBrands(name) {
  let n = name.trim();
  for (;;) {
    const first = n.split(/\s+/)[0].toUpperCase();
    if (n.includes(' ') && BRAND_WORDS.includes(first)) n = n.slice(n.indexOf(' ') + 1).trim(); else return n;
  }
}
const isCode = name => CODE.test(stripBrands(name).replace(/\s+/g, ''));
const startsWithBrand = p => BRAND_WORDS.includes(p.trim().split(/\s+/)[0].toUpperCase());

function titleCase(name) {
  return name.split(/\s+/).map(token => {
    const m = /^([(\[]*)(.*?)([)\],]*)$/.exec(token);
    const [, pre, core, post] = m;
    const up = core.toUpperCase();
    let out;
    if (SPECIAL[up]) out = SPECIAL[up];
    else if (UPPER.has(up)) out = up;
    else if (/^\d+(ST|ND|RD|TH)$/.test(up)) out = core.toLowerCase();
    else if (/\d/.test(core)) out = up;
    else if (core.length <= 1) out = up;
    else if (core === up || core === core.toLowerCase()) out = up[0] + core.slice(1).toLowerCase();
    else out = core; // already mixed case: keep (OnePlus, iPhone)
    return pre + out + post;
  }).join(' ');
}

const [, , src, dest] = process.argv;
const lines = fs.readFileSync(src, 'utf8').split(/\r?\n/).slice(1).filter(Boolean);
const out = new Map();
let skipped = 0, renamed = 0;
for (const line of lines) {
  const r = parse(line);
  if (r.length < 3) { skipped++; continue; }
  const tacRaw = r[1].trim();
  if (!/^\d{6,8}$/.test(tacRaw)) { skipped++; continue; }
  const tac = tacRaw.padStart(8, '0');
  let brand = r[0].trim().toUpperCase();
  const parts = r[2].split(',').map(s => s.trim()).filter(Boolean);
  if (!parts.length) { skipped++; continue; }
  let name = parts[0];
  if (name.toUpperCase() === brand && parts.length > 1) name = parts[1];
  if (isCode(name)) {
    // A maker's code ("OPPO PMC110"): the marketing name may come later ("Oppo A6c").
    const better = parts.slice(1).map(p => p.replace(/\s*\((india|global|china|eu|us|international)[^)]*\)/gi, '').trim())
      .find(p => !p.includes('?') && !MAKER_FIELD.test(p) && startsWithBrand(p) && !isCode(p) && stripBrands(p) !== p);
    if (better) { name = better; renamed++; }
  }
  if (name.includes('?')) { skipped++; continue; }
  // "OPPO REALME 5S" -> "REALME 5S"; "XIAOMI REDMI NOTE 14S" -> "REDMI NOTE 14S"; "VIVO IQOO NEO 5" -> "IQOO NEO 5"
  const words = name.split(/\s+/);
  if (words.length > 2 && BRAND_WORDS.includes(words[0].toUpperCase()) && SUB_BRANDS.includes(words[1].toUpperCase())) {
    words.shift();
    name = words.join(' ');
  }
  const first = name.split(/\s+/)[0].toUpperCase();
  if (SUB_BRANDS.includes(first)) brand = first;
  const brandOut = SPECIAL[brand] || (brand.length <= 3 ? brand : brand[0] + brand.slice(1).toLowerCase());
  const nameOut = titleCase(name.replace(/\s+/g, ' ').replace(/\t/g, ' '));
  if (!out.has(tac)) out.set(tac, `${tac}\t${brandOut}\t${nameOut}`);
}
const sorted = [...out.keys()].sort();
fs.writeFileSync(dest, sorted.map(k => out.get(k)).join('\n') + '\n');
console.log('written', sorted.length, 'skipped', skipped, 'renamed from code', renamed);
