// Local end-to-end checks of the CDN-stats change against a MOCKED Supabase (no network). Run:
//   ROOT_NEW=<repo> ROOT_OLD=<cf-preview checkout> NODE_PATH=$(npm root -g) node previewtest/local-e2e.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const NEW = process.env.ROOT_NEW, OLD = process.env.ROOT_OLD || NEW;
let root = NEW;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(fs.readFileSync(f)); });
const NAMES = ['Resident Evil 4 Remake', 'God of War Ragnarok', 'GTA V', 'Journey', 'Watch Dogs 2', 'Uncharted 4', 'Hades', 'Celeste'];
const items = NAMES.map((n, i) => ({ id: 100 - i, data: { a: n, n, c: i % 2 ? 'ps4' : 'ps5', l: i % 2 ? 'en' : 'ar', tr: '@', s: '10 GB', u: '#', yr: '2020', img: 'https://nnzfzmpvmnromnaumujg.supabase.co/storage/v1/object/public/covers/' + i + '.jpg' } }));
const cats = [['ps5', 10], ['ps4', 20]].map(([slug, o]) => ({ slug, name_ar: slug.toUpperCase(), name_en: slug.toUpperCase(), color: '#3b82f6', sort_order: o, is_active: true }));
const STATS = { 'Resident Evil 4 Remake': [41, 3], 'GTA V': [17, 2] }, DL = { 'Resident Evil 4 Remake': 900, 'GTA V': 650 };
const snap = (o = {}) => Object.assign({ v: 1, rev: 'r', at: new Date().toISOString(), items, categories: cats, logos: [], theme: null, thumbs: [], stats: STATS, dl: DL }, o);
const res = []; const ok = (n, c, d = '') => { res.push([c ? 'PASS' : 'FAIL', n, d]); console.log(c ? 'PASS' : 'FAIL', n, d); };
async function mk(browser, o) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 800 } }, o.ctx || {}));
  const calls = []; const st = { snap: o.snap, role: o.role || 'admin', liveStats: { ...STATS }, liveDl: { ...DL } };
  await ctx.route(/supabase\.co/, async r => {
    const u = r.request().url(), m = r.request().method(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (/storage\/v1/.test(u)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: cors, body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' });
    const p = u.replace(/^https:\/\/[^/]+/, '').split('?')[0]; calls.push(m + ' ' + p);
    const j = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
    if (p.endsWith('/rest/v1/items')) return j(items);
    if (p.endsWith('/site_categories')) return j(cats);
    if (p.endsWith('/platform_logos') || p.endsWith('/site_settings')) return j([]);
    if (p.endsWith('/game_stats')) return j(Object.entries(st.liveStats).map(([game, a]) => ({ game, likes: a[0], dislikes: a[1] })));
    if (p.endsWith('/download-counts')) { if (m === 'POST') { const k = JSON.parse(r.request().postData()).key; st.liveDl[k] = (st.liveDl[k] || 0) + 1; return j({ count: st.liveDl[k] }); } return j(st.liveDl); }
    if (p.endsWith('/comments')) return m === 'POST' ? j([{ id: 9 }], 201) : j([{ id: 1, name: 'Ali', body: 'great', avatar: '', created_at: new Date().toISOString() }]);
    if (p.endsWith('/rpc/rate_game')) { return j(null, 204 === 0 ? 204 : 200); }
    if (/\/functions\/v1\/staff-manager|\/functions\/v1\/manage-staff/.test(p) && m === 'POST') return j({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600 });
    if (p.endsWith('/auth/v1/token')) return j({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600, user: { id: 'u1' } });
    if (p.endsWith('/rpc/is_admin')) return j(st.role === 'admin');
    if (p.endsWith('/rpc/is_staff')) return j(st.role === 'admin' || st.role === 'moderator');
    return j([]);
  });
  await ctx.route('**/data/public.json', r => { calls.push('SNAPSHOT'); if (st.snap === null) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(st.snap) }); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  return { ctx, page, calls, st, errs };
}
const n = (calls, re) => calls.filter(c => re.test(c)).length;
(async () => {
  await new Promise(r => srv.listen(8199, r)); const B = chromium, browser = await B.launch(); const URL = 'http://localhost:8199/';
  for (const [dev, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const tag = dev + ': ';
    // A. snapshot present -> no live stats/counters calls on home; values come from the snapshot
    root = NEW; let t = await mk(browser, { snap: snap(), ctx: { viewport: vp, serviceWorkers: 'block' } });
    await t.page.goto(URL); await t.page.waitForTimeout(2500);
    ok(tag + 'A1 home: 0 game_stats + 0 download-counts calls', n(t.calls, /game_stats|download-counts/) === 0, JSON.stringify(t.calls.filter(c => c !== 'SNAPSHOT')));
    ok(tag + 'A2 snapshot fetched once, items rendered', n(t.calls, /SNAPSHOT/) === 1 && (await t.page.locator('#homeSections .card, #grid .card').count()) >= 4);
    const v = await t.page.evaluate(() => ({ s: Object.keys(STATS).length, re: STATS['Resident Evil 4 Remake'], c: counts['Resident Evil 4 Remake'] }));
    ok(tag + 'A3 STATS/counts filled from snapshot', v.s === 2 && v.re.l === 41 && v.re.d === 3 && v.c === 900, JSON.stringify(v));
    // search
    await t.page.fill('#q', 'resident'); await t.page.waitForTimeout(600);
    const sr = await t.page.evaluate(() => document.body.innerText.includes('Resident Evil 4 Remake'));
    ok(tag + 'A4 search finds the game', sr); await t.page.fill('#q', ''); await t.page.waitForTimeout(300);
    // sections / category tabs
    const tabs = t.page.locator('#tabs button'); const tc = await tabs.count(); let tabOk = tc > 2;
    for (let i = 0; i < Math.min(tc, 5); i++) { await tabs.nth(i).click().catch(() => {}); await t.page.waitForTimeout(200); }
    ok(tag + 'A5 category tabs clickable (' + tc + ')', tabOk && !t.errs.length, t.errs.join('|'));
    // open game page, comments only now
    const cBefore = n(t.calls, /\/comments/); ok(tag + 'A6 no comments request before a game is opened', cBefore === 0);
    await t.page.evaluate(() => { const k = ITEMS.findIndex(x => x.n === 'Resident Evil 4 Remake'); window.__k = k; showDet(k); }); await t.page.waitForTimeout(1200);
    const txt = await t.page.evaluate(() => document.getElementById('dbox').innerText); console.log('DBG', JSON.stringify(txt.slice(0,400)));
    ok(tag + 'A7 game page: comments requested once, shown', n(t.calls, /GET \/rest\/v1\/comments/) === 1 && txt.includes('great'));
    ok(tag + 'A8 game page shows 41 likes, 3 dislikes and 900 downloads', /👍 41/.test(txt) && /👎 3/.test(txt) && /900/.test(txt));
    // game without stats -> zeros, no NaN/undefined
    await t.page.evaluate(() => { closeDet(); showDet(ITEMS.findIndex(x => x.n === 'Celeste')); }); await t.page.waitForTimeout(800);
    const tx2 = await t.page.evaluate(() => document.getElementById('dbox').innerText);
    ok(tag + 'A9 game missing from snapshot shows 0, never NaN/undefined', /👍 0/.test(tx2) && !/NaN|undefined/.test(tx2));
    // like -> rpc + live refresh once
    const pre = t.calls.length; t.st.liveStats = { ...STATS, 'Celeste': [1, 0] };
    await t.page.evaluate(() => react(ITEMS.findIndex(x => x.n === 'Celeste'), 1)); await t.page.waitForTimeout(1200);
    const after = t.calls.slice(pre); const tx3 = await t.page.evaluate(() => document.getElementById('soc') ? document.getElementById('soc').innerText : '');
    ok(tag + 'A10 like: rate_game + one live game_stats, new total shown', n(after, /rate_game/) === 1 && n(after, /GET \/rest\/v1\/game_stats/) === 1 && /👍 1/.test(tx3), JSON.stringify(after));
    // download counter
    await t.page.evaluate(() => { cdKey = 'GTA V'; cdHit = false; hit('GTA V') }); await t.page.waitForTimeout(800);
    const gta = await t.page.evaluate(() => counts['GTA V']);
    ok(tag + 'A11 download: POST sent, counter 650 -> 651', gta === 651 && n(t.calls, /POST \/functions\/v1\/download-counts/) === 1, String(gta));
    ok(tag + 'A12 no JS errors', !t.errs.length, t.errs.join('|')); await t.ctx.close();
    // B. snapshot missing / C. stale / D. snapshot without counters -> live calls, correct values
    for (const [lbl, sn] of [['B missing (404)', null], ['C stale (3 days)', snap({ at: new Date(Date.now() - 72 * 3600e3).toISOString() })], ['D no stats/dl fields', (() => { const s = snap(); delete s.stats; delete s.dl; return s })()], ['E malformed stats', snap({ stats: { 'GTA V': [1] }, dl: 'x' })]]) {
      t = await mk(browser, { snap: sn, ctx: { viewport: vp, serviceWorkers: 'block' } }); await t.page.goto(URL); await t.page.waitForTimeout(2500);
      const vv = await t.page.evaluate(() => ({ re: (STATS['Resident Evil 4 Remake'] || {}).l, c: counts['Resident Evil 4 Remake'] }));
      const live = n(t.calls, /GET \/rest\/v1\/game_stats/) >= 1 && n(t.calls, /GET \/functions\/v1\/download-counts/) >= 1;
      ok(tag + lbl + ': falls back to live stats + counters, right values', live && vv.re === 41 && vv.c === 900, JSON.stringify(vv)); ok(tag + lbl + ': no JS errors', !t.errs.length, t.errs.join('|')); await t.ctx.close();
    }
    // F. admin session -> snapshot ignored, live data, gear visible, panel opens
    t = await mk(browser, { snap: snap(), ctx: { viewport: vp, serviceWorkers: 'block' } });
    await t.page.addInitScript(() => localStorage.setItem('zsb', JSON.stringify({ a: 'tok', r: 'ref', e: Date.now() + 3600e3 })));
    await t.page.goto(URL); await t.page.waitForTimeout(2500);
    ok(tag + 'F1 admin: live game_stats + download-counts, snapshot not fetched', n(t.calls, /GET \/rest\/v1\/game_stats/) >= 1 && n(t.calls, /GET \/functions\/v1\/download-counts/) >= 1 && n(t.calls, /SNAPSHOT/) === 0, JSON.stringify([...new Set(t.calls)]));
    ok(tag + 'F2 admin gear visible', await t.page.locator('#gear').isVisible());
    await t.page.locator('#gear').click(); await t.page.waitForTimeout(500);
    ok(tag + 'F3 admin panel opens + stats drawn', await t.page.evaluate(() => document.getElementById('adm').classList.contains('on') && document.body.classList.contains('adm') && document.getElementById('adstats').innerText.length > 0)); await t.ctx.close();
    // G. login flow (admin and moderator) through the UI
    for (const role of ['admin', 'moderator']) {
      t = await mk(browser, { snap: snap(), role, ctx: { viewport: vp, serviceWorkers: 'block' } }); await t.page.goto(URL); await t.page.waitForTimeout(1500);
      await t.page.evaluate(() => openAdm()); await t.page.fill('#lem', 'a@b.c'); await t.page.fill('#pw', 'secret'); await t.page.evaluate(() => login()); await t.page.waitForTimeout(1200);
      console.log('CALLS', JSON.stringify(t.calls.filter(c=>/auth|rpc|admins/.test(c)))); const dbg = await t.page.evaluate(() => JSON.stringify({adm: document.body.className, on: document.getElementById('adm').className, role: ROLE, sess: !!sess(), toast: (document.querySelector('.toast,#toast')||{}).innerText})); ok(tag + 'G login as ' + role + ': panel open, gear visible ' + dbg, await t.page.evaluate(() => document.body.classList.contains('adm') && document.getElementById('adm').classList.contains('on')) && await t.page.locator('#gear').isVisible(), t.errs.join('|')); await t.ctx.close();
    }
    // H. site-user login does not switch the page to live data
    t = await mk(browser, { snap: snap(), ctx: { viewport: vp, serviceWorkers: 'block' } }); await t.page.goto(URL); await t.page.waitForTimeout(1500);
    await t.page.evaluate(() => { openAcc(); document.getElementById('aem').value = 'u@x.y'; document.getElementById('apw').value = 'pw'; doLogin(); }); await t.page.waitForTimeout(1000);
    ok(tag + 'H site-user login ok, no JS errors', await t.page.evaluate(() => !!usSess()) && !t.errs.length, t.errs.join('|')); await t.ctx.close();
  }
  // J. request-count comparison: OLD (cf-preview) vs NEW (perf-cdn-stats), one home visit + one game opened, same mocked backend
  const count = async r => { root = r; const t = await mk(browser, { snap: snap(), ctx: { serviceWorkers: 'block' } }); await t.page.goto(URL); await t.page.waitForTimeout(2500); const h = t.calls.filter(c => c !== 'SNAPSHOT').length; await t.page.evaluate(() => showDet(0)); await t.page.waitForTimeout(1000); const all = t.calls.filter(c => c !== 'SNAPSHOT'); await t.ctx.close(); return { home: h, afterGame: all.length, gs: n(all, /game_stats/), dl: n(all, /download-counts/), cm: n(all, /comments/) }; };
  const o = await count(OLD), nw = await count(NEW); console.log('COUNT old', JSON.stringify(o), 'new', JSON.stringify(nw));
  ok('J1 new version makes fewer Supabase requests than the old one', nw.home < o.home && o.gs === 1 && o.dl === 1 && nw.gs === 0 && nw.dl === 0 && nw.cm === o.cm, JSON.stringify({ o, nw }));
  // I. Service worker + cache after the version change (old v18 site -> new v20 site on the same origin)
  root = OLD; const ctx = await browser.newContext(); const t2 = { calls: [] };
  const sw = async p => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: !!(r && r.active), keys: await caches.keys() } });
  const page = await ctx.newPage(); const jsonVer = { v: 1 };
  await ctx.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  let body = snap({ rev: 'one' }); await ctx.route('**/data/public.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
  await page.goto(URL); await page.waitForTimeout(2500); await page.reload(); await page.waitForTimeout(1500);
  let s1 = await sw(page); ok('I1 old version installs v18 cache', s1.active && s1.keys.includes('ze-zero-pwa-v18'), JSON.stringify(s1.keys));
  root = NEW; await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update() }); await page.waitForTimeout(2500); await page.reload(); await page.waitForTimeout(2500);
  let s2 = await sw(page); ok('I2 new version activates v20 and removes v18', s2.keys.includes('ze-zero-pwa-v20') && !s2.keys.includes('ze-zero-pwa-v18'), JSON.stringify(s2.keys));
  const js = await page.evaluate(() => fetch('/assets/js/ze-core.js').then(r => r.text()).then(t => t.includes('loadCountsLive')));
  ok('I3 page now runs the NEW ze-core.js (not a stale cached one)', js);
  const cached = await page.evaluate(async () => { const c = await caches.open('ze-zero-pwa-v20'); return (await c.keys()).map(r => r.url).filter(u => /public\.json/.test(u)).length });
  ok('I4 public.json is never stored by the service worker', cached === 0);
  body = snap({ rev: 'two', stats: { 'GTA V': [99, 9] } }); const fresh = await page.evaluate(() => fetch('/data/public.json', { cache: 'no-store' }).then(r => r.json()).then(j => j.rev));
  ok('I5 a refreshed snapshot is served immediately (no stale SW copy)', fresh === 'two', fresh);
  await page.context().setOffline(true); await page.reload().catch(() => {}); await page.waitForTimeout(1500);
  const offCards = await page.evaluate(() => ({ cards: document.querySelectorAll('#homeSections .card, #grid .card').length, ls: !!localStorage.getItem('ze_items_cache_v1') })).catch(() => ({ cards: -1 })); ok('I6 offline reload shows the page AND the game cards', offCards.cards >= 4, JSON.stringify(offCards)); await ctx.close();
  await browser.close(); srv.close();
  const f = res.filter(r => r[0] === 'FAIL'); console.log(`\nTOTAL ${res.length} checks, ${f.length} failed`); process.exit(f.length ? 1 : 0);
})();
