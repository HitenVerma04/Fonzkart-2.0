// Films lib/scene3d: animated WebP for the apps, animated AVIF and a still for the website, all with a see-through background.
//   node scripts/scene3d/render.mjs                    everything, full quality
//   node scripts/scene3d/render.mjs scooter wallet     only these
//   node scripts/scene3d/render.mjs --sheet [names]    quick look at a few moments of each → scripts/scene3d/out/sheet.png
//   node scripts/scene3d/render.mjs --look name [t]    one big still (--dark for a dark page) → scripts/scene3d/out/look.png
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import puppeteer from 'puppeteer';
import sharp from 'sharp';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const APPS = join(ROOT, 'mobile/packages/ui/assets/icons3d'), WEB = join(ROOT, 'public/icons3d'), OUT = join(HERE, 'out');
const FPS = 20, SHUTTER = 0.028, APP = 264, PAGE = 400, SCENE = [1600, 480];
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
const args = process.argv.slice(2), flag = f => args.includes(f), names = args.filter(a => !a.startsWith('--') && Number.isNaN(Number(a)));

const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = join(ROOT, path);
  const open = ['/lib/scene3d/', '/scripts/scene3d/', '/node_modules/three/'].some(p => path.startsWith(p)) && !path.includes('..');
  if (!open || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }); res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 600000, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--use-angle=d3d11', '--disable-frame-rate-limit'] });
mkdirSync(OUT, { recursive: true });

const open = async () => {
  const page = await browser.newPage();
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warn' && !m.text().includes('GPU stall'))) console.error('console:', m.text().slice(0, 400)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/scripts/scene3d/studio.html`);
  await page.waitForFunction('window.ready === true', { timeout: 60000 });
  return page;
};
const shot = async (page, t, w, h, quality, o = {}) => sharp(Buffer.from(await page.evaluate((...a) => window.frame(...a), t, w, h, quality, o), 'base64'), { raw: { width: w, height: h, channels: 4 } }).flip();

// Two pictures in one file: the colours and how see-through each point is.
const avif = (file, w, h, crf) => {
  const p = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(FPS), '-i', '-', '-filter_complex', '[0:v]split[c][a];[c]scale=out_color_matrix=bt709:out_range=pc,format=yuv420p[c1];[a]alphaextract,format=gray[a1]', '-map', '[c1]', '-map', '[a1]',
    '-c:v', 'libaom-av1', '-crf', String(crf), '-b:v', '0', '-cpu-used', '5', '-row-mt', '1', '-threads', '4', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-colorspace', 'bt709', '-color_range', 'pc', '-loop', '0', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const end = new Promise((ok, no) => p.on('close', c => (c ? no(new Error(`ffmpeg ${c}`)) : ok())));
  return { add: buf => new Promise(r => (p.stdin.write(buf) ? r() : p.stdin.once('drain', r))), done: () => { p.stdin.end(); return end; } };
};

try {
  const first = await open();
  const all = await first.evaluate('window.names.concat(window.scenes)'), wanted = names.length ? names : all;
  if (flag('--look')) {
    const view = await first.evaluate(n => window.load(n), wanted[0]), t = Number(args.find(a => !Number.isNaN(Number(a))) ?? view.rest), t0 = Date.now();
    const [W, H] = view.reach ? SCENE : [1000, 1000], img = await (await shot(first, t, W, H, 1)).png().toBuffer();
    await sharp({ create: { width: W, height: H, channels: 4, background: flag('--dark') ? '#101a16' : '#eaf1ec' } }).composite([{ input: img }]).png().toFile(join(OUT, 'look.png'));
    console.log('look.png', Date.now() - t0, 'ms', await first.evaluate('window.stats()'));
  } else if (flag('--sheet')) {
    // Three moments of each model; the third on the dark background of the apps' dark mode.
    const big = (await first.evaluate(n => window.load(n), wanted[0])).reach;
    if (big) {
      const view = await first.evaluate(n => window.load(n), wanted[0]), moments = [0.9, 3.2, 4.6, 5.52, 6.6, 8.4, 9.6, 10.6], w = 960, h = 288, tiles = [];
      for (const [i, t] of moments.entries()) { const left = (i % 2) * w, top = Math.floor(i / 2) * h; if (i % 4 > 1) tiles.push({ input: { create: { width: w, height: h, channels: 4, background: '#101a16' } }, left, top }); tiles.push({ input: await (await shot(first, t, w * 2, h * 2, 0.5)).resize(w, h).png().toBuffer(), left, top }); }
      await sharp({ create: { width: w * 2, height: h * 4, channels: 4, background: '#eaf1ec' } }).composite(tiles).png().toFile(join(OUT, 'sheet.png'));
      console.log('sheet.png', wanted[0], view.length, 's'); process.exitCode = 0;
    } else {
    const cell = 330, cols = 6, tiles = [], per = 3, rows = Math.ceil(wanted.length * per / cols);
    for (const [i, name] of wanted.entries()) {
      const view = await first.evaluate(n => window.load(n), name);
      for (const [j, t] of [view.rest, view.length * 0.2, view.length * 0.75].entries()) {
        const k = i * per + j, left = (k % cols) * cell, top = Math.floor(k / cols) * cell;
        if (j === 2) tiles.push({ input: { create: { width: cell, height: cell, channels: 4, background: '#101a16' } }, left, top });
        tiles.push({ input: await (await shot(first, t, 660, 660, 0.6)).resize(cell, cell).png().toBuffer(), left, top });
      }
    }
    await sharp({ create: { width: cols * cell, height: rows * cell, channels: 4, background: '#eaf1ec' } }).composite(tiles).png().toFile(join(OUT, 'sheet.png'));
    console.log('sheet.png', wanted.join(' '), await first.evaluate('window.stats()'));
    }
  } else {
    mkdirSync(APPS, { recursive: true }); mkdirSync(WEB, { recursive: true });
    const one = async (page, name) => {
      const t0 = Date.now(), view = await page.evaluate(n => window.load(n), name), n = Math.round(view.length * FPS), scene = !!view.reach;
      const [w, h] = scene ? SCENE : [PAGE, PAGE], k = scene ? 1 : 1.5, frames = [], movie = avif(join(WEB, `${name}.avif`), w, h, scene ? 36 : 33);
      // Every loop starts at its best pose, which is also what is shown when the phone asks for less motion.
      for (let i = 0; i < n; i++) {
        const full = await (await shot(page, view.rest + i / FPS, w * k, h * k, scene ? 0.55 : 0.8, { blur: SHUTTER })).png({ compressionLevel: 1 }).toBuffer();
        await movie.add(await sharp(full).resize(w, h, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer());
        if (!scene) frames.push(await sharp(full).resize(APP, APP, { kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toBuffer());
        if (flag('--keep')) { mkdirSync(join(OUT, `frames-${name}`), { recursive: true }); writeFileSync(join(OUT, `frames-${name}`, `${i}.png`), frames[i]); }
      }
      const film = Date.now() - t0;
      writeFileSync(join(WEB, `${name}.webp`), await (await shot(page, view.rest, scene ? w * 1.25 : 960, scene ? h * 1.25 : 960, 1)).resize(scene ? w : 480, scene ? h : 480, { kernel: 'lanczos3' }).webp({ quality: 84 }).toBuffer());
      // Packing goes on while the next model is being filmed.
      packing.push((async () => {
        const kb = file => Math.round(statSync(file).size / 1024); let app = '';
        if (!scene) { const file = join(APPS, `${name}.webp`); writeFileSync(file, await sharp(frames, { join: { animated: true } }).webp({ quality: 56, alphaQuality: 78, effort: 5, smartSubsample: true, loop: 0, delay: 1000 / FPS }).toBuffer()); app = `app ${kb(file)} KB, `; }
        await movie.done(); console.log(name, `${n} frames, ${app}web ${kb(join(WEB, `${name}.avif`))} KB + still ${kb(join(WEB, `${name}.webp`))} KB, filmed in ${Math.round(film / 1000)} s`);
      })());
    };
    const packing = [], queue = [...wanted], work = async page => { while (queue.length) await one(page, queue.shift()); };
    await Promise.all([work(first), ...(await Promise.all(Array.from({ length: Math.min(2, wanted.length - 1) }, open))).map(work)]);
    await Promise.all(packing);
  }
} finally { await browser.close(); server.close(); }
