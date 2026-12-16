// k6 scenario for ZE ZERO: realistic anonymous visitors, STAGING ONLY (synthetic data, free Supabase project).
//   k6 run -e SUPABASE_URL=https://<staging-ref>.supabase.co -e SUPABASE_KEY=<staging anon jwt> \
//          -e FN_KEY=<staging publishable key> -e STAGE=100 -e MODE=baseline loadtest/k6-visitors.js
// STAGE: target concurrent virtual users (100 | 500 | 1000 | 3000 | 5000 | 10000)
// MODE:  baseline  = what the live site does today (items+categories+logos+theme from REST, tracker ping every 60 s)
//        optimized = after perf branches (catalogue comes from a CDN snapshot => not requested from Supabase,
//                    tracker ping every 120 s +-15 s jitter). The CDN itself is NOT part of this test.
// What is NOT covered: static hosting/CDN, cover images (storage), game-media function, login/signup.
import http from "k6/http";
import { check, sleep, group } from "k6";
import { Counter, Trend } from "k6/metrics";

const PROD_REF = "nnzfzmpvmnromnaumujg";
const STAGING_REF = "ghepmsrhuuqicbtbsgoi";
const SB = (__ENV.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = __ENV.SUPABASE_KEY || "";
const FN_KEY = __ENV.FN_KEY || "";
const STAGE = parseInt(__ENV.STAGE || "100", 10);
const MODE = __ENV.MODE || "baseline";
const RAMP = __ENV.RAMP || "1m";
const HOLD = __ENV.HOLD || "4m";
const PING_BASE = MODE === "baseline" ? 60 : 120;
const PING_JIT = MODE === "baseline" ? 0 : 15;
const DELAY = __ENV.DELAY || "45s";
const SKIP_TRACK = __ENV.SKIP_TRACK === "1"; // diagnostic: no track-visit calls (isolates the write path)
const TRACK_FN = (__ENV.TRACK_FN || "track-visit").replace(/[^a-z-]/g, "");
const PINGS = parseInt(__ENV.PINGS || "3", 10);
const STATIC = (__ENV.STATIC_BASE || "").replace(/\/+$/, "");
const STATIC_OK = /^https:\/\/([a-z0-9]+\.)?ze-zero-preview\.pages\.dev$/.test(STATIC);
const ORIGIN = "https://zero3p.github.io"; // the Edge Functions only answer this Origin (sent as a header; no request goes to github.io)

if (!SB || !KEY || !FN_KEY) throw new Error("Set SUPABASE_URL, SUPABASE_KEY and FN_KEY (staging only).");
const CDN = MODE === "cloudflare" || MODE === "cdnstats"; // cdnstats = cloudflare + like totals/download counters read from public.json (no per-visitor calls)
if (CDN && !STATIC_OK) throw new Error("MODE=cloudflare needs STATIC_BASE=https://<id>.ze-zero-preview.pages.dev (the preview only; never github.io)");
if (SB.indexOf(PROD_REF) > -1) throw new Error("Refusing to load-test the PRODUCTION Supabase project.");
if (SB.indexOf(STAGING_REF) < 0) throw new Error("Only the staging project " + STAGING_REF + " may be tested.");

const errors = new Counter("ze_errors");
const homeLoad = new Trend("ze_home_load_ms", true);
const H = { apikey: KEY, Authorization: "Bearer " + KEY };
const HF = { apikey: FN_KEY, Origin: ORIGIN, "Content-Type": "text/plain;charset=UTF-8" };
const HT = { Origin: ORIGIN, "Content-Type": "text/plain;charset=UTF-8" };
const T = (kind, name) => ({ tags: { kind, name } });

export const options = {
  scenarios: {
    visitors: {
      executor: "ramping-vus", startVUs: 0,
      stages: [{ duration: RAMP, target: STAGE }, { duration: HOLD, target: STAGE }, { duration: "30s", target: 0 }],
      gracefulRampDown: "20s",
    },
  },
  thresholds: {
    http_req_failed: [{ threshold: "rate<0.02", abortOnFail: true, delayAbortEval: DELAY }],
    http_req_duration: [{ threshold: "p(95)<2000", abortOnFail: true, delayAbortEval: DELAY }],
    "http_req_duration{kind:rest}": ["p(95)<1500", "p(99)<3000"],
    "http_req_duration{kind:fn}": ["p(95)<2000", "p(99)<4000"],
    "http_req_duration{kind:static}": ["p(95)<1500"],
    ze_home_load_ms: ["p(95)<4000"],
  },
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
};

function trk(url, body, params) { return SKIP_TRACK ? { status: 200 } : http.post(url, body, params); }
const hex = (n) => { let s = ""; while (s.length < n) s += Math.floor(Math.random() * 16).toString(16); return s; };
const rec = (r, label) => { check(r, { [label + " 2xx"]: (x) => x.status >= 200 && x.status < 300 }) || errors.add(1); };

export default function () {
  const visitor = hex(32), session = hex(32);
  const t0 = Date.now();
  let items = [];
  group("open home page", () => {
    if (MODE === "baseline") {
      const r = http.batch([
        ["GET", SB + "/rest/v1/items?select=id,data&order=id.desc", null, Object.assign({ headers: H }, T("rest", "items"))],
        ["GET", SB + "/rest/v1/site_categories?select=*", null, Object.assign({ headers: H }, T("rest", "categories"))],
        ["GET", SB + "/rest/v1/platform_logos?select=*", null, Object.assign({ headers: H }, T("rest", "logos"))],
        ["GET", SB + "/rest/v1/site_settings?select=value&key=eq.site_theme", null, Object.assign({ headers: H }, T("rest", "settings"))],
      ]);
      r.forEach((x) => rec(x, "home rest"));
      try { items = r[0].json().map((x) => x.data); } catch (e) { items = []; }
    } else if (CDN) {
      // static layer from the Cloudflare preview: page shell, CDN snapshot, first screen of WebP thumbnails
      const st = http.batch([
        ["GET", STATIC + "/", null, T("static", "index")],
        ["GET", STATIC + "/data/public.json", null, T("static", "public_json")],
      ]);
      st.forEach((x) => rec(x, "static"));
      let keys = []; let list = [];
      try { const j = st[1].json(); list = (j.items || []).map((x) => x.data); keys = (j.thumbs || []).slice(0, 24); } catch (e) { list = []; }
      items = list.length ? list : Array.from({ length: 367 }, (_, i) => ({ n: "Synthetic Game " + (i + 1) }));
      if (keys.length) rec(http.batch(keys.map((k) => ["GET", STATIC + "/assets/thumbs/" + k + ".webp", null, T("static", "thumb")]))[0], "thumb");
    } else {
      items = Array.from({ length: 367 }, (_, i) => ({ n: "Synthetic Game " + (i + 1) })); // names only; snapshot is served by the CDN
    }
    if (MODE !== "cdnstats") {
      rec(http.get(SB + "/rest/v1/game_stats?select=*", Object.assign({ headers: H }, T("rest", "game_stats"))), "game_stats");
      rec(http.get(SB + "/functions/v1/download-counts", Object.assign({ headers: HF }, T("fn", "download_counts"))), "download-counts");
    }
    rec(trk(SB + "/functions/v1/" + TRACK_FN, JSON.stringify({ visitor, session, event: "view", page_type: "home", page_key: "" }),
      Object.assign({ headers: HT }, T("fn", "track_view"))), "track view");
  });
  homeLoad.add(Date.now() - t0);
  sleep(5 + Math.random() * 10);

  group("browse a few games", () => {
    for (let n = 0; n < 2 + Math.floor(Math.random() * 3); n++) {
      const g = items[Math.floor(Math.random() * items.length)];
      if (!g || !g.n) continue;
      rec(http.get(SB + "/rest/v1/comments?select=*&game=eq." + encodeURIComponent(g.n) + "&order=id.desc&limit=30",
        Object.assign({ headers: H }, T("rest", "comments"))), "comments");
      rec(trk(SB + "/functions/v1/" + TRACK_FN, JSON.stringify({ visitor, session, event: "view", page_type: "game", page_key: g.n }),
        Object.assign({ headers: HT }, T("fn", "track_view"))), "track game view");
      sleep(8 + Math.random() * 20);
    }
  });

  for (let beat = 0; beat < PINGS; beat++) {
    sleep(PING_BASE + (Math.random() * 2 - 1) * PING_JIT);
    rec(trk(SB + "/functions/v1/" + TRACK_FN, JSON.stringify({ visitor, session, event: "ping", page_type: "home", page_key: "" }),
      Object.assign({ headers: HT }, T("fn", "track_ping"))), "track ping");
    if (MODE === "baseline" && beat % 3 === 2) { // live site refreshes logos/theme every 180 s
      rec(http.get(SB + "/rest/v1/platform_logos?select=*", Object.assign({ headers: H }, T("rest", "logos"))), "logos refresh");
    }
  }
}
