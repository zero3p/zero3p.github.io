// Home page must not download full covers from Supabase Storage when thumbnails exist (cards, banner carousel, rotating hero). MOCKED Supabase, no network.
//   ROOT=<repo> NODE_PATH=$(npm root -g) node tests/e2e/cover-bytes.cjs
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = process.env.ROOT || process.cwd();
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const NAMES = ['Resident Evil 4 Remake', 'God of War Ragnarok', 'GTA V', 'Journey', 'Watch Dogs 2', 'Uncharted 4', 'Hades', 'Celeste'];
const items = NAMES.map((n, i) => ({ id: 100 - i, data: { a: n, n, c: i % 2 ? 'ps4' : 'ps5', l: 'en', tr: '@', s: '10 GB', u: '#', yr: '2020', img: 'https://nnzfzmpvmnromnaumujg.supabase.co/storage/v1/object/public/covers/cv' + i + '.jpg' } }));
const cats = [['ps5', 10], ['ps4', 20]].map(([slug, o]) => ({ slug, name_ar: slug.toUpperCase(), name_en: slug.toUpperCase(), color: '#3b82f6', sort_order: o, is_active: true }));
const PIX = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
let fails = 0; const ok = (n, c, d = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, d); };
async function run(browser, thumbs, vp, label) {
  const ctx = await browser.newContext({ viewport: vp }); const cov = [], thm = []; const errs = [];
  await ctx.route(/supabase\.co/, async r => {
    const u = r.request().url(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (/storage\/v1\/object\/public\/covers\//.test(u)) { cov.push(u); return r.fulfill({ status: 200, contentType: 'image/webp', headers: cors, body: PIX }); }
    const p = u.replace(/^https:\/\/[^/]+/, '').split('?')[0]; const j = b => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
    if (p.endsWith('/rest/v1/items')) return j(items); if (p.endsWith('/site_categories')) return j(cats); return j([]);
  });
  await ctx.route('**/assets/thumbs/*', r => { thm.push(r.request().url()); r.fulfill({ status: 200, contentType: 'image/webp', body: PIX }); });
  await ctx.route('**/data/public.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, rev: 'r', at: new Date().toISOString(), items, categories: cats, logos: [], theme: null, thumbs, stats: {}, dl: {} }) }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8199/', { waitUntil: 'load' }); await page.waitForTimeout(7000); // long enough for the hero to rotate once
  const imgs = await page.evaluate(() => [...document.querySelectorAll('img.cover-art, img.zb-cover, #hsCard img')].map(i => i.currentSrc || i.src));
  await ctx.close(); return { cov, thm, errs, imgs };
}
(async () => {
  await new Promise(r => srv.listen(8199, r)); const browser = await chromium.launch();
  for (const [lab, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const all = NAMES.map((_, i) => 'cv' + i);
    const a = await run(browser, all, vp);
    ok(lab + ' with thumbnails: card/banner/hero images load thumbs', a.imgs.length > 0 && a.imgs.every(s => /\/assets\/thumbs\//.test(s)), JSON.stringify(a.imgs.map(s => s.split('/').slice(-2).join('/'))));
    ok(lab + ' with thumbnails: ZERO full-cover requests to Supabase Storage on the home page (hero rotating)', a.cov.length === 0, 'cover requests=' + a.cov.length + ' thumb requests=' + a.thm.length);
    ok(lab + ' with thumbnails: no JS errors', a.errs.length === 0, a.errs.join('|'));
    const b = await run(browser, [], vp);
    ok(lab + ' control, no thumbnails listed: falls back to the originals (nothing broken)', b.cov.length > 0 && b.thm.length === 0 && b.imgs.every(s => /\/covers\//.test(s)), 'cover requests=' + b.cov.length);
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
