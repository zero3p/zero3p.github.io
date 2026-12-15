// k6 scenario for ZE ZERO: realistic anonymous visitors. NEVER point this at production without written approval.
//   k6 run -e SUPABASE_URL=https://<staging-ref>.supabase.co -e SUPABASE_KEY=<staging anon key> \
//          -e STATIC_BASE=https://<staging-static-host> -e STAGE=100 loadtest/k6-visitors.js
// STAGE selects the target number of concurrent virtual users: 100 | 500 | 1000 | 3000 | 5000 | ...
import http from "k6/http";
import { check, sleep, group } from "k6";
import { Counter, Trend } from "k6/metrics";

const PROD_REF = "nnzfzmpvmnromnaumujg";
const SB = (__ENV.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = __ENV.SUPABASE_KEY || "";
const STATIC = (__ENV.STATIC_BASE || "").replace(/\/+$/, "");
const STAGE = parseInt(__ENV.STAGE || "100", 10);

if (!SB || !KEY || !STATIC) throw new Error("Set SUPABASE_URL, SUPABASE_KEY and STATIC_BASE (staging only).");
if (SB.indexOf(PROD_REF) > -1 && __ENV.I_HAVE_WRITTEN_APPROVAL_FOR_PRODUCTION !== "yes") {
  throw new Error("Refusing to load-test the PRODUCTION Supabase project.");
}
if (/(^|\/\/)zero3p\.github\.io/.test(STATIC)) throw new Error("Do not load-test github.io (GitHub Pages terms). Use a staging static host.");

const errors = new Counter("ze_errors");
const homeLoad = new Trend("ze_home_load_ms", true);
const H = { apikey: KEY, Authorization: "Bearer " + KEY };
const sample = (a, n) => a.slice().sort(() => Math.random() - 0.5).slice(0, n);

export const options = {
  scenarios: {
    visitors: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "3m", target: STAGE },          // ramp up
        { duration: "10m", target: STAGE },         // hold
        { duration: "2m", target: 0 },              // ramp down
      ],
      gracefulRampDown: "30s",
    },
  },
  thresholds: {
    http_req_failed: [{ threshold: "rate<0.02", abortOnFail: true, delayAbortEval: "60s" }],  // stop on >2% errors
    http_req_duration: [{ threshold: "p(95)<2000", abortOnFail: true, delayAbortEval: "60s" }],
    "http_req_duration{kind:rest}": ["p(95)<1500", "p(99)<3000"],
    "http_req_duration{kind:fn}": ["p(95)<2000"],
    ze_home_load_ms: ["p(95)<4000"],
  },
  discardResponseBodies: false,
};

function tag(kind) { return { tags: { kind } }; }

export default function () {
  const t0 = Date.now();
  let items = [];
  group("open home page", () => {
    // 1) CDN copy of the public catalogue (what the new site reads); falls back to REST like the browser does
    let r = http.get(STATIC + "/data/public.json", tag("static"));
    let ok = r.status === 200;
    if (ok) { try { items = r.json("items") || []; } catch (e) { ok = false; } }
    if (!ok) {
      r = http.get(SB + "/rest/v1/items?select=id,data&order=id.desc", Object.assign({ headers: H }, tag("rest")));
      check(r, { "items 200": (x) => x.status === 200 }) || errors.add(1);
      try { items = r.json().map((x) => x.data); } catch (e) { items = []; }
    } else { items = items.map((x) => x.data); }
    // 2) data that is not in the snapshot: counters, stats, one visit event
    for (const p of ["/rest/v1/game_stats?select=game,likes,dislikes", "/functions/v1/download-counts"]) {
      const x = http.get(SB + p, Object.assign({ headers: H }, tag(p.indexOf("functions") > -1 ? "fn" : "rest")));
      check(x, { "public data 200": (y) => y.status === 200 }) || errors.add(1);
    }
    const sid = ("00000000000000000000000000000000" + Math.floor(Math.random() * 1e15).toString(16)).slice(-32) + __VU.toString(16).padStart(8, "0");
    http.post(SB + "/functions/v1/track-visit", JSON.stringify({ visitor: sid, session: sid, event: "view", page_type: "home", page_key: "" }),
      { headers: { "Content-Type": "text/plain;charset=UTF-8" }, tags: { kind: "fn" } });
    // 3) first screen of covers (about 12-30 images), thumbnails when they exist
    const covers = sample(items.filter((i) => i && i.img), 24).map((i) => ["GET", i.img, null, { tags: { kind: "img" } }]);
    if (covers.length) http.batch(covers);
  });
  homeLoad.add(Date.now() - t0);
  sleep(5 + Math.random() * 10);

  group("browse a few games", () => {
    for (let n = 0; n < 2 + Math.floor(Math.random() * 3); n++) {
      const g = items[Math.floor(Math.random() * items.length)];
      if (!g || !g.n) continue;
      const name = encodeURIComponent(g.n);
      http.batch([
        ["GET", SB + "/rest/v1/comments?select=*&game=eq." + name + "&order=id.desc&limit=30", null, { headers: H, tags: { kind: "rest" } }],
        ["POST", SB + "/functions/v1/game-media", JSON.stringify({ name: g.n, year: g.yr || "" }), { headers: { "Content-Type": "text/plain;charset=UTF-8" }, tags: { kind: "fn" } }],
      ]);
      sleep(8 + Math.random() * 20);
    }
  });

  // presence heartbeat every ~2 min while the visitor stays (this is what loads record_visit)
  for (let beat = 0; beat < 3; beat++) {
    sleep(110 + Math.random() * 20);
    const sid = ("0000000000000000000000000000" + __VU.toString(16)).slice(-32) + "abcdef00";
    http.post(SB + "/functions/v1/track-visit", JSON.stringify({ visitor: sid, session: sid, event: "ping", page_type: "home", page_key: "" }),
      { headers: { "Content-Type": "text/plain;charset=UTF-8" }, tags: { kind: "fn" } });
  }
}
// Login / signup / comment writes are intentionally NOT in this scenario: run a small separate scenario (<= 20 VUs) on staging.
