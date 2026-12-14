import test from "node:test";
import assert from "node:assert/strict";
import { createHandler, SITE_ORIGIN, LIMITS, ckey, clientIp } from "../supabase/functions/download-counts/handler.ts";

const PUB = "pub-key";
function setup(items, opts = {}) {
  let t = 1_000_000, pages = [], incs = [], catalogCalls = 0, counts = {};
  const fetchMock = async (url, init = {}) => {
    if (String(url).includes("/rpc/") && opts.failRpc && opts.failRpc.n-- > 0) return new Response("db down", { status: 500 });
    const u = String(url);
    if (u.includes("/rest/v1/items")) {
      catalogCalls++; const q = new URL(u).searchParams;
      const lim = +q.get("limit"), off = +q.get("offset"); pages.push([off, lim]);
      return new Response(JSON.stringify(items.slice(off, off + lim)));
    }
    if (u.includes("/rpc/increment_download_count")) {
      const k = JSON.parse(init.body).p_game_key; incs.push(k); counts[k] = (counts[k] || 0) + 1;
      return new Response(JSON.stringify(counts[k]));
    }
    if (u.includes("/rest/v1/download_counts")) return new Response(JSON.stringify(Object.entries(counts).map(([game_key, count]) => ({ game_key, count }))));
    return new Response("x", { status: 500 });
  };
  const h = createHandler({ url: "https://x.supabase.co", publishableKey: PUB, secretKey: "sb_secret_z" }, { fetch: fetchMock, now: () => t, log: (...a) => (opts.logs || []).push(a.join(" ")) });
  const post = (key, o = {}) => h(new Request("https://f/x", { method: "POST",
    headers: { origin: SITE_ORIGIN, apikey: PUB, ...(o.hdrs || { "x-forwarded-for": o.ip || "1.1.1.1" }) },
    body: o.raw ?? JSON.stringify({ key }) }));
  return { h, post, pages, incs, advance: (ms) => (t += ms), calls: () => catalogCalls, counts };
}
const items = [{ n: "God of War", a: null }, { n: "A.B/C", a: null }, { n: "Hidden", a: "true" }, ...Array.from({ length: 40 }, (_, i) => ({ n: "G" + i, a: null }))];

test("real download is counted", async () => {
  const s = setup(items); const r = await s.post("God of War");
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true, count: 1 }); assert.deepEqual(s.incs, ["God of War"]);
});
test("names with special chars use the site's ckey form", async () => {
  const s = setup(items); assert.equal(ckey("A.B/C"), "A_B_C");
  assert.equal((await s.post("A_B_C")).status, 200);
  assert.equal((await s.post("A.B/C", { ip: "2.2.2.2" })).status, 404);
});
test("unknown / invented keys are rejected and never written", async () => {
  const s = setup(items);
  for (const k of ["nope", "x".repeat(150), "God of War ", "god of war"]) {
    const r = await s.post(k); if (k === "God of War ") assert.equal(r.status, 200); else assert.equal(r.status, 404);
  }
  assert.deepEqual(s.incs, ["God of War"]);
});
test("archived game is rejected", async () => { const s = setup(items); assert.equal((await s.post("Hidden")).status, 404); assert.equal(s.incs.length, 0); });
test("same visitor + same game repeated is limited, then allowed after window", async () => {
  const s = setup(items);
  assert.equal((await s.post("God of War")).status, 200);
  const r = await s.post("God of War"); assert.equal(r.status, 429); assert.ok(r.headers.get("retry-after"));
  s.advance(LIMITS.sameKeyMs + 1); assert.equal((await s.post("God of War")).status, 200);
  assert.equal(s.incs.length, 2);
});
test("another visitor is unaffected by someone else's limit", async () => {
  const s = setup(items); await s.post("God of War"); await s.post("God of War");
  assert.equal((await s.post("God of War", { ip: "9.9.9.9" })).status, 200);
});
test("one visitor cycling many games is capped per window", async () => {
  const s = setup(items); const codes = [];
  for (let i = 0; i < 35; i++) codes.push((await s.post("G" + i)).status);
  assert.equal(codes.filter((c) => c === 200).length, LIMITS.perIpMax);
  assert.equal(codes[LIMITS.perIpMax], 429);
  s.advance(LIMITS.perIpWindowMs + 1); assert.equal((await s.post("G14")).status, 200);
});
test("catalog is cached between requests", async () => {
  const s = setup(items); await s.post("G1"); await s.post("G2"); assert.equal(s.calls(), 1);
  s.advance(LIMITS.catalogTtlMs + 1); await s.post("G3", { ip: "3.3.3.3" }); assert.equal(s.calls(), 2);
});
test("malformed input rejected", async () => {
  const s = setup(items);
  for (const raw of ["not json", "[]", "null", JSON.stringify({}), JSON.stringify({ key: 5 }), JSON.stringify({ key: "  " }), JSON.stringify({ key: ["God of War"] })])
    assert.equal((await s.post(null, { raw })).status, 400, raw);
  assert.equal((await s.post(null, { raw: JSON.stringify({ key: "a".repeat(5000) }) })).status, 413);
  assert.equal(s.incs.length, 0);
});
test("origin, api key and method checks", async () => {
  const s = setup(items);
  const bad = (headers, method = "POST") => s.h(new Request("https://f/x", { method, headers, body: method === "POST" ? JSON.stringify({ key: "G1" }) : undefined }));
  assert.equal((await bad({ origin: "https://evil.com", apikey: PUB })).status, 403);
  assert.equal((await bad({ apikey: PUB })).status, 403);
  assert.equal((await bad({ origin: SITE_ORIGIN, apikey: "wrong" })).status, 401);
  assert.equal((await bad({ origin: SITE_ORIGIN, apikey: PUB }, "DELETE")).status, 405);
  assert.equal(s.incs.length, 0);
});
test("GET returns counts unchanged; OPTIONS ok", async () => {
  const s = setup(items); await s.post("G1");
  const r = await s.h(new Request("https://f/x", { headers: { origin: SITE_ORIGIN, apikey: PUB } }));
  assert.deepEqual(await r.json(), { G1: 1 });
  assert.equal((await s.h(new Request("https://f/x", { method: "OPTIONS" }))).status, 204);
});
test("catalog failure fails closed (nothing counted)", async () => {
  const h = createHandler({ url: "u", publishableKey: PUB, secretKey: "sb_secret_z" }, { fetch: async () => new Response("e", { status: 500 }), now: () => 1 });
  const r = await h(new Request("https://f/x", { method: "POST", headers: { origin: SITE_ORIGIN, apikey: PUB }, body: JSON.stringify({ key: "G1" }) }));
  assert.equal(r.status, 502);
});

test("limit is 30 per minute", () => assert.equal(LIMITS.perIpMax, 30));
test("catalog is paged: >1000 and >5000 games are all valid keys", async () => {
  const big = Array.from({ length: 6200 }, (_, i) => ({ n: "Game" + i, a: null }));
  const s = setup(big);
  assert.equal((await s.post("Game0")).status, 200);
  assert.equal((await s.post("Game5999", { ip: "2.2.2.2" })).status, 200);
  assert.equal((await s.post("Game6199", { ip: "3.3.3.3" })).status, 200);
  assert.equal((await s.post("Game6200", { ip: "4.4.4.4" })).status, 404);
  assert.deepEqual(s.pages.map((p) => p[0]), [0, 1000, 2000, 3000, 4000, 5000, 6000]);
});
test("exact multiple of page size ends with an empty page", async () => {
  const s = setup(Array.from({ length: 2000 }, (_, i) => ({ n: "G" + i, a: null })));
  assert.equal((await s.post("G1999")).status, 200); assert.equal(s.pages.length, 3);
});
test("client IP: cf-connecting-ip wins; spoofed leading x-forwarded-for entries are ignored", () => {
  const r = (h) => new Request("https://f/x", { headers: h });
  assert.equal(clientIp(r({ "cf-connecting-ip": "5.5.5.5", "x-forwarded-for": "6.6.6.6" })), "5.5.5.5");
  assert.equal(clientIp(r({ "x-forwarded-for": "6.6.6.6, 7.7.7.7, 8.8.8.8" })), "8.8.8.8");
  assert.equal(clientIp(r({})), "unknown");
});
test("rotating a fake leading x-forwarded-for does not bypass the same-game limit", async () => {
  const s = setup(items);
  const mk = (fake) => ({ hdrs: { "x-forwarded-for": fake + ",9.9.9.9" } });
  assert.equal((await s.post("G1", mk("1.0.0.1"))).status, 200);
  assert.equal((await s.post("G1", mk("1.0.0.2"))).status, 429);
  assert.equal((await s.post("G1", mk("1.0.0.3"))).status, 429);
});
test("errors are logged without keys or secrets", async () => {
  const logs = []; const SECRET = "sb_secret_SUPERSECRETVALUE123";
  const f = async (u) => String(u).includes("/rpc/")
    ? new Response("boom " + SECRET + " eyJhbGciOiJIUzI1NiJ9.abcdefghijk.sig", { status: 500 })
    : new Response(JSON.stringify([{ n: "G1", a: null }]));
  const h = createHandler({ url: "https://x", publishableKey: PUB, secretKey: SECRET }, { fetch: f, now: () => 1, log: (...a) => logs.push(a.join(" ")) });
  const r = await h(new Request("https://f/x", { method: "POST", headers: { origin: SITE_ORIGIN, apikey: PUB }, body: JSON.stringify({ key: "G1" }) }));
  assert.equal(r.status, 502);
  const out = logs.join("\n"); assert.ok(out.includes("500")); assert.ok(!out.includes("SUPERSECRET")); assert.ok(!out.includes("eyJhbGci"));
  assert.ok(!(await r.clone().text()).includes("SUPERSECRET"));
});

test("failed save does not consume the limits; retry right away is counted once", async () => {
  const opts = { failRpc: { n: 2 } }; const s = setup(items, opts);
  assert.equal((await s.post("G1")).status, 502);
  assert.equal((await s.post("G1")).status, 502);
  assert.equal(s.incs.length, 0);
  assert.equal((await s.post("G1")).status, 200);       // retry succeeded immediately
  assert.equal((await s.post("G1")).status, 429);        // now the 30s limit applies
  assert.equal(s.incs.length, 1);
});
test("failed saves do not count toward the per-minute cap", async () => {
  const opts = { failRpc: { n: 40 } }; const s = setup(items, opts);
  for (let i = 0; i < 40; i++) assert.equal((await s.post("G" + (i % 40))).status, 502);
  assert.equal((await s.post("G1")).status, 200);
});
test("network error on save also leaves limits untouched", async () => {
  let boom = true;
  const h = createHandler({ url: "u", publishableKey: PUB, secretKey: "sb_secret_z" }, { now: () => 1, log: () => {}, fetch: async (u) => {
    if (String(u).includes("/rpc/")) { if (boom) { boom = false; throw new Error("net"); } return new Response("7"); }
    return new Response(JSON.stringify([{ n: "G1", a: null }])); } });
  const p = () => h(new Request("https://f/x", { method: "POST", headers: { origin: SITE_ORIGIN, apikey: PUB, "cf-connecting-ip": "1.2.3.4" }, body: JSON.stringify({ key: "G1" }) }));
  assert.equal((await p()).status, 502); assert.equal((await p()).status, 200);
});
test("two simultaneous requests for the same visitor+game count once", async () => {
  const s = setup(items); const [a, b] = await Promise.all([s.post("G1"), s.post("G1")]);
  assert.deepEqual([a.status, b.status].sort(), [200, 429]); assert.equal(s.incs.length, 1);
});
const padded = [{ n: "Pad Game ", a: null }, { n: " Lead.Dot", a: null }, { n: "Plain", a: null }];
test("catalog trims names: padded game is accepted and counted under the site's own key", async () => {
  const s = setup(padded);
  assert.equal((await s.post("Pad Game ")).status, 200);          // site sends ckey(name) untrimmed
  assert.equal((await s.post("Pad Game", { ip: "2.2.2.2" })).status, 200); // trimmed form also valid
  assert.deepEqual(s.incs, ["Pad Game ", "Pad Game "]);           // stored exactly as site reads it
  assert.equal((await s.post(" Lead_Dot", { ip: "3.3.3.3" })).status, 200);
  assert.equal(s.incs[2], " Lead_Dot");
  assert.equal(ckey(" Lead.Dot"), " Lead_Dot");
});
test("trimming does not loosen validation", async () => {
  const s = setup(padded);
  assert.equal((await s.post("pad game")).status, 404);
  assert.equal((await s.post("Pad  Game")).status, 404);
  assert.equal((await s.post("   ")).status, 400);
  assert.equal((await s.post("Plain")).status, 200);
});
