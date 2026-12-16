// Read-only checks of the Cloudflare PREVIEW (pages.dev). No writes anywhere.
import { chromium, devices } from "playwright";
const BASE = (process.env.PREVIEW_URL || "").replace(/\/+$/, "");
if (!/^https:\/\/[a-z0-9.-]+\.pages\.dev$/.test(BASE)) throw new Error("PREVIEW_URL must be a pages.dev URL");
const out = []; const log = (k, v) => { out.push([k, v]); console.log("RESULT", k, "=>", typeof v === "string" ? v : JSON.stringify(v)); };

// 1) HTTP checks
async function head(path, init) { const r = await fetch(BASE + path, init); return r; }
for (const p of ["/", "/manifest.webmanifest", "/service-worker.js", "/robots.txt", "/sitemap.xml", "/ads.txt", "/404.html", "/privacy/", "/terms/", "/about/", "/contact/"]) {
  const r = await head(p); log("http " + p, `${r.status} ${r.headers.get("content-type")} cache=${r.headers.get("cache-control")}`);
}
const pj = await head("/data/public.json"); const pjt = await pj.text(); let pjo = {}; try { pjo = JSON.parse(pjt); } catch {}
log("public.json", `${pj.status} bytes=${pjt.length} v=${pjo.v} items=${(pjo.items || []).length} cats=${(pjo.categories || []).length} logos=${(pjo.logos || []).length} theme=${pjo.theme == null ? "null" : "set"} thumbs=${(pjo.thumbs || []).length} age_h=${((Date.now() - Date.parse(pjo.at)) / 36e5).toFixed(1)} cache=${pj.headers.get("cache-control")} etag=${pj.headers.get("etag")}`);
const pj2 = await head("/data/public.json", { headers: { "If-None-Match": pj.headers.get("etag") || "" } }); log("public.json conditional", pj2.status);
const pj3 = await head("/data/public.json"); log("public.json cf-cache-status 2nd", pj3.headers.get("cf-cache-status"));
const leak = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.|sb_secret_|service_role/.test(pjt); log("public.json secret scan", leak ? "LEAK" : "clean");
const th = (pjo.thumbs || [])[0]; if (th) { const r = await head(`/assets/thumbs/${th}.webp`); log("thumb sample", `${r.status} ${r.headers.get("content-type")} ${r.headers.get("content-length")}B cache=${r.headers.get("cache-control")}`); }
{ const st = pjo.stats || null, dl = pjo.dl || null;
  const flat = dl && Object.values(dl).every((v) => typeof v === "number" && v >= 0), pairs = st && Object.values(st).every((a) => Array.isArray(a) && a.length === 2 && a.every((x) => Number.isFinite(x) && x >= 0));
  log("public.json stats/dl", `stats=${st ? Object.keys(st).length : "absent"} pairsOk=${pairs} dl=${dl ? Object.keys(dl).length : "absent"} flatNumbers=${flat} sumDl=${dl ? Object.values(dl).reduce((a, b) => a + b, 0) : 0}`);
  const OLD = (process.env.OLD_URL || "").replace(/\/+$/, "");
  if (/^https:\/\/[a-z0-9.-]+\.pages\.dev$/.test(OLD)) { const o = await (await fetch(OLD + "/data/public.json")).json().catch(() => null);
    if (o && Array.isArray(o.items)) { const a = new Set(o.items.map((x) => x.id)), b = new Set(pjo.items.map((x) => x.id)); const miss = [...a].filter((x) => !b.has(x)), extra = [...b].filter((x) => !a.has(x));
      log("public.json games vs previous preview", `old=${a.size} new=${b.size} missingInNew=${JSON.stringify(miss)} addedInNew=${JSON.stringify(extra)} namesEqual=${JSON.stringify(o.items.map((x) => x.data.n)) === JSON.stringify(pjo.items.map((x) => x.data.n))}`); } } }
const hh = (await (await head("/")).text()); log("hardcoded github.io in index.html", (hh.match(/zero3p\.github\.io/g) || []).length);

// 2) internal link crawl (HEAD/GET up to 200 links)
const browser = await chromium.launch();
const links = new Set();
{
  const ctx = await browser.newContext(); const pg = await ctx.newPage();
  await pg.goto(BASE + "/", { waitUntil: "networkidle" }).catch(() => {});
  for (const h of await pg.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")))) {
    if (!h || h.startsWith("#") || /^(mailto|tel|javascript):/.test(h)) continue;
    try { const u = new URL(h, BASE + "/"); if (u.origin === BASE) links.add(u.pathname); } catch {}
  }
  await ctx.close();
}
const bad = []; let n = 0;
for (const l of [...links].slice(0, 200)) { n++; const r = await fetch(BASE + l).catch(() => ({ status: 0 })); if (r.status >= 400 || r.status === 0) bad.push(l + " " + r.status); }
log("internal links checked", `${n} (unique on home: ${links.size}) bad=${JSON.stringify(bad)}`);

// 3) browser flows, phone + desktop
const profiles = { desktop: { viewport: { width: 1366, height: 800 } }, phone: devices["iPhone 13"] };
for (const [name, prof] of Object.entries(profiles)) {
  const ctx = await browser.newContext({ ...prof, serviceWorkers: "allow" });
  const pg = await ctx.newPage();
  const errs = [], blocked = [], reqs = { statsCalls: 0, dlCalls: 0, sbItems: 0, sbOther: 0, publicJson: 0, thumbs: 0, thumbBad: 0, originals: 0 };
  pg.on("pageerror", (e) => errs.push(String(e).slice(0, 120)));
  pg.on("console", (m) => { if (m.type() === "error") { const t = m.text().slice(0, 140); (/CORS|Access-Control|net::ERR_FAILED|Failed to load resource/.test(t) ? blocked : errs).push(t); } });
  pg.on("request", (q) => { const u = q.url(); if (u.includes("/rest/v1/game_stats")) reqs.statsCalls++; if (u.includes("/functions/v1/download-counts")) reqs.dlCalls++; });
  pg.on("response", (r) => { const u = r.url();
    if (u.includes("supabase.co/rest/v1/items")) reqs.sbItems++; else if (u.includes("supabase.co")) reqs.sbOther++;
    if (u.endsWith("/data/public.json")) reqs.publicJson++;
    if (u.includes("/assets/thumbs/")) { reqs.thumbs++; if (r.status() >= 400) reqs.thumbBad++; }
    if (u.includes("/storage/v1/object/public/covers/")) reqs.originals++; });
  const t0 = Date.now();
  await pg.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
  await pg.waitForTimeout(2500);
  const loadMs = Date.now() - t0;
  const home = await pg.evaluate(() => { const imgs = [...document.querySelectorAll("img")].filter((i) => i.closest("a,.card,[class*=card]")); return { cards: document.querySelectorAll(".card,[class*=gcard],[class*=game-card]").length, imgs: imgs.length, loaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length, webp: imgs.filter((i) => /\.webp/.test(i.currentSrc || i.src)).length, broken: imgs.filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).length, title: document.title }; });
  log(`${name} home`, { loadMs, ...home, reqs, jsErrors: errs, corsBlocked: blocked.length });
  const sw = await pg.evaluate(async () => { if (!navigator.serviceWorker) return "unsupported"; const r = await navigator.serviceWorker.getRegistration(); return r ? { scope: r.scope, active: !!r.active, state: r.active && r.active.state } : "none"; });
  log(`${name} serviceWorker`, sw);
  const man = await pg.evaluate(() => { const l = document.querySelector('link[rel="manifest"]'); return l ? l.href : null; }); log(`${name} manifest link`, man);
  // search
  const sInput = await pg.$('input[type="search"], input[placeholder*="بحث"], #q, #search, input[name="q"]');
  if (sInput) { await sInput.fill("resident"); await pg.waitForTimeout(1500); const res = await pg.evaluate(() => document.querySelectorAll(".card,[class*=gcard],[class*=game-card],[class*=suggest] a,[class*=result] a").length); log(`${name} search 'resident'`, `visible results/cards=${res}`); await sInput.fill(""); }
  else log(`${name} search`, "input not found (selector)");
  // category chips
  const chips = await pg.$$eval("[class*=chip] , .chip, nav a", (els) => els.map((e) => (e.textContent || "").trim()).filter(Boolean).slice(0, 12)); log(`${name} chips/nav`, chips);
  // game page
  const gl = await pg.$eval('a[href*="/game/"]', (a) => a.getAttribute("href")).catch(() => null);
  if (gl) { const g = await ctx.newPage(); const ge = []; g.on("pageerror", (e) => ge.push(String(e).slice(0, 100)));
    const r = await g.goto(new URL(gl, BASE + "/").href, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => ({ status: () => "ERR " + e.message.slice(0, 60) }));
    const info = await g.evaluate(() => ({ h1: (document.querySelector("h1") || {}).textContent, cover: !!document.querySelector("img"), downloadBtn: !!document.querySelector('[class*=download],[id*=download],button,a.btn') })).catch(() => ({}));
    log(`${name} game page ${gl}`, { status: r.status(), ...info, jsErrors: ge }); await g.close(); }
  // thumb fallback: block one thumb and reload
  const ctx2 = await browser.newContext({ ...prof, serviceWorkers: "block" }); const p2 = await ctx2.newPage(); let blockedOne = 0;
  await p2.route("**/assets/thumbs/**", (route) => { if (blockedOne++ < 5) route.fulfill({ status: 404, body: "" }); else route.continue(); });
  await p2.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 }); await p2.waitForTimeout(2500);
  const fb = await p2.evaluate(() => { const imgs = [...document.querySelectorAll("img")]; return { broken: imgs.filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).length, fellBackToOriginal: imgs.filter((i) => /storage\/v1\/object\/public\/covers/.test(i.currentSrc || i.src)).length }; });
  log(`${name} thumb-404 fallback`, { blocked: Math.min(blockedOne, 5), ...fb }); await p2.close(); await ctx2.close();
  // offline via service worker
  if (sw && sw.active) { await ctx.setOffline(true); const p3 = await ctx.newPage(); const ok = await p3.goto(BASE + "/", { timeout: 20000 }).then((r) => r && r.status()).catch((e) => "FAIL " + e.message.slice(0, 50)); await p3.waitForTimeout(1500); log(`${name} offline reload (SW)`, { status: ok, cards: await p3.evaluate(() => document.querySelectorAll(".card,[class*=gcard],[class*=game-card]").length).catch(() => -1) }); await p3.close(); await ctx.setOffline(false); }
  // screenshot
  await pg.screenshot({ path: `shot-${name}.png`, fullPage: false });
  await ctx.close();
}
await browser.close();
console.log("DONE");
