import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { thumbKey, coverKeys, missing, run, makeThumb, THUMB_WIDTH } from "../scripts/build-thumbs.mjs";
import { listThumbs, plan } from "../scripts/build-public-data.mjs";

const P = "https://x.supabase.co/storage/v1/object/public/covers/";
const items = [
  { id: 3, data: { n: "A", img: P + "111-aaa.jpg" } },
  { id: 2, data: { n: "B", img: P + "222-bbb.png?v=2" } },
  { id: 1, data: { n: "dup", img: P + "111-aaa.jpg" } },
  { id: 0, data: { n: "other host", img: "https://evil.example/x/storage/v1/object/public/covers/../../etc.jpg" } },
  { id: -1, data: { n: "no image" } },
  { id: -2, data: { n: "bad name", img: P + "a b.jpg" } },
];

test("thumbKey only accepts project cover files with safe names", () => {
  assert.equal(thumbKey(P + "111-aaa.jpg"), "111-aaa");
  assert.equal(thumbKey(P + "222-bbb.png?v=2"), "222-bbb");
  assert.equal(thumbKey(P + "../x.jpg"), null);
  assert.equal(thumbKey(P + "a b.jpg"), null);
  assert.equal(thumbKey("https://x.supabase.co/storage/v1/object/public/other/1.jpg"), null);
  assert.equal(thumbKey(undefined), null);
});

test("coverKeys de-duplicates and missing() skips existing thumbnails", () => {
  const keys = coverKeys(items);
  assert.deepEqual(keys.map((k) => k.key), ["111-aaa", "222-bbb"]);
  assert.deepEqual(missing(keys, ["111-aaa"]).map((k) => k.key), ["222-bbb"]);
});

test("run(): creates only missing thumbnails, never overwrites, never deletes, survives bad downloads, honours the cap", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "thumbs-"));
  fs.writeFileSync(path.join(dir, "111-aaa.webp"), "KEEP-ME");
  fs.writeFileSync(path.join(dir, "orphan-old.webp"), "ORPHAN");
  const calls = [];
  const res = await run({
    items, dir, log: () => {},
    download: async (u) => { calls.push(u); return Buffer.from("x".repeat(500)); },
    thumb: async (b) => Buffer.from("w".repeat(300)),
  });
  assert.deepEqual(res.created, ["222-bbb"]); assert.equal(calls.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, "111-aaa.webp"), "utf8"), "KEEP-ME");
  assert.equal(fs.readFileSync(path.join(dir, "orphan-old.webp"), "utf8"), "ORPHAN");
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith(".")), [], "no temp files left");
  // failures do not stop the run and leave nothing behind
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "thumbs-"));
  const r2 = await run({ items, dir: dir2, log: () => {}, download: async () => { throw new Error("HTTP 404"); }, thumb: async (b) => b });
  assert.deepEqual(r2.created, []); assert.equal(r2.failed.length, 2); assert.deepEqual(fs.readdirSync(dir2), []);
  // cap
  const r3 = await run({ items, dir: fs.mkdtempSync(path.join(os.tmpdir(), "thumbs-")), max: 1, log: () => {}, download: async () => Buffer.from("x".repeat(500)), thumb: async () => Buffer.from("w".repeat(300)) });
  assert.equal(r3.created.length, 1); assert.equal(r3.skipped, 1);
});

test("public data lists the thumbnails that exist (and rejects malformed lists)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "thumbs-"));
  fs.writeFileSync(path.join(dir, "111-aaa.webp"), "x"); fs.writeFileSync(path.join(dir, "bad name.webp"), "x"); fs.writeFileSync(path.join(dir, "note.txt"), "x");
  assert.deepEqual(listThumbs(dir), ["111-aaa"]);
  assert.deepEqual(listThumbs(path.join(dir, "missing")), []);
  const body = { items: [{ id: 1, data: { n: "A" } }], categories: [{ slug: "ps4" }], logos: [], theme: null, thumbs: ["../x"] };
  assert.throws(() => plan(body, null), /thumbs/);
});

test("makeThumb (real sharp, when available) shrinks a large JPEG to a small WebP", async (t) => {
  let sharp;
  try { sharp = (await import("sharp")).default; } catch { if (process.env.SHARP_ROOT) sharp = createRequire(path.join(process.env.SHARP_ROOT, "x.js"))("sharp"); }
  if (!sharp) return t.skip("sharp not installed here (CI installs it)");
  const src = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: { r: 40, g: 90, b: 200 } } }).jpeg({ quality: 95 }).toBuffer();
  const out = await makeThumb(sharp, src);
  const meta = await sharp(out).metadata();
  assert.equal(meta.format, "webp"); assert.equal(meta.width, THUMB_WIDTH); assert.equal(meta.height, 480);
  assert.ok(out.length < src.length / 3);
});
