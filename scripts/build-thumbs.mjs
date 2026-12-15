// Creates small WebP thumbnails (assets/thumbs/<cover-name>.webp) for the game cards.
// - The ORIGINAL covers are never touched, moved or deleted; thumbnails are extra files.
// - Existing thumbnails are never overwritten or deleted (cover file names are unique per upload).
// - A run creates at most MAX_PER_RUN new files so it always finishes quickly; the next run continues.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const THUMB_DIR = path.join(ROOT, "assets", "thumbs");
export const MAX_PER_RUN = 80;
export const THUMB_WIDTH = 360;      // card covers are at most ~170 CSS px wide: 360 px covers 2x screens
export const THUMB_QUALITY = 74;
const MAX_ORIGINAL_BYTES = 12 * 1024 * 1024;
const COVER_RE = /\/storage\/v1\/object\/public\/covers\/([A-Za-z0-9_-]+)\.(?:jpe?g|png|webp)(?:[?#].*)?$/i;

/** "https://x.supabase.co/storage/v1/object/public/covers/123-abc.jpg" -> "123-abc" (null for anything else) */
export function thumbKey(url) {
  const m = COVER_RE.exec(String(url || ""));
  return m ? m[1] : null;
}

/** Unique cover keys of the main card image of every game, in catalogue order. */
export function coverKeys(items) {
  const seen = new Set(); const out = [];
  for (const r of items || []) {
    const url = r && r.data && r.data.img;
    const k = thumbKey(url);
    if (k && !seen.has(k)) { seen.add(k); out.push({ key: k, url }); }
  }
  return out;
}

export function missing(keys, existing) {
  const have = new Set(existing);
  return keys.filter((x) => !have.has(x.key));
}

async function loadSharp() {
  try { return (await import("sharp")).default; } catch { /* fall through */ }
  if (process.env.SHARP_ROOT) return createRequire(path.join(process.env.SHARP_ROOT, "x.js"))("sharp");
  throw new Error("sharp is not installed (npm i sharp --no-save)");
}

export async function makeThumb(sharp, buf) {
  return sharp(buf, { failOn: "none" }).rotate().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: THUMB_QUALITY, effort: 5 }).toBuffer();
}

/** Core loop, with injected IO so it can be tested. Returns { created, failed, skipped }. */
export async function run({ items, dir = THUMB_DIR, download, thumb, max = MAX_PER_RUN, log = console.log }) {
  fs.mkdirSync(dir, { recursive: true });
  const existing = fs.readdirSync(dir).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5));
  const todo = missing(coverKeys(items), existing);
  const res = { created: [], failed: [], skipped: Math.max(0, todo.length - max) };
  for (const { key, url } of todo.slice(0, max)) {
    try {
      const buf = await download(url);
      if (!buf || !buf.length || buf.length > MAX_ORIGINAL_BYTES) throw new Error("bad size");
      const out = await thumb(buf);
      if (!out || out.length < 200) throw new Error("empty thumbnail");
      const tmp = path.join(dir, `.${key}.tmp`);
      fs.writeFileSync(tmp, out);
      fs.renameSync(tmp, path.join(dir, `${key}.webp`));
      res.created.push(key);
    } catch (e) { res.failed.push(key); log(`thumb ${key} failed: ${e.message}`); }
  }
  return res;
}

async function main() {
  const raw = (process.env.SUPABASE_URL || "").trim();
  const u = new URL(raw);
  if (u.protocol !== "https:" || !u.hostname.endsWith(".supabase.co")) throw new Error("SUPABASE_URL must be an https *.supabase.co URL");
  const key = (process.env.SUPABASE_KEY || "").trim();
  if (!key) throw new Error("Missing SUPABASE_KEY");
  const r = await fetch(u.origin + "/rest/v1/items?select=id,data&order=id.desc", { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`Supabase HTTP ${r.status}`);
  const items = await r.json();
  if (!Array.isArray(items) || !items.length) throw new Error("no items");
  const sharp = await loadSharp();
  const download = async (url) => {
    if (new URL(url).origin !== u.origin) throw new Error("cover is not on the project storage");
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  };
  const res = await run({ items, download, thumb: (b) => makeThumb(sharp, b) });
  console.log(`thumbnails: created ${res.created.length}, failed ${res.failed.length}, left for next run ${res.skipped}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error("build-thumbs failed:", e.message); process.exit(1); });
}
