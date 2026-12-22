// Builds data/public.json: a read-only copy of the PUBLIC catalogue data (the same rows the browser already
// receives anonymously from Supabase) so visitors can load it from the CDN instead of querying the database.
// No user data, comments, tokens or private settings are included. Never overwrites a good file with a bad one.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT_FILE = path.join(ROOT, "data", "public.json");
export const THUMB_DIR = path.join(ROOT, "assets", "thumbs");
export const HEARTBEAT_MS = 6 * 3600 * 1000; // refresh the timestamp at least every 6 h even if nothing changed

const ENDPOINTS = {
  items: "/rest/v1/items?select=id,data&order=id.desc",
  categories: "/rest/v1/site_categories?select=slug,name_ar,name_en,color,sort_order,is_active&order=sort_order.asc",
  logos: "/rest/v1/platform_logos?select=id,slug,name,name_en,logo_url,logo_path,logo_mime,is_active,sort_order,updated_at&order=sort_order.asc,id.asc",
  theme: "/rest/v1/site_settings?select=value&key=eq.site_theme",
  stats: "/rest/v1/game_stats?select=game,likes,dislikes",
};

export function stableStringify(x) { return JSON.stringify(x); }
export function revOf(body) { return crypto.createHash("sha1").update(stableStringify(body)).digest("hex").slice(0, 16); }

const JWT_RE = /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/;
const SECRET_RE = /(service_role|sb_secret_|\bsk-[A-Za-z0-9]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY)/;
const PROTECTED_FIELDS = ["u", "tr", "ad", "ad2"]; // download-link fields: only the "@" / "#" placeholders may ever be published

/** Fields that never go into the public snapshot. The archive password ("pw") is fetched live for the one game that is opened
 *  (the item keeps a marker pwh:1 so the page knows a password exists). */
export const SNAPSHOT_STRIP = ["pw"];
const SENSITIVE_KEY_RE = /(^|_)(e-?mail|token|secret|passw(or)?d|api[-_]?key|phone|mobile|user[-_]?id|owner[-_]?id|ip[-_]?addr(ess)?)($|_)/i;
export function publicRow(r) {
  if (!r || !r.data || typeof r.data !== "object") return r;
  const data = { ...r.data };
  let had = false;
  for (const f of SNAPSHOT_STRIP) if (f in data) { if (typeof data[f] === "string" && data[f]) had = true; delete data[f]; }
  if (had) data.pwh = 1;
  return { ...r, data };
}
function sensitiveKeys(v, where, out, depth = 0) {
  if (!v || typeof v !== "object" || depth > 6) return;
  for (const [k, x] of Object.entries(v)) {
    if (SENSITIVE_KEY_RE.test(k)) out.push(`${where}: field "${k}" looks sensitive`);
    sensitiveKeys(x, where, out, depth + 1);
  }
}

/* ---- download-link protection -------------------------------------------------------------------------------------------
 * Real download links must never be published. The browser only ever receives "@" (protected placeholder) or "#" (no link)
 * from the public tables; real links come from the get-links function after the Turnstile check.
 * Protected positions: the top-level link fields, links[], versions[].links[] and ANY URL-looking value nested in them, whatever
 * the key is called. Everywhere else a URL is allowed only in the known public positions below; links to file hosts, signed URLs
 * and admin/function endpoints are refused anywhere in the payload. */
const DV_FIELDS = ["u", "up", "tr", "ad", "ad2", "sv", "lc", "dp"];
const PUBLIC_URL_KEYS = new Set(["img", "img_original", "img_ar", "img_bi", "img_variant", "rv", "logo_url"]);
const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const REAL_LINK_RE = /^([a-z][a-z0-9+.-]*:\/\/|(magnet|ed2k|mega|data|javascript|blob|file):\S|\/\/|www\.)/i; // a link, not a label such as "Part 1: Mega"
const URL_IN_TEXT_RE = /\b(?:https?|ftp|ftps|sftp|magnet|ed2k|mega):[^\s"'<>)\]]+/gi;
const FILE_HOST_RE = /(^|[./@])(mega\.(nz|io|co\.nz)|mediafire\.com|drive\.google\.com|docs\.google\.com|1drv\.ms|onedrive\.live\.com|sharepoint\.com|dropbox\.com|dl\.dropboxusercontent\.com|1fichier\.com|pixeldrain\.com|gofile\.io|krakenfiles\.com|terabox\.com|1024tera\.com|4shared\.com|zippyshare\.com|uptobox\.com|rapidgator\.net|nitroflare\.com|turbobit\.net|katfile\.com|ddownload\.com|send\.cm|anonfiles\.com|bayfiles\.com|filecrypt\.cc|linkvertise\.com|workupload\.com|upload\.ee|mirrored\.to|buzzheavier\.com|fileditch\.com|racaty\.net|userscloud\.com|archive\.org\/download|github\.com\/[^/]+\/[^/]+\/releases\/download)(\/|:|$|\?)/i;
const SIGNED_URL_RE = /[?&](token|access_token|signature|sig|X-Amz-Signature|X-Goog-Signature|expires|ticket|apikey|api_key)=/i;
const ADMIN_URL_RE = /\/(auth\/v1|functions\/v1\/(get-links|staff-manager|manage-staff|ze-ai-manager|telegram-post|generate-cover-variants)|rest\/v1\/rpc\/|wp-admin|dashboard\/project|phpmyadmin)\b|#admin|[?&]admin=/i;
const isPlaceholder = (v) => v === "" || v === "@" || v === "#";

function hostOf(u) { try { return new URL(u).hostname; } catch { return ""; } }

/** Walks any JSON value. `protectedCtx` is true below a link position, where every URL-looking string is a leak. */
function scanValue(v, where, out, protectedCtx, key = "", depth = 0) {
  if (depth > 8 || v == null) return;
  if (typeof v === "string") {
    const t = v.trim();
    if (protectedCtx && !isPlaceholder(t) && REAL_LINK_RE.test(t)) { out.push(`${where}: a real link sits in a protected link position`); return; }
    const urls = t.match(URL_IN_TEXT_RE) || [];
    for (const u of urls) {
      const h = hostOf(u) || u;
      if (FILE_HOST_RE.test(h + "/") || FILE_HOST_RE.test(u.replace(/^[a-z]+:\/\//i, ""))) out.push(`${where}: a file-host link is present`);
      else if (SIGNED_URL_RE.test(u)) out.push(`${where}: a signed/token URL is present`);
      else if (ADMIN_URL_RE.test(u)) out.push(`${where}: an admin/function endpoint URL is present`);
      else if (/^(ftp|ftps|sftp|magnet|ed2k|mega):/i.test(u)) out.push(`${where}: a non-web download link is present`);
    }
    return;
  }
  if (Array.isArray(v)) { v.forEach((x, i) => scanValue(x, `${where}[${i}]`, out, protectedCtx, key, depth + 1)); return; }
  if (typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      const inLinks = protectedCtx || k === "links" || DV_FIELDS.includes(k) && depth === 0;
      scanValue(x, `${where}.${k}`, out, inLinks, k, depth + 1);
    }
  }
}

/** Fail closed: returns a list of reasons why this payload must NOT be published. */
export function leakScan(body) {
  const bad = [];
  const text = JSON.stringify(body);
  if (JWT_RE.test(text)) bad.push("a JWT-looking token is present");
  if (SECRET_RE.test(text)) bad.push("a secret-looking string is present");
  for (const r of body.items || []) {
    const d = r.data || {};
    if (SNAPSHOT_STRIP.some((f) => f in d)) bad.push(`item ${r.id}: contains a field that must stay out of the snapshot`);
    sensitiveKeys(d, `item ${r.id}`, bad);
    scanValue(d, `item ${r.id}`, bad, false, "", 0);
  }
  for (const part of ["categories", "logos", "theme"]) scanValue(body[part], part, bad, false, part, 1);
  return bad;
}

/** Throws when the new data looks wrong; the caller then keeps the previous file untouched. */
export function validate(next, prev) {
  if (!Array.isArray(next.items) || next.items.length < 1) throw new Error("items missing or empty");
  if (!next.items.every((r) => r && Number.isFinite(Number(r.id)) && r.data && typeof r.data === "object")) throw new Error("items have an unexpected shape");
  if (!next.items.some((r) => r.data.n)) throw new Error("no item has a name");
  if (!Array.isArray(next.categories) || next.categories.length < 1) throw new Error("categories missing or empty");
  if (!Array.isArray(next.logos)) throw new Error("logos missing");
  if (next.thumbs !== undefined && !(Array.isArray(next.thumbs) && next.thumbs.every((t) => /^[A-Za-z0-9_-]+$/.test(t)))) throw new Error("thumbs list is malformed");
  for (const f of ["stats", "dl"]) {
    if (next[f] === undefined) continue;
    const m = next[f];
    if (!m || typeof m !== "object" || Array.isArray(m)) throw new Error(`${f} is malformed`);
    for (const [k, v] of Object.entries(m)) {
      const nums = f === "stats" ? v : [v];
      if (!Array.isArray(nums) || (f === "stats" && nums.length !== 2) || !nums.every((n) => Number.isFinite(n) && n >= 0)) throw new Error(`${f} has a malformed entry`);
    }
  }
  const leaks = leakScan(next);
  if (leaks.length) throw new Error("refusing to publish: " + leaks.slice(0, 3).join("; "));
  if (prev && Array.isArray(prev.items) && prev.items.length >= 20 && next.items.length < prev.items.length * 0.5) {
    throw new Error(`items dropped from ${prev.items.length} to ${next.items.length}; refusing to publish`);
  }
}

/** Names (without extension) of the WebP thumbnails present in the repository. */
export function listThumbs(dir = THUMB_DIR) {
  try { return fs.readdirSync(dir).filter((f) => /^[A-Za-z0-9_-]+\.webp$/.test(f)).map((f) => f.slice(0, -5)).sort(); } catch { return []; }
}

/** Aggregated counters, compact: stats = {game: [likes, dislikes]}, dl = {key: downloads}. Returns undefined when unavailable. */
export function compactStats(rows) {
  if (!Array.isArray(rows)) return undefined;
  const out = {};
  for (const r of rows) if (r && typeof r.game === "string") out[r.game] = [Math.max(0, Number(r.likes) || 0), Math.max(0, Number(r.dislikes) || 0)];
  return out;
}
export function compactDl(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return undefined;
  const out = {};
  const entries = Object.entries(d);
  for (const [k, v] of entries) if (v !== null && typeof v !== "object" && Number.isFinite(Number(v))) out[k] = Math.max(0, Number(v));
  return entries.length && !Object.keys(out).length ? undefined : out; // an unrecognised shape is dropped, never published as zeros
}

/** fetchDl is optional and best effort: when it fails the snapshot simply carries no download counters (the site then asks live). */
export async function collect(fetchJson, thumbs = listThumbs(), fetchDl = null) {
  const [items, categories, logos, theme, statsRows, dlRaw] = await Promise.all([
    fetchJson(ENDPOINTS.items), fetchJson(ENDPOINTS.categories), fetchJson(ENDPOINTS.logos), fetchJson(ENDPOINTS.theme),
    fetchJson(ENDPOINTS.stats).catch(() => undefined),
    fetchDl ? Promise.resolve().then(fetchDl).catch(() => undefined) : undefined,
  ]);
  const stats = compactStats(statsRows), dl = compactDl(dlRaw);
  return {
    ...(stats ? { stats } : {}),
    ...(dl ? { dl } : {}),
    items: Array.isArray(items) ? items.map(publicRow) : items,
    categories,
    logos,
    theme: Array.isArray(theme) && theme[0] && theme[0].value !== undefined ? theme[0].value : null,
    thumbs,
  };
}

/** Returns { file, changed } where file is the JSON text to write (or null when nothing must be written). */
export function plan(body, prev, now = Date.now()) {
  validate(body, prev);
  const rev = revOf(body);
  const prevAt = prev && Date.parse(prev.at);
  const fresh = prev && prev.rev === rev && Number.isFinite(prevAt) && now - prevAt < HEARTBEAT_MS;
  if (fresh) return { file: null, changed: false, rev };
  const out = { v: 1, rev, at: new Date(now).toISOString(), ...body };
  return { file: JSON.stringify(out), changed: !prev || prev.rev !== rev, rev };
}

function supabaseOrigin() {
  const raw = (process.env.SUPABASE_URL || "").trim();
  const u = new URL(raw);
  if (u.protocol !== "https:" || !u.hostname.endsWith(".supabase.co")) throw new Error("SUPABASE_URL must be an https *.supabase.co URL");
  return u.origin;
}

async function main() {
  const origin = supabaseOrigin();
  const key = (process.env.SUPABASE_KEY || "").trim();
  if (!key) throw new Error("Missing SUPABASE_KEY");
  try { // a legacy JWT key must be the public "anon" key: a service key would read rows that visitors can not
    const part = key.split(".")[1];
    if (part && JSON.parse(Buffer.from(part, "base64url").toString("utf8")).role !== "anon") throw new Error("SUPABASE_KEY is not the public anon key; refusing to build public data");
  } catch (e) { if (/anon key/.test(e.message)) throw e; }
  const fetchJson = async (p) => {
    const r = await fetch(origin + p, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) throw new Error(`Supabase HTTP ${r.status} for ${p.split("?")[0]}`);
    return r.json();
  };
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(OUT_FILE, "utf8")); } catch { /* first run */ }
  const dlUrl = (process.env.DL_FUNCTION_URL || "").trim();
  const dlOrigin = (process.env.DL_ORIGIN || "https://zero3p.github.io").trim();
  const fetchDl = dlUrl ? async () => { // read-only GET of the public aggregated counters, exactly as a visitor's browser does
    const u = new URL(dlUrl);
    if (u.protocol !== "https:" || !u.hostname.endsWith(".supabase.co")) throw new Error("DL_FUNCTION_URL must be an https *.supabase.co URL");
    const r = await fetch(u, { headers: { apikey: key, Origin: dlOrigin } });
    if (!r.ok) throw new Error(`download-counts HTTP ${r.status}`);
    return r.json();
  } : null;
  const body = await collect(fetchJson, undefined, fetchDl);
  const res = plan(body, prev);
  if (!res.file) { console.log(`public data unchanged (rev ${res.rev})`); return; }
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, res.file);
  console.log(`public data written: rev ${res.rev}, stats=${body.stats ? Object.keys(body.stats).length : "none"}, dl=${body.dl ? Object.keys(body.dl).length : "none"}, ${body.items.length} items, ${body.categories.length} categories, ${body.logos.length} logos, changed=${res.changed}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error("build-public-data failed:", e.message); process.exit(1); });
}
