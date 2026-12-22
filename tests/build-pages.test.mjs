import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts", "build-pages.mjs");
const SECRET = "https://example-files.test/secret-file-123";

const item = (id, data) => ({ id, data });
const FC = [
  item(251, { n: "EA Sports FC 27", c: "ps5", d: "وصف", s: "78.15 GB", cn: "PPSA34015", u: SECRET, rv: SECRET }),
  item(188, { n: "EA Sports FC 27", c: "ps5", d: "وصف أطول", s: "87.15", cn: "PPSA34015", versions: [{ label: "v", links: [{ t: "Mega", u: SECRET }] }] }),
  item(6, { n: "EA Sports FC 27", c: "ps4", d: "x", cn: "CUSA57220" }),
];
const OTHERS = [item(100, { n: "Hades", c: "pc", d: "لعبة" }), item(99, { n: "Old", c: "pc", archived: true }), item(98, { n: "Celeste", c: "pc" })];

function run(cwd, items) {
  const mock = path.join(cwd, "mock.mjs");
  fs.writeFileSync(mock, `const items=${JSON.stringify(items)};const cats=[{slug:"ps5",name_ar:"PS5"},{slug:"ps4",name_ar:"PS4"},{slug:"pc",name_ar:"PC"}];
globalThis.fetch=async(u)=>new Response(JSON.stringify(String(u).includes("site_categories")?cats:String(u).includes("/rest/v1/items")?items:[]),{status:200,headers:{"content-type":"application/json"}});`);
  const r = spawnSync(process.execPath, ["--import", mock, SCRIPT], { cwd, encoding: "utf8", env: { ...process.env, SUPABASE_URL: "https://mock.supabase.co", SUPABASE_KEY: "k", SITE_URL: "https://zero3p.github.io" } });
  assert.equal(r.status, 0, r.stderr);
}
const slugs = (cwd) => fs.readdirSync(path.join(cwd, "game"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const sitemap = (cwd) => [...fs.readFileSync(path.join(cwd, "sitemap-games.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

test("generated pages are readable HTML, never redirect and never contain real download links", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "bp-"));
  run(cwd, [...FC, ...OTHERS]);
  assert.deepEqual(slugs(cwd), ["celeste", "ea-sports-fc-27", "ea-sports-fc-27-2", "ea-sports-fc-27-3", "hades"]);   // archived item skipped
  for (const s of slugs(cwd)) {
    const h = fs.readFileSync(path.join(cwd, "game", s, "index.html"), "utf8");
    assert.ok(h.includes("ZE-GENERATED-GAME-PAGE") && /<h1>/.test(h) && /rel="canonical" href="https:\/\/zero3p\.github\.io\/game\/[^"]+\/"/.test(h));
    assert.ok(!/location\.replace/.test(h), s + " must not redirect");
    assert.ok(h.includes("?gp=%2Fgame%2F" + s + "%2F"), s + " needs the button to the site page");
    assert.ok(!h.includes(SECRET), s + " leaks a real link");
  }
  assert.equal(sitemap(cwd).length, 5);
});

test("after the FC 27 items are deleted their pages are removed and not recreated; other pages and handmade pages stay", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "bp-"));
  run(cwd, [...FC, ...OTHERS]);
  fs.mkdirSync(path.join(cwd, "game", "handmade")); fs.writeFileSync(path.join(cwd, "game", "handmade", "index.html"), "<!doctype html><title>mine</title>");
  run(cwd, OTHERS);
  assert.deepEqual(slugs(cwd), ["celeste", "hades", "handmade"]);
  const urls = sitemap(cwd);
  assert.deepEqual(urls, ["https://zero3p.github.io/game/hades/", "https://zero3p.github.io/game/celeste/"]);
  assert.ok(!urls.some((u) => /fc-27/.test(u)));
  assert.ok(fs.existsSync(path.join(cwd, "game", "handmade", "index.html")));
  run(cwd, OTHERS); // idempotent
  assert.deepEqual(slugs(cwd), ["celeste", "hades", "handmade"]);
  // no page links to a page that does not exist
  for (const s of ["hades", "celeste"]) for (const m of fs.readFileSync(path.join(cwd, "game", s, "index.html"), "utf8").matchAll(/zero3p\.github\.io\/game\/([^/"]+)\//g)) assert.ok(slugs(cwd).includes(m[1]), s + " links to missing " + m[1]);
});

test("visible covers use the GitHub-hosted thumbnail when it exists; og:image keeps the original; fallback to the original otherwise", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "bp-"));
  const cover = (k) => `https://mock.supabase.co/storage/v1/object/public/covers/${k}.jpg`;
  fs.mkdirSync(path.join(cwd, "assets", "thumbs"), { recursive: true });
  fs.writeFileSync(path.join(cwd, "assets", "thumbs", "k1.webp"), "x");
  run(cwd, [item(2, { n: "Hades", c: "pc", d: "d", img: cover("k1") }), item(1, { n: "Celeste", c: "pc", d: "d", img: cover("k2") })]);
  const hades = fs.readFileSync(path.join(cwd, "game", "hades", "index.html"), "utf8");
  assert.ok(hades.includes('src="/assets/thumbs/k1.webp"'));
  assert.ok(hades.includes(`og:image" content="${cover("k1")}"`));
  const celeste = fs.readFileSync(path.join(cwd, "game", "celeste", "index.html"), "utf8");
  assert.ok(celeste.includes(`src="${cover("k2")}"`) && !celeste.includes("/assets/thumbs/k2"));
  assert.ok(celeste.includes('src="/assets/thumbs/k1.webp"'), "related link of Hades uses its thumbnail");
});
