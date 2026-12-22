import test from "node:test";
import assert from "node:assert/strict";
import { plan, validate, revOf, collect, leakScan, HEARTBEAT_MS } from "../scripts/build-public-data.mjs";

const item = (id, n) => ({ id, data: { n, a: n, c: "ps4", img: "https://x.supabase.co/storage/v1/object/public/covers/a.jpg" } });
const body = (k = 30) => ({
  items: Array.from({ length: k }, (_, i) => item(k - i, "Game " + i)),
  categories: [{ slug: "ps4", name_ar: "PS4", name_en: "PS4", color: "#fff", sort_order: 1, is_active: true }],
  logos: [], theme: { p: "red" },
});
const NOW = Date.parse("2026-12-15T00:00:00Z");

test("first run writes the file", () => {
  const r = plan(body(), null, NOW);
  assert.ok(r.file && r.changed);
  const j = JSON.parse(r.file);
  assert.equal(j.v, 1); assert.equal(j.rev, r.rev); assert.equal(j.at, new Date(NOW).toISOString());
  assert.equal(j.items.length, 30);
});

test("unchanged content is not rewritten (no needless commits / Pages builds)", () => {
  const first = JSON.parse(plan(body(), null, NOW).file);
  const again = plan(body(), first, NOW + 60 * 60 * 1000);
  assert.equal(again.file, null); assert.equal(again.changed, false);
});

test("a heartbeat refreshes the timestamp after 6 h without changing the revision", () => {
  const first = JSON.parse(plan(body(), null, NOW).file);
  const hb = plan(body(), first, NOW + HEARTBEAT_MS + 1);
  assert.ok(hb.file); assert.equal(hb.changed, false); assert.equal(JSON.parse(hb.file).rev, first.rev);
});

test("any edit (name, category, image, new or deleted game) changes the revision", () => {
  const base = body(); const r0 = revOf(base);
  const edited = body(); edited.items[0].data.n = "Renamed"; assert.notEqual(revOf(edited), r0);
  const moved = body(); moved.items[1].data.c = "ps5"; assert.notEqual(revOf(moved), r0);
  const added = body(31); assert.notEqual(revOf(added), r0);
  const gone = body(29); assert.notEqual(revOf(gone), r0);
  const img = body(); img.items[2].data.img += "?v=2"; assert.notEqual(revOf(img), r0);
});

test("bad or suspicious data never replaces a good file", () => {
  const prev = JSON.parse(plan(body(100), null, NOW).file);
  assert.throws(() => plan({ ...body(), items: [] }, prev), /items/);
  assert.throws(() => plan({ ...body(), categories: [] }, prev), /categories/);
  assert.throws(() => plan({ ...body(), items: [{ id: "x", data: null }] }, prev), /shape/);
  assert.throws(() => plan(body(10), prev), /refusing/); // dropped from 100 to 10
  assert.doesNotThrow(() => validate(body(60), prev));
});

test("collect() reads items, categories, logos and the theme setting and the aggregated like totals only", async () => {
  const seen = [];
  const out = await collect(async (p) => { seen.push(p.split("?")[0]); return p.includes("site_settings") ? [{ value: { p: "red" } }] : []; });
  assert.deepEqual(seen.sort(), ["/rest/v1/game_stats", "/rest/v1/items", "/rest/v1/platform_logos", "/rest/v1/site_categories", "/rest/v1/site_settings"]);
  assert.deepEqual(out.theme, { p: "red" });
});

test("leak scan: placeholders pass, real links / tokens never get published", () => {
  const ok = body(); ok.items[0].data.u = "#"; ok.items[0].data.tr = "@"; ok.items[0].data.links = [{ t: "تحميل", u: "@" }];
  assert.deepEqual(leakScan(ok), []);
  const l1 = body(); l1.items[0].data.u = "https://mega.nz/file/x"; assert.ok(leakScan(l1).length);
  const l2 = body(); l2.items[0].data.links = [{ t: "x", u: "https://example.com/f" }]; assert.ok(leakScan(l2).length);
  const l3 = body(); l3.items[0].data.tr = "ftp://host/file"; assert.ok(leakScan(l3).length);
  const jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.abcdefghijk";
  const l4 = body(); l4.items[0].data.d = "note " + jwt; assert.ok(leakScan(l4).length);
  const l5 = body(); l5.theme = { x: "service_role" }; assert.ok(leakScan(l5).length);
  assert.throws(() => plan(l1, null, NOW), /refusing to publish/);
  assert.doesNotThrow(() => plan(ok, null, NOW));
});

import { compactStats, compactDl } from "../scripts/build-public-data.mjs";
test("stats and download counters are compact, validated and change the revision", () => {
  const b = body(); b.stats = compactStats([{ game: "A", likes: 3, dislikes: 1 }, { game: "B", likes: "5", dislikes: null }]); b.dl = compactDl({ a: 4, b: "7", c: "x" });
  assert.deepEqual(b.stats, { A: [3, 1], B: [5, 0] }); assert.deepEqual(b.dl, { a: 4, b: 7 });
  const r0 = revOf(body()); assert.notEqual(revOf(b), r0);
  const b2 = structuredClone(b); b2.stats.A[0] = 4; assert.notEqual(revOf(b2), revOf(b));
  assert.ok(plan(b, null, NOW).file);
  assert.throws(() => validate({ ...body(), stats: { A: [1] } }), /malformed/);
  assert.throws(() => validate({ ...body(), dl: { a: -1 } }), /malformed/);
});
test("collect tolerates a failing stats or download source (snapshot just omits them)", async () => {
  const f = async (p) => { if (p.includes("game_stats")) throw new Error("x"); return p.includes("items") ? [item(1, "G")] : []; };
  const r = await collect(f, [], async () => { throw new Error("y"); });
  assert.equal(r.stats, undefined); assert.equal(r.dl, undefined);
});

test("download counters stay a flat {key: count} object and stats are {game: [likes, dislikes]}", async () => {
  const f = async (p) => p.includes("game_stats") ? [{ game: "G", likes: 2, dislikes: 1 }] : p.includes("items") ? [item(1, "G")] : [];
  const r = await collect(f, [], async () => ({ G: 5, "Game_2": 7 }));
  assert.deepEqual(r.dl, { G: 5, Game_2: 7 });
  assert.ok(Object.values(r.dl).every((v) => typeof v === "number"));   // not nested like {counts: {...}}
  assert.deepEqual(r.stats, { G: [2, 1] });
  assert.equal(compactDl({ counts: { G: 1 } }), undefined);       // a nested/unknown shape is dropped, never published as counters
  assert.equal(compactDl([1, 2]), undefined);
});

import { publicRow } from "../scripts/build-public-data.mjs";
test("archive passwords never reach the snapshot: pw is removed and replaced by the marker pwh:1; other fields are untouched", async () => {
  const rows = [
    { id: 1, data: { n: "A", c: "ps5", pw: "secret-pass", nt: "note", u: "@", versions: [{ label: "v1", links: [{ t: "m", u: "@" }] }] } },
    { id: 2, data: { n: "B", c: "ps4", pw: "", d: "x" } },
    { id: 3, data: { n: "C", c: "ps4" } },
  ];
  const a = publicRow(rows[0]);
  assert.equal(a.data.pw, undefined); assert.equal(a.data.pwh, 1);
  assert.deepEqual({ ...a.data, pwh: undefined }, { n: "A", c: "ps5", nt: "note", u: "@", versions: [{ label: "v1", links: [{ t: "m", u: "@" }] }], pwh: undefined });
  assert.equal(rows[0].data.pw, "secret-pass", "the input row is not mutated");
  assert.equal(publicRow(rows[1]).data.pwh, undefined, "empty password: no marker");
  assert.equal(publicRow(rows[2]).data.pwh, undefined);
  const f = async (p) => p.includes("/items") ? rows : p.includes("site_categories") ? [{ slug: "ps5" }] : p.includes("platform_logos") ? [] : [];
  const out = await collect(f, []);
  assert.ok(!JSON.stringify(out).includes("secret-pass"), "password text is nowhere in the payload");
  assert.equal(out.items[0].data.pwh, 1);
  validate(out, null); // a stripped payload is publishable
});
test("leak scan refuses a payload that still carries pw or a sensitive-looking field", () => {
  const mk = (d) => ({ items: [{ id: 1, data: { n: "A", ...d } }], categories: [{ slug: "x" }], logos: [] });
  assert.ok(leakScan(mk({ pw: "x" })).length);
  assert.ok(leakScan(mk({ email: "a@b.c" })).length);
  assert.ok(leakScan(mk({ versions: [{ api_key: "k" }] })).length);
  assert.ok(leakScan(mk({ user_id: "u" })).length);
  assert.deepEqual(leakScan(mk({ pwh: 1, nt: "n", d: "ok", network: "psn", genres: ["a"] })), []);
});
