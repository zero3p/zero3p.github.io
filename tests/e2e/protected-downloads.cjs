// Protected downloads still work only through get-links + Turnstile when the catalogue comes from the CDN snapshot. MOCKED Supabase and Turnstile, no network.
//   ROOT=<repo> NODE_PATH=$(npm root -g) node tests/e2e/protected-downloads.cjs
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = process.env.ROOT || process.cwd();
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let fails = 0; const ok = (n, c, d = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, d); };
const REAL = 'https://files.example.test/REAL-FILE-9f3a';
const rows = [{ id: 21, data: { n: 'Protected Game', a: 'Protected Game', c: 'ps5', l: 'en', s: '10 GB', u: '@', up: '@', yr: '2020' } }, { id: 20, data: { n: 'Other Game', a: 'Other Game', c: 'ps4', l: 'en', s: '5 GB', u: '@', yr: '2021' } }];
const cats = [['ps5', 10], ['ps4', 20]].map(([slug, o]) => ({ slug, name_ar: slug.toUpperCase(), name_en: slug.toUpperCase(), color: '#3b82f6', sort_order: o, is_active: true }));
const SITEKEY = '0xAAAAAAAAAAAAAAAAAA';
async function scenario(browser, vp, mode) { // mode: 'ok' | 'stuck' (widget never completes) | 'reject' (server refuses the token)
  const ctx = await browser.newContext({ viewport: vp }); const posts = []; const errs = [];
  await ctx.route(/challenges\.cloudflare\.com/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: `window.turnstile={render:function(sel,o){window.__tsSite=o.sitekey;${mode === 'stuck' ? '' : "setTimeout(function(){o.callback('tok-ok')},60);"}return 7},reset:function(){}};` }));
  await ctx.route(/supabase\.co/, async r => {
    const u = r.request().url(), m = r.request().method(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (/storage\/v1/.test(u)) return r.fulfill({ status: 200, contentType: 'image/webp', headers: cors, body: Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64') });
    const p = u.replace(/^https:\/\/[^/]+/, '').split('?')[0]; const j = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
    if (p.endsWith('/functions/v1/get-links')) {
      const b = JSON.parse(r.request().postData() || '{}');
      if (b.action === 'config') return j({ config: { mode: 'turnstile', seconds: 1, sitekey: SITEKEY, skip_premium: false, protect: true } });
      posts.push(b);
      if (mode === 'reject' || b.token !== 'tok-ok') return j({ error: 'verify' }, 403);
      return j({ links: { u: REAL, up: REAL + '-update' } });
    }
    if (p.endsWith('/rest/v1/items')) return j(rows); if (p.endsWith('/site_categories')) return j(cats); return j([]);
  });
  await ctx.route('**/data/public.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 1, rev: 'r', at: new Date().toISOString(), items: rows, categories: cats, logos: [], theme: null, thumbs: [], stats: {}, dl: {} }) }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8204/', { waitUntil: 'load' }); await page.waitForTimeout(2500);
  const k = await page.evaluate(() => ITEMS.findIndex(o => o.n === 'Protected Game'));
  const pre = await page.evaluate(() => ({ items: JSON.stringify(ITEMS).includes('files.example.test'), dom: document.documentElement.outerHTML.includes('files.example.test'), ls: JSON.stringify(Object.assign({}, localStorage)).includes('files.example.test') }));
  await page.evaluate(k => showDet(k), k); await page.waitForTimeout(500);
  await page.evaluate(k => dvOpen(k, 'u'), k); await page.waitForTimeout(mode === 'ok' ? 3800 : 1800);
  const post = await page.evaluate(() => ({ href: document.getElementById('cdb') && document.getElementById('cdb').getAttribute('href'), dom: document.documentElement.outerHTML.includes('files.example.test'), site: window.__tsSite || null, items: JSON.stringify(ITEMS).includes('files.example.test') }));
  await ctx.close(); return { pre, post, posts, errs };
}
(async () => {
  await new Promise(r => srv.listen(8204, r)); const browser = await chromium.launch();
  for (const [lab, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const a = await scenario(browser, vp, 'ok');
    ok(lab + ' before any check: no real link in ITEMS, DOM or storage (snapshot carries only "@")', !a.pre.items && !a.pre.dom && !a.pre.ls);
    ok(lab + ' Turnstile widget is rendered with the configured site key', a.post.site === SITEKEY, String(a.post.site));
    ok(lab + ' get-links is called with the Turnstile token and the game id', a.posts.length === 1 && a.posts[0].token === 'tok-ok' && a.posts[0].id === 21, JSON.stringify(a.posts));
    ok(lab + ' after the check the download button points to the real link', a.post.href === REAL, String(a.post.href));
    ok(lab + ' the real link is never stored in the catalogue data', !a.post.items);
    ok(lab + ' no JS errors', a.errs.length === 0, a.errs.join('|'));
    const s = await scenario(browser, vp, 'stuck');
    ok(lab + ' widget not completed: no get-links request with links, no real link shown, button inactive', s.posts.length === 0 && !s.post.dom && (s.post.href === '#' || s.post.href === null), JSON.stringify({ posts: s.posts.length, href: s.post.href }));
    const rj = await scenario(browser, vp, 'reject');
    ok(lab + ' server refuses the token: no real link anywhere, button stays inactive', rj.posts.length >= 1 && !rj.post.dom && !rj.post.items && (rj.post.href === '#' || rj.post.href === null), JSON.stringify({ href: rj.post.href }));
  }
  await browser.close(); srv.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
