// Checks generated static game pages (no JS needed to read them) + that the CTA still reaches the site's game page. Mocked Supabase, no network.
//   ROOT=<site root containing generated game/ pages> NODE_PATH=$(npm root -g) node tests/e2e/static-game-pages.cjs
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = process.env.ROOT; const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/json' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const res = []; const ok = (n, c, d = '') => { res.push(c); console.log(c ? 'PASS' : 'FAIL', n, d); };
const items = JSON.parse(process.env.ITEMS_JSON || '[]');
(async () => {
  await new Promise(r => srv.listen(8197, r)); const B = 'http://localhost:8197'; const browser = await chromium.launch();
  const slugs = fs.readdirSync(path.join(root, 'game'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  for (const [dev, vp] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    // A. static pages WITHOUT JavaScript: content must be in the HTML itself
    const nojs = await browser.newContext({ viewport: vp, javaScriptEnabled: false });
    for (const sl of slugs) {
      const p = await nojs.newPage(); const bad = []; p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(B)) bad.push(r.status() + ' ' + r.url()); });
      await p.goto(B + '/game/' + sl + '/', { waitUntil: 'load' }); const stayed = new URL(p.url()).pathname === '/game/' + sl + '/';
      const t = await p.evaluate(() => document.body.innerText); const h1 = await p.locator('h1').innerText();
      const ctas = await p.locator('a.btn').evaluateAll(a => a.map(x => x.getAttribute('href')));
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      ok(`${dev} [no-JS] ${sl}: stays on its URL, has h1/facts/versions/CTA, no local 404, no horizontal scroll`, stayed && h1.length > 0 && (!/<dl class="facts"/.test(await p.content()) || /مواصفات اللعبة/.test(t)) && /النسخ وروابط التحميل/.test(t) && ctas.some(h => h.includes('?gp=%2Fgame%2F' + sl + '%2F')) && !bad.length && !overflow, JSON.stringify({ stayed, ctas: ctas.length, bad, overflow }));
      if (dev === 'phone' && sl === slugs[0]) await p.screenshot({ path: process.env.SHOT || 'static-phone.png', fullPage: true });
      await p.close();
    }
    await nojs.close();
    // B. with JavaScript: no redirect, no JS errors, structured data parses, CTA opens the site's game page (github.io host mapped to the local server)
    const ctx = await browser.newContext({ viewport: vp }); const errs = [];
    await ctx.route(/^https:\/\/zero3p\.github\.io\//, async r => { const x = await r.fetch({ url: r.request().url().replace('https://zero3p.github.io', B) }); r.fulfill({ response: x }); });
    await ctx.route(/supabase\.co/, r => { const u = r.request().url(), c = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: c }); if (/storage\/v1/.test(u)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: c, body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>' }); r.fulfill({ status: 200, contentType: 'application/json', headers: c, body: JSON.stringify(u.includes('/rest/v1/items') ? items : u.includes('site_categories') ? [{ slug: 'ps5', name_ar: 'PS5', name_en: 'PS5', color: '#3b82f6', sort_order: 1, is_active: true }] : []) }); });
    await ctx.route('**/data/public.json', r => r.fulfill({ status: 404, body: '' }));
    const sl = slugs[0]; const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); const navs = []; p.on('request', r => { if (r.isNavigationRequest() && r.frame() === p.mainFrame()) navs.push(new URL(r.url()).pathname + new URL(r.url()).search) });
    await p.goto(B + '/game/' + sl + '/', { waitUntil: 'load' }); await p.waitForTimeout(2500);
    const ld = await p.evaluate(() => { try { const j = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); return j['@type'] + ':' + j.name } catch (e) { return 'ERR ' + e.message } });
    ok(`${dev} [JS] page does not redirect away, no JS errors, JSON-LD valid`, navs.length === 1 && new URL(p.url()).pathname === '/game/' + sl + '/' && !errs.length && /^VideoGame:/.test(ld), JSON.stringify({ navs, errs, ld }));
    await p.locator('a.btn').first().click(); await p.waitForTimeout(3500);
    const url2 = new URL(p.url()); const txt = await p.evaluate(() => document.body.innerText);
    ok(`${dev} [JS] CTA opens the site's game page with the download section (${sl})`, url2.pathname === '/game/' + sl + '/' && /النسخ وروابط اللعبة|Versions/.test(txt) && !errs.length, url2.pathname + ' ' + errs.join('|'));
    await ctx.close();
  }
  await browser.close(); srv.close(); const f = res.filter(x => !x).length; console.log(`\nTOTAL ${res.length} checks, ${f} failed`); process.exit(f ? 1 : 0);
})();
