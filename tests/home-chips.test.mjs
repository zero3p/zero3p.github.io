import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const src = fs.readFileSync(new URL("../assets/js/ze-core.js", import.meta.url), "utf8");
const a = src.indexOf("function zeStripItems(){");
const b = src.indexOf("function zeCard(i,k,t){");
assert.ok(a > 0 && b > a, "zeStrip source not found");
const code = src.slice(a, b);

// Static list in the page contains EVERY platform (this is what must NOT drive the strip).
const STATIC = ["all", "fav", "new", "recent", "ps5", "ps4", "ps3", "ps2", "ps1", "psp", "pc", "xbox", "x360", "emu", "app", "theme"]
  .map((id) => ({ id, ar: id.toUpperCase(), en: id.toUpperCase() }));
const row = (slug, o, active) => ({ slug, name_ar: slug.toUpperCase(), name_en: slug.toUpperCase(), sort_order: o, is_active: active });
const ROWS = [row("ps5", 10, true), row("ps4", 20, true), row("ps3", 30, true), row("ps2", 40, false), row("ps1", 50, false),
  row("psp", 60, false), row("pc", 70, false), row("xbox", 80, false), row("x360", 90, false), row("emu", 100, true), row("app", 110, true), row("theme", 120, true)];

function run({ rows, tabs = STATIC, tab = "all", lang = "ar", pg = "" }) {
  const el = { _h: "", innerHTML: "", getAttribute() { return this._h; }, setAttribute(_, v) { this._h = v; }, querySelector() { return null; } };
  const ctx = { TABS: tabs, CAT_ROWS: rows, tab, lang, TC: {}, curPg: () => pg, plgTabImg: () => "", platformIcon: () => "<i></i>",
    esc: (x) => String(x), document: { getElementById: () => el } };
  vm.createContext(ctx);
  const html = vm.runInContext(code + "\nzeChipsHtml();", ctx);
  return { ids: [...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]), html };
}

test("chips show only the five active platforms (+ the Arabic-games chip), in sort order", () => {
  assert.deepEqual(run({ rows: ROWS }).ids, ["ps5", "ps4", "ps3", "emu", "app"]);
  assert.ok(run({ rows: ROWS }).html.includes("homeBrowse('def','ar')"));
});
test("disabled categories never appear, even though the static TABS list contains them", () => {
  const { ids } = run({ rows: ROWS });
  for (const bad of ["all", "ps2", "ps1", "psp", "pc", "xbox", "x360", "fav", "new", "recent", "theme"]) assert.ok(!ids.includes(bad), bad);
});
test("before categories load, or if loading fails, no platform chip is shown", () => {
  assert.deepEqual(run({ rows: [] }).ids, []);
  assert.deepEqual(run({ rows: undefined }).ids, []);
});
test("a category enabled later appears; one disabled later disappears", () => {
  const on = ROWS.map((r) => (r.slug === "psp" ? { ...r, is_active: true } : r));
  assert.ok(run({ rows: on }).ids.includes("psp"));
  const off = ROWS.map((r) => (r.slug === "ps4" ? { ...r, is_active: false } : r));
  assert.ok(!run({ rows: off }).ids.includes("ps4"));
});
test("is_active must be exactly true (null / 'false' strings do not enable a category)", () => {
  const odd = [row("ps5", 1, true), { ...row("pc", 2, true), is_active: null }, { ...row("psp", 3, true), is_active: "false" }];
  assert.deepEqual(run({ rows: odd }).ids, ["ps5"]);
});
test("chips navigate with setTab and respect the language", () => {
  const r = run({ rows: ROWS });
  assert.ok(r.html.includes("setTab('ps4')"));
  const en = run({ rows: [{ ...row("ps5", 1, true), name_ar: "بلاي5", name_en: "PS5 EN" }], lang: "en" });
  assert.ok(en.html.includes("PS5 EN") && en.html.includes(">Arabic<"));
  assert.ok(run({ rows: ROWS }).html.includes(">المعربة<"));
});
