// Read-only post-deploy checks of the LIVE site. All non-GET requests to Supabase and the visit tracker are blocked, so no visit/like/download is recorded.
import { chromium } from "playwright";
const BASE = "https://zero3p.github.io"; const out = []; let bad = 0;
const log = (n, ok, d = "") => { out.push(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) bad++; console.log(`RESULT ${ok ? "PASS" : "FAIL"} ${n} ${d}`); };
const sw = await (await fetch(BASE + "/service-worker.js", { cache: "no-store" })).text();
log("live service-worker.js cache name", /CACHE_NAME = 'ze-zero-pwa-v18'/.test(sw), (/CACHE_NAME = '([^']+)'/.exec(sw) || [])[1]);
const core = await (await fetch(BASE + "/assets/js/ze-core.js", { cache: "no-store" })).text();
log("live ze-core.js has the gp fix", core.includes("replace(/\\/{2,}/g,'/')"));
const browser = await chromium.launch();
const cases = [["broken /game//gta-v", "/?gp=/game//gta-v", "/game/gta-v/", /GTA V/], ["generated encoded link", "/?gp=%2Fgame%2Fgta-v%2F", "/game/gta-v/", /GTA V/], ["no trailing slash", "/?gp=/game/gta-v", "/game/gta-v/", /GTA V/], ["other game //saros", "/?gp=/game//saros", "/game/saros/", /Saros|SAROS/i], ["static page /game/gta-v/", "/game/gta-v/", "/game/gta-v/", /GTA V/], ["static page /game/saros/", "/game/saros/", "/game/saros/", /Saros/i], ["non-existent game", "/?gp=/game//no-such-game", "/game/no-such-game/", /Page not found|الصفحة غير موجودة/], ["junk //evil.com", "/?gp=//evil.com/game/x/", "/", /ZERO|زيرو/], ["plain home", "/", "/", /ZERO|زيرو/]];
for (const [dev, vp] of [["desktop", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.route(/supabase\.co/, (r) => { const q = r.request(); if (q.method() !== "GET" || /track-visit/.test(q.url())) return r.abort(); r.continue(); });
  await ctx.route(/pagead2|googlesyndication|doubleclick/, (r) => r.abort());
  for (const [lbl, q, want, txt] of cases) {
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); const nav = [];
    p.on("request", (r) => { if (r.isNavigationRequest() && r.frame() === p.mainFrame()) nav.push(new URL(r.url()).pathname + new URL(r.url()).search); });
    await p.goto(BASE + q, { waitUntil: "load", timeout: 40000 }).catch(() => {}); await p.waitForTimeout(5000);
    const t = await p.evaluate(() => document.body.innerText); const path = new URL(p.url()).pathname;
    log(`${dev} ${lbl}`, path === want && txt.test(t) && !errs.length && nav.length <= 2, `path=${path} navigations=${JSON.stringify(nav)} jsErrors=${errs.length}`); await p.close();
  }
  const h = await ctx.newPage(); await h.goto(BASE + "/", { waitUntil: "load" }); await h.waitForTimeout(5000); await h.reload({ waitUntil: "load" }); await h.waitForTimeout(3000);
  const info = await h.evaluate(async () => ({ cards: document.querySelectorAll(".card").length, keys: await caches.keys(), ctl: !!navigator.serviceWorker.controller }));
  log(`${dev} home cards + service worker cache`, info.cards >= 50 && info.keys.includes("ze-zero-pwa-v18") && !info.keys.some((k) => k !== "ze-zero-pwa-v18"), JSON.stringify(info)); await ctx.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
