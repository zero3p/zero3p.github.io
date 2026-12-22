// Guards data/public.json against ever carrying real download links, admin endpoints, signed URLs or secrets.
// Real links exist only behind the get-links function (Turnstile); public rows carry "@" (protected) / "#" (none).
import test from "node:test";
import assert from "node:assert/strict";
import { leakScan, validate, plan, collect, publicRow } from "../scripts/build-public-data.mjs";

const COVER = "https://nnzfzmpvmnromnaumujg.supabase.co/storage/v1/object/public/covers/123-abc.jpg";
const clean = () => ({
  id: 5,
  data: {
    n: "Game", a: "لعبة", c: "ps5", s: "20 GB", u: "@", up: "@", tr: "#", ad: "", ad2: "@", sv: "@", lc: "@", dp: "@",
    img: COVER, img_original: COVER, img_ar: COVER, img_bi: COVER, img_variant: "ar",
    rv: "https://www.youtube.com/watch?v=abc123",
    d: "Great game. Join our channel https://t.me/zero_games for news.", nt: "Note: use a VPN. Part 1: Mega (see site)",
    links: [{ t: "Mega: part 1", u: "@" }, { t: "Part 2", u: "#" }],
    versions: [{ label: "v1.05", cn: "CUSA1", rg: "EUR", links: [{ t: "Main", f: "u", u: "@" }, { t: "Update", f: "up", u: "@" }] }],
    sections: [{ type: "text", title: "About", v: "A fine game." }, { type: "image", title: "Shot", v: "https://i.imgur.com/abc.jpg" }],
    slug: "game", archived: false, featured: true,
  },
});
const body = (...rows) => ({ items: rows.length ? rows : [clean()], categories: [{ slug: "ps5", name_ar: "PS5", name_en: "PS5", color: "#fff", sort_order: 1, is_active: true }], logos: [{ id: 1, slug: "ps5", name: "PS5", logo_url: COVER, is_active: true }], theme: { primary: "#f00", hero: "https://zero3p.github.io/assets/hero-art.webp" } });
const withData = (patch) => { const r = clean(); r.data = { ...r.data, ...patch }; return r; };
const leaks = (r) => leakScan(body(r));

test("a normal masked catalogue is accepted (no false positives on labels, notes, covers, trailer, public image URLs)", () => {
  assert.deepEqual(leakScan(body()), []);
});

test("real links in the top-level protected fields are refused", () => {
  for (const f of ["u", "up", "tr", "ad", "ad2", "sv", "lc", "dp"]) assert.ok(leaks(withData({ [f]: "https://files.example.org/x.pkg" })).length, f);
  assert.ok(leaks(withData({ u: "magnet:?xt=urn:btih:abc" })).length);
  assert.ok(leaks(withData({ u: "//cdn.example.org/x" })).length);
});

test("versions[].links[] and links[]: a real URL under ANY key name is refused", () => {
  for (const k of ["u", "url", "href", "link", "src", "dl"]) {
    const v = clean().data.versions; v[0].links[0] = { t: "Main", f: "u", [k]: "https://example.org/real-file" };
    assert.ok(leaks(withData({ versions: v })).length, "versions.links." + k);
    assert.ok(leaks(withData({ links: [{ t: "x", [k]: "https://example.org/real-file" }] })).length, "links." + k);
  }
  const v2 = clean().data.versions; v2[0].links.push({ t: "More", u: "ftp://host/file" }); assert.ok(leaks(withData({ versions: v2 })).length);
  const deep = clean().data.versions; deep[0].links[0] = { t: "x", extra: { nested: ["https://example.org/deep"] } }; assert.ok(leaks(withData({ versions: deep })).length, "deeply nested");
  const v3 = [{ label: "second", links: [{ t: "a", u: "@" }, { t: "b", u: "https://x.test/f" }] }, clean().data.versions[0]]; assert.ok(leaks(withData({ versions: v3 })).length, "second version");
});

test("file-host links are refused anywhere (descriptions, notes, section text, titles, theme, categories)", () => {
  for (const u of ["https://mega.nz/file/AbC#key", "https://www.mediafire.com/file/x/y.zip", "https://drive.google.com/file/d/1/view", "https://1fichier.com/?abc", "https://pixeldrain.com/u/x", "https://gofile.io/d/x", "https://www.dropbox.com/s/x/y", "https://github.com/o/r/releases/download/v1/a.zip"]) {
    assert.ok(leaks(withData({ d: "Download: " + u })).length, "d " + u);
    assert.ok(leaks(withData({ nt: u })).length, "nt " + u);
    assert.ok(leaks(withData({ sections: [{ type: "text", title: "t", v: "see " + u }] })).length, "sections " + u);
    assert.ok(leaks(withData({ sections: [{ type: "image", title: "t", v: u }] })).length, "image section " + u);
  }
  const b = body(); b.theme = { x: "https://mega.nz/file/a" }; assert.ok(leakScan(b).length, "theme");
  const c = body(); c.categories[0].name_en = "https://www.mediafire.com/x"; assert.ok(leakScan(c).length, "categories");
  const l = body(); l.logos[0].logo_url = "https://mega.nz/file/a"; assert.ok(leakScan(l).length, "logos");
});

test("signed/token URLs, admin and function endpoints, and secrets are refused anywhere", () => {
  assert.ok(leaks(withData({ d: "https://cdn.example.org/f.zip?token=abc" })).length);
  assert.ok(leaks(withData({ d: "https://cdn.example.org/f.zip?X-Amz-Signature=abc" })).length);
  assert.ok(leaks(withData({ nt: "https://nnzfzmpvmnromnaumujg.supabase.co/functions/v1/get-links" })).length);
  assert.ok(leaks(withData({ nt: "https://nnzfzmpvmnromnaumujg.supabase.co/auth/v1/token?grant_type=password" })).length);
  assert.ok(leaks(withData({ nt: "https://zero3p.github.io/#admin" })).length);
  assert.ok(leaks(withData({ d: "key eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.abcdefghijk" })).length);
  assert.ok(leaks(withData({ d: "sb_secret_abcdefghijklmnop" })).length);
  assert.ok(leaks(withData({ api_key: "k" })).length);
  assert.ok(leaks(withData({ pw: "x" })).length);
});

test("public-by-design URLs stay allowed: cover images, trailer/review link, image sections, plain channel links", () => {
  assert.deepEqual(leaks(withData({ img: COVER, rv: "https://youtu.be/abc", d: "https://t.me/zero_games", sections: [{ type: "image", title: "s", v: "https://i.imgur.com/a.png" }] })), []);
});

test("end to end: a leaking payload is never written, the previous good file is kept", async () => {
  const good = body();
  const first = plan(good, null); assert.ok(first.file);
  const prev = JSON.parse(first.file);
  const bad = body(withData({ versions: [{ label: "v", links: [{ t: "Main", u: "https://mega.nz/file/leak" }] }] }));
  assert.throws(() => plan(bad, prev), /refusing to publish/);
  const f = async (p) => p.includes("/items") ? [withData({ versions: [{ label: "v", links: [{ t: "Main", u: "https://example.org/real" }] }] })] : p.includes("site_categories") ? good.categories : [];
  const out = await collect(f, []);
  assert.throws(() => validate(out, prev), /refusing to publish/);
});

test("publicRow keeps every protected placeholder and never adds a link", () => {
  const r = publicRow(clean());
  assert.equal(r.data.u, "@"); assert.equal(r.data.versions[0].links[0].u, "@");
  assert.deepEqual(leakScan(body(r)), []);
});
