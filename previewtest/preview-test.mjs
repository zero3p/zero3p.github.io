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
  // game pages: the 5 formerly-404 slugs + GTA 6 static page (its script redirects to the live github.io site, so that host is stubbed here: nothing is loaded from it)
  const slugs = ["dying-light-the-beast", "silent-hill-f", "captain-tsubasa-2-world-fighters", "spongebob-squarepants-titans-of-the-tide", "aphelion", "grand-theft-auto-vi-gta-6", "saros", "returnal", "hell-is-us", "monster-hunter-wilds-premium-deluxe-edition", "cronos-the-new-dawn", "gta-v"];
  const gp = {};
  for (const sl of slugs) { const r = await fetch(`${BASE}/game/${sl}/`); gp[sl] = r.status; }
  log(`${name} game pages HTTP`, gp);
  { const g = await ctx.newPage(); await g.route(/^https:\/\/zero3p\.github\.io\//, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>live-stub</title>" }));
    const t1 = Date.now(); const r = await g.goto(`${BASE}/game/grand-theft-auto-vi-gta-6/`, { waitUntil: "load", timeout: 30000 }).catch((e) => ({ status: () => "ERR " + e.message.slice(0, 60) }));
    await g.waitForTimeout(1500); log(`${name} GTA6 static page`, { status: r.status(), loadMs: Date.now() - t1, redirectedTo: g.url() }); await g.close(); }
  { const g = await ctx.newPage(); const t1 = Date.now(); // the same URL the static page redirects to, but on THIS site: opens the game details
    await g.goto(`${BASE}/?gp=%2Fgame%2Fgrand-theft-auto-vi-gta-6%2F`, { waitUntil: "load", timeout: 30000 }).catch(() => {}); await g.waitForTimeout(3000);
    log(`${name} ?gp= on preview`, { loadMs: Date.now() - t1, url: g.url().replace(BASE, ""), cards: await g.evaluate(() => document.querySelectorAll(".card").length) }); await g.close(); }
  // old ?gp= links on the preview (repeated slashes, missing slashes, unknown game, junk) - one full navigation each, final path checked
  for (const [lbl, q, want, txt] of [["broken /game//gta-v", "/?gp=/game//gta-v", "/game/gta-v/", /GTA V/], ["correct encoded", "/?gp=%2Fgame%2Fgta-v%2F", "/game/gta-v/", /GTA V/], ["no trailing slash", "/?gp=/game/gta-v", "/game/gta-v/", /GTA V/], ["non-existent game", "/?gp=/game//no-such-game", "/game/no-such-game/", /Page not found|الصفحة غير موجودة/], ["junk //evil.com", "/?gp=//evil.com/game/x/", "/", /ZERO|زيرو/]]) {
    const g = await ctx.newPage(); const nav = []; g.on("request", (r) => { if (r.isNavigationRequest() && r.frame() === g.mainFrame()) nav.push(r.url()); });
    await g.goto(BASE + q, { waitUntil: "load", timeout: 30000 }).catch(() => {}); await g.waitForTimeout(4000);
    const t = await g.evaluate(() => document.body.innerText); const path1 = new URL(g.url()).pathname;
    log(`${name} gp link ${lbl}`, { ok: path1 === want && txt.test(t) && nav.length === 1, path: path1, navigations: nav.length }); await g.close(); }
  // static game pages: readable HTML without JavaScript, no redirect, real data only, CTA stays on this host
  for (const sl of ["ea-sports-fc-27", "ea-sports-fc-27-2", "fc-27", "gta-v", "saros"]) {
    const html = await (await fetch(`${BASE}/game/${sl}/`)).text();
    const g = { title: (/<title>([^<]*)<\/title>/.exec(html) || [])[1], desc: ((/name="description" content="([^"]*)"/.exec(html) || [])[1] || "").length, canon: (/rel="canonical" href="([^"]*)"/.exec(html) || [])[1], robots: /content="index,follow"/.test(html), redirect: /location\.replace/.test(html), h1: /<h1>/.test(html), facts: /class="facts"/.test(html), versions: /النسخ وروابط التحميل/.test(html), ld: /application\/ld\+json/.test(html), cta: /href="https:\/\/preview\.ze-zero-preview\.pages\.dev\/\?gp=/.test(html), realUrlsLeaked: /href="https?:\/\/(?!zero3p|preview\.ze-zero|fonts|www\.youtube)[^"]*(mediafire|mega\.nz|drive\.google|1fichier|gofile|pixeldrain)/i.test(html), bytes: html.length };
    log(`${name} static page ${sl}`, g); }
  { const g = await ctx.newPage(); const errs = []; g.on("pageerror", (e) => errs.push(e.message)); const bad = []; g.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) bad.push(r.status() + " " + r.url().replace(BASE, "")); });
    await g.goto(`${BASE}/game/ea-sports-fc-27-2/`, { waitUntil: "load", timeout: 30000 }); await g.waitForTimeout(2500);
    const stayed = new URL(g.url()).pathname; const ov = await g.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    await g.screenshot({ path: `shot-${name}-fc27-2.png`, fullPage: true });
    const href = await g.locator("a.btn").first().getAttribute("href"); await g.goto(href.replace("https://preview.ze-zero-preview.pages.dev", BASE), { waitUntil: "load", timeout: 30000 }); await g.waitForTimeout(4500);
    log(`${name} static FC27-2 page: stays, then CTA opens site game page`, { ctaHref: href, stayed, overflow: ov, jsErrors: errs.length, bad404: bad, afterCta: new URL(g.url()).pathname, hasVersions: await g.evaluate(() => /النسخ وروابط اللعبة/.test(document.body.innerText)) }); await g.close(); }
  { const r = await fetch(`${BASE}/robots.txt`); log(`${name} robots.txt`, { status: r.status, text: (await r.text()).replace(/\n/g, " | ") }); }
  // thumb fallback: block one thumb and reload
  const ctx2 = await browser.newContext({ ...prof, serviceWorkers: "block" }); const p2 = await ctx2.newPage(); let blockedOne = 0;
  await p2.route("**/assets/thumbs/**", (route) => { if (blockedOne++ < 5) route.fulfill({ status: 404, body: "" }); else route.continue(); });
  await p2.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 }); await p2.waitForTimeout(2500);
  const fb = await p2.evaluate(() => { const imgs = [...document.querySelectorAll("img")]; return { broken: imgs.filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).length, fellBackToOriginal: imgs.filter((i) => /storage\/v1\/object\/public\/covers/.test(i.currentSrc || i.src)).length }; });
  log(`${name} thumb-404 fallback`, { blocked: Math.min(blockedOne, 5), ...fb }); await p2.close(); await ctx2.close();
  // offline: the first load is not controlled by the service worker, so reload once (as a returning visitor), then go offline and reload
  if (sw && sw.active) {
    await pg.reload({ waitUntil: "load" }); await pg.waitForTimeout(2500);
    const swc = await pg.evaluate(() => !!navigator.serviceWorker.controller);
    const online = await pg.evaluate(() => document.querySelectorAll(".card").length);
    await ctx.setOffline(true);
    let st = "ok"; await pg.reload({ waitUntil: "load", timeout: 20000 }).catch((e) => { st = "FAIL " + e.message.slice(0, 60); });
    const cards = await pg.waitForFunction(() => document.querySelectorAll(".card").length >= 4, null, { timeout: 12000 }).then(() => true).catch(() => false);
    const d = await pg.evaluate(() => ({ cards: document.querySelectorAll(".card").length, title: document.title, bodyLen: document.body.innerText.length, cache: !!localStorage.getItem("ze_items_cache_v1") })).catch(() => ({ cards: -1 }));
    log(`${name} offline reload (SW)`, { swControlled: swc, cardsOnline: online, reload: st, cardsShownOffline: cards, ...d }); await ctx.setOffline(false);
  }
  // screenshot
  await pg.screenshot({ path: `shot-${name}.png`, fullPage: false });
  await ctx.close();
}
await browser.close();
console.log("DONE");
