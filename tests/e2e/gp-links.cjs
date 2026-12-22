// Local checks for old ?gp= links against a MOCKED Supabase (no network). Run:
//   ROOT_NEW=<repo> ROOT_OLD=<checkout of previous version> NODE_PATH=$(npm root -g) node tests/e2e/gp-links.cjs
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const NEW = process.env.ROOT_NEW, OLD = process.env.ROOT_OLD || NEW; let root = NEW;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(fs.readFileSync(f)); });
const NAMES = ['GTA V', 'Grand Theft Auto V Arabic', 'Hades', 'Celeste', 'Journey'];
const items = NAMES.map((n, i) => ({ id: 50 - i, data: { a: n, n, c: i % 2 ? 'ps4' : 'ps5', l: 'en', tr: '@', s: '10 GB', u: 'https://example.com/x', yr: '2020', img: '' } }));
const cats = [['ps5', 10], ['ps4', 20]].map(([slug, o]) => ({ slug, name_ar: slug, name_en: slug, color: '#3b82f6', sort_order: o, is_active: true }));
const res = []; const ok = (n, c, d = '') => { res.push(c); console.log(c ? 'PASS' : 'FAIL', n, d); };
async function mk(browser, opts = {}) {
  const ctx = await browser.newContext(opts); const errs = [], navs = [];
  await ctx.route(/supabase\.co/, r => { const u = r.request().url(), c = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: c });
    const j = b => r.fulfill({ status: 200, contentType: 'application/json', headers: c, body: JSON.stringify(b) });
    if (u.includes('/rest/v1/items')) return j(items); if (u.includes('/site_categories')) return j(cats); return j([]); });
  await ctx.route('**/data/public.json', r => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) navs.push(r.url()); }); return { ctx, page, errs, navs };
}
(async () => {
  await new Promise(r => srv.listen(8198, r)); const browser = await chromium.launch(); const B = 'http://localhost:8198';
  const cases = [
    ['broken link from Search Console  ?gp=/game//gta-v', '/?gp=/game//gta-v', '/game/gta-v/', /GTA V/],
    ['encoded double slash             ?gp=%2Fgame%2F%2Fgta-v', '/?gp=%2Fgame%2F%2Fgta-v', '/game/gta-v/', /GTA V/],
    ['double slash + trailing          ?gp=/game//gta-v/', '/?gp=/game//gta-v/', '/game/gta-v/', /GTA V/],
    ['correct generated link           ?gp=%2Fgame%2Fgta-v%2F', '/?gp=%2Fgame%2Fgta-v%2F', '/game/gta-v/', /GTA V/],
    ['no trailing slash                ?gp=/game/gta-v', '/?gp=/game/gta-v', '/game/gta-v/', /GTA V/],
    ['no leading slash                 ?gp=game/gta-v/', '/?gp=game/gta-v/', '/game/gta-v/', /GTA V/],
    ['other existing game              ?gp=/game//hades', '/?gp=/game//hades', '/game/hades/', /Hades/],
    ['NON-EXISTENT game                ?gp=/game//no-such-game', '/?gp=/game//no-such-game', '/game/no-such-game/', /Page not found|الصفحة غير موجودة/],
    ['junk value stays on home         ?gp=/evil//x', '/?gp=/evil//x', '/', /ZE|ZERO/],
    ['protocol-relative is not followed ?gp=//evil.com/game/x/', '/?gp=//evil.com/game/x/', '/', /ZE|ZERO/],
    ['plain home                       /', '/', '/', /ZE|ZERO/],
  ];
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) for (const [name, url, wantPath, wantTxt] of cases) {
    const t = await mk(browser, { viewport: vp, serviceWorkers: 'block' }); await t.page.goto(B + url, { waitUntil: 'load' }); await t.page.waitForTimeout(2200);
    const p1 = new URL(t.page.url()).pathname, n1 = t.navs.length; await t.page.waitForTimeout(1500);
    const txt = await t.page.evaluate(() => document.body.innerText);
    ok((vp.width > 500 ? 'desktop ' : 'phone ') + name, p1 === wantPath && wantTxt.test(txt) && !t.errs.length && t.navs.length === 1 && t.navs.length === n1 && new URL(t.page.url()).pathname === wantPath, `path=${p1} navigations=${t.navs.length} errs=${t.errs.join('|')}`); await t.ctx.close();
  }
  // the static page's redirect target (what Google/users hit first) is a valid ?gp= link and resolves
  const sp = fs.readFileSync(path.join(NEW, 'game/gta-v/index.html'), 'utf8'); const tgt = (/location\.replace\("([^"]+)"\)/.exec(sp) || /href="([^"]*\?gp=%2Fgame%2Fgta-v%2F)"/.exec(sp))[1].replace(/&amp;/g, '&'); // legacy redirect page OR new template button
  { const t = await mk(browser, { serviceWorkers: 'block' }); await t.page.goto(B + tgt.replace('https://zero3p.github.io', ''), { waitUntil: 'load' }); await t.page.waitForTimeout(2500);
    ok('static /game/gta-v/ page target (redirect or button) opens GTA V, one navigation', new URL(t.page.url()).pathname === '/game/gta-v/' && /GTA V/.test(await t.page.evaluate(() => document.body.innerText)) && t.navs.length === 1, tgt); await t.ctx.close(); }
  // service worker + cache: previous version (v17) -> new version (v18), the fixed link works afterwards with the SW in control
  root = OLD; const ctx = await browser.newContext(); const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await ctx.route(/supabase\.co/, r => { const u = r.request().url(); const c = { 'access-control-allow-origin': '*' }; r.fulfill({ status: 200, contentType: 'application/json', headers: c, body: JSON.stringify(u.includes('/items') ? items : u.includes('site_categories') ? cats : []) }) });
  await ctx.route('**/data/public.json', r => r.fulfill({ status: 404, body: '' }));
  const swinfo = p => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: !!(r && r.active), keys: await caches.keys() } });
  await page.goto(B + '/'); await page.waitForTimeout(2500); await page.reload(); await page.waitForTimeout(1500); const a = await swinfo(page);
  ok('SW old version active with its cache', a.active && a.keys.length === 1, JSON.stringify(a.keys));
  root = NEW; await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update() }); await page.waitForTimeout(2500); await page.reload(); await page.waitForTimeout(2500);
  const b = await swinfo(page); ok('SW new version replaces the old cache', b.keys.length === 1 && b.keys[0] !== a.keys[0], JSON.stringify(b.keys));
  const nav = []; page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) nav.push(r.url()) });
  await page.goto(B + '/?gp=/game//gta-v'); await page.waitForTimeout(2500);
  ok('with SW in control: broken link opens GTA V, no loop, no JS error', new URL(page.url()).pathname === '/game/gta-v/' && /GTA V/.test(await page.evaluate(() => document.body.innerText)) && nav.length === 1 && !errs.length, nav.join(' ') + ' ' + errs.join('|'));
  const code = await page.evaluate(() => fetch('/assets/js/ze-core.js').then(r => r.text()).then(t => t.includes("replace(/\\/{2,}/g,'/')")));
  ok('page runs the NEW ze-core.js (not a stale cached copy)', code); await ctx.close();
  await browser.close(); srv.close(); const f = res.filter(x => !x).length; console.log(`\nTOTAL ${res.length} checks, ${f} failed`); process.exit(f ? 1 : 0);
})();
