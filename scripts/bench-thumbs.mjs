// READ-ONLY benchmark: downloads a small sample of public cover files, makes WebP in memory with the same
// settings as build-thumbs.mjs, prints original-vs-WebP sizes. Writes nothing to the repo or to storage.
import { createRequire } from "node:module";
import { makeThumb, THUMB_WIDTH, THUMB_QUALITY } from "./build-thumbs.mjs";
const sharp = createRequire(import.meta.url)("sharp");
const BASE = "https://nnzfzmpvmnromnaumujg.supabase.co/storage/v1/object/public/covers/";
const IDS = (process.env.IDS || "").split(",").filter(Boolean);
let o = 0, w = 0, n = 0, fail = 0; const rows = [];
for (const id of IDS) {
  try {
    const r = await fetch(BASE + id + ".jpg");
    if (!r.ok) { fail++; console.log("SKIP", id, r.status); continue; }
    const buf = Buffer.from(await r.arrayBuffer());
    const t0 = Date.now(); const out = await makeThumb(sharp, buf); const ms = Date.now() - t0;
    const m = await sharp(buf).metadata(); const tm = await sharp(out).metadata();
    o += buf.length; w += out.length; n++;
    rows.push({ id, orig_kb: +(buf.length / 1024).toFixed(1), webp_kb: +(out.length / 1024).toFixed(1), ratio: +(buf.length / out.length).toFixed(1), from: m.width + "x" + m.height, to: tm.width + "x" + tm.height, ms });
  } catch (e) { fail++; console.log("ERR", id, String(e).slice(0, 80)); }
}
console.table(rows);
const sorted = rows.map((r) => r.ratio).sort((a, b) => a - b);
console.log(JSON.stringify({ files: n, failed: fail, width: THUMB_WIDTH, quality: THUMB_QUALITY, orig_total_kb: +(o / 1024).toFixed(0), webp_total_kb: +(w / 1024).toFixed(0), avg_orig_kb: +(o / n / 1024).toFixed(1), avg_webp_kb: +(w / n / 1024).toFixed(1), saving_pct: +((1 - w / o) * 100).toFixed(1), ratio_median: sorted[Math.floor(sorted.length / 2)], ratio_min: sorted[0], ratio_max: sorted[sorted.length - 1] }));
