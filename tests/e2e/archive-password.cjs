// Archive passwords are not in the CDN snapshot but still show on the game modal and are never lost by staff edits. MOCKED Supabase, no network.
//   ROOT=<repo> NODE_PATH=$(npm root -g) node tests/e2e/archive-password.cjs
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = process.env.ROOT || process.cwd();
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0; const ok = (n, c, d = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, d); };
const PW = 'PW-123-secret';
const live = [
  { id: 11, data: { n: 'Game With Password', a: 'Game With Password', c: 'ps5', l: 'en', s: '10 GB', u: '#', yr: '2020', pw: PW, nt: 'public note' } },
  { id: 10, data: { n: 'Game No Password', a: 'Game No Password', c: 'ps4', l: 'en', s: '5 GB', u: '#', yr: '2021' } },
];
const cats = [['ps5', 10], ['ps4', 20]].map(([slug, o]) => ({ slug, name_ar: slug.toUpperCase(), name_en: slug.toUpperCase(), color: '#3b82f6', sort_order: o, is_active: true }));
(async () => {
  const { publicRow } = await import(path.join(root, 'scripts/build-public-data.mjs'));
  const snapItems = live.map(publicRow);
  ok('snapshot rows carry no password text, only the pwh marker', !JSON.stringify(snapItems).includes(PW) && snapItems[0].data.pwh === 1 && snapItems[1].data.pwh === undefined);
  await new Promise(r => srv.listen(8203, r)); const browser = await chromium.launch();
  for (const [lab, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport: vp }); const reqs = []; const errs = [];
    await ctx.route(/supabase\.co/, async r => {
      const u = r.request().url(), m = r.request().method(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (/storage\/v1/.test(u)) return r.fulfill({ status: 200, contentType: 'image/webp', headers: cors, body: Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64') });
      const p = u.replace(/^https:\/\/[^/]+/, ''); reqs.push(m + ' ' + p + (m !== 'GET' ? ' ' + (r.request().postData() || '') : ''));
      const j = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
      const idm = /\/rest\/v1\/items\?select=data&id=eq\.(\d+)/.exec(p);
      if (idm) return j(live.filter(x => String(x.id) === idm[1]).map(x => ({ data: x.data })));
      if (p.split('?')[0].endsWith('/rest/v1/items')) return j(live);
      if (p.split('?')[0].endsWith('/site_categories')) return j(cats);
      return j([]);
    });
    await ctx.route('**/data/public.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, rev: 'r', at: new Date().toISOString(), items: snapItems, categories: cats, logos: [], theme: null, thumbs: [], stats: {}, dl: {} }) }));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8203/', { waitUntil: 'load' }); await page.waitForTimeout(2500);
    const kk = await page.evaluate(() => ({ pw: ITEMS.findIndex(o => o.n === 'Game With Password'), no: ITEMS.findIndex(o => o.n === 'Game No Password'), inMem: JSON.stringify(ITEMS).includes('PW-123') }));
    ok(lab + ' visitor data comes from the snapshot and holds no password', kk.pw > -1 && !kk.inMem);
    await page.evaluate(k => showDet(k), kk.pw); await page.waitForTimeout(1500);
    const v = await page.evaluate(() => { const i = document.getElementById('zePwIn'); return i ? i.value : null });
    ok(lab + ' modal shows the archive password (fetched live for this game only)', v === PW, String(v));
    ok(lab + ' only that one game was fetched live (id=11), not the catalogue', reqs.filter(x => /items\?select=data&id=eq\./.test(x)).length === 1 && !reqs.some(x => /GET .*\/rest\/v1\/items\?select=id,data/.test(x)));
    await page.evaluate(() => closeDet()); await page.evaluate(k => showDet(k), kk.no); await page.waitForTimeout(800);
    ok(lab + ' game without a password shows no password box', await page.evaluate(() => !document.getElementById('zePwIn')));
    // staff edit of an item that came from the snapshot: the form must be filled with the real password
    await page.evaluate(() => { window.isStaff = () => true; window.isAdmin = () => true; window.sbTok = () => Promise.resolve('tok'); });
    await page.evaluate(() => { const o = ITEMS.find(x => x.n === 'Game With Password'); delete o.pw; o.pwh = 1; });
    await page.evaluate(k => editItem(k), kk.pw); await page.waitForTimeout(1500);
    ok(lab + ' staff edit form is filled with the real password (so saving cannot drop it)', await page.evaluate(() => document.getElementById('fpw').value) === PW);
    // archive: the live password is loaded into the object before the original archive code runs
    await page.evaluate(() => { const o = ITEMS.find(x => x.n === 'Game With Password'); delete o.pw; o.pwh = 1; window.__cap = null; window._ai = function (k) { window.__cap = Object.assign({}, ITEMS[k]) }; });
    await page.evaluate(k => archiveItem(k), kk.pw); await page.waitForTimeout(1200);
    ok(lab + ' archive/restore carries the password (never writes an item without it)', await page.evaluate(() => window.__cap && window.__cap.pw) === PW);
    // last-resort guard in sbSave: an item with the marker but no password is refused, nothing is sent
    const before = reqs.length;
    await page.evaluate(() => { window.guard = () => Promise.resolve(); sbSave({ n: 'x', c: 'ps5', pwh: 1 }, 11); }); await page.waitForTimeout(800);
    ok(lab + ' sbSave refuses to save an item whose password was not loaded', !reqs.slice(before).some(x => /^(POST|PATCH) /.test(x)), reqs.slice(before).join(' | '));
    ok(lab + ' no JS errors', errs.length === 0, errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
