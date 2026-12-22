
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SITE_URL = (process.env.SITE_URL || "https://zero3p.github.io").replace(/\/+$/, "");
const RAW_SUPABASE_URL = (process.env.SUPABASE_URL || "").trim();
const SUPABASE_KEY = (process.env.SUPABASE_KEY || "").trim();

function getSupabaseOrigin() {
  if (!RAW_SUPABASE_URL) {
    throw new Error("Missing SUPABASE_URL repository secret");
  }

  let parsed;
  try {
    parsed = new URL(RAW_SUPABASE_URL);
  } catch {
    throw new Error("SUPABASE_URL must begin with https://");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("SUPABASE_URL must use https://");
  }

  if (!parsed.hostname.endsWith(".supabase.co")) {
    throw new Error("SUPABASE_URL must end with .supabase.co");
  }

  return parsed.origin;
}

const SUPABASE_ORIGIN = getSupabaseOrigin();

if (!SUPABASE_KEY) {
  throw new Error("Missing SUPABASE_KEY repository secret");
}

const OUT_DIR = path.join(ROOT, "game");
const SITEMAP_FILE = path.join(ROOT, "sitemap-games.xml");

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slugify(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

function getSlug(item) {
  const data = item?.data || {};

  return (
    slugify(data.slug) ||
    slugify(data.n) ||
    `game-${item.id}`
  );
}

function xmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function fetchGames() {
  const endpoint = new URL(
    "/rest/v1/items",
    SUPABASE_ORIGIN
  );

  endpoint.searchParams.set("select", "id,data");
  endpoint.searchParams.set("order", "id.desc");

  const response = await fetch(endpoint, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
  });

  if (!response.ok) {
    const detail = await response.text();

    throw new Error(
      `Supabase returned HTTP ${response.status}: ${detail.slice(0, 500)}`
    );
  }

  const rows = await response.json();

  if (!Array.isArray(rows)) {
    throw new Error("Supabase response was not an array");
  }

  return rows.filter((item) => {
    const data = item?.data || {};

    return (
      item?.id != null &&
      data.n &&
      !data.archived
    );
  });
}

async function fetchCategories() {
  // Optional: platform names for display. Any failure just means the platform line is omitted.
  try {
    const endpoint = new URL("/rest/v1/site_categories", SUPABASE_ORIGIN);
    endpoint.searchParams.set("select", "slug,name_ar");
    const response = await fetch(endpoint, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!response.ok) return {};
    const rows = await response.json();
    return Array.isArray(rows) ? Object.fromEntries(rows.filter((r) => r && r.slug && r.name_ar).map((r) => [r.slug, String(r.name_ar)])) : {};
  } catch {
    return {};
  }
}

const str = (v) => (v == null ? "" : String(v).trim());
const MODE_AR = { single: "فردي", multi: "جماعي", both: "فردي وجماعي" };

function cut(text, max) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max);
  return c.slice(0, Math.max(c.lastIndexOf(" "), Math.floor(max * 0.6))).trim() + "…";
}

// Versions exactly as the site's game page reads them (real data only). Link URLs are never written here:
// the site keeps them behind its own verification step, so only the number and the labels are listed.
function versionsOf(data) {
  if (Array.isArray(data.versions) && data.versions.length) {
    return data.versions.map((v) => ({
      label: str(v.label), cn: str(v.cn), rg: str(v.rg), gv: str(v.gv), s: str(v.s), fm: str(v.fm), lang: str(v.lang), rq: str(v.rq),
      links: (Array.isArray(v.links) ? v.links : []).filter((l) => l && l.u).map((l) => str(l.t)),
    }));
  }
  const links = [];
  if (data.u && data.u !== "#") links.push("");
  for (const l of Array.isArray(data.links) ? data.links : []) if (l && l.u) links.push(str(l.t));
  return [{ label: "", cn: str(data.cn), rg: str(data.rg), gv: str(data.gv), s: str(data.s), fm: str(data.fm), lang: str(data.lang), rq: str(data.rq), links }];
}

/* Visible cover images use the small WebP thumbnail (served by GitHub Pages) when it exists, so crawlers and visitors of the
   static pages do not download the full cover from Supabase Storage. og:image keeps the original. */
const COVER_RE = /\/storage\/v1\/object\/public\/covers\/([A-Za-z0-9_-]+)\.(?:jpe?g|png|webp)(?:[?#].*)?$/i;
function lightCover(url) {
  const m = COVER_RE.exec(String(url || ""));
  return m && fs.existsSync(path.join(ROOT, "assets", "thumbs", m[1] + ".webp")) ? "/assets/thumbs/" + m[1] + ".webp" : url;
}

const PAGE_CSS = `
:root{--bg:#030b18;--bar:#061226;--card:#09182d;--bd:#294563;--tx:#f4f8ff;--mu:#aabbd3;--ac:#6b00e6;--grad:linear-gradient(110deg,#6b00e6,#5800bd);color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 50% -15%,rgba(107,0,230,.10),transparent 48%),var(--bg);color:var(--tx);font-family:'Cairo',system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;line-height:1.7}
a{color:#b9a6ff}
.top{background:var(--bar);border-bottom:1px solid var(--bd);padding:10px 16px;display:flex;align-items:center;gap:10px}
.top a{display:flex;align-items:center;gap:10px;color:var(--tx);text-decoration:none;font-weight:800}
.top img{width:34px;height:34px;border-radius:8px}
main{max-width:860px;margin:0 auto;padding:16px}
.crumb{font-size:13px;color:var(--mu);margin:4px 0 12px}
.hero{display:grid;grid-template-columns:minmax(0,260px) 1fr;gap:18px;align-items:start}
.hero img{width:100%;height:auto;border-radius:14px;border:1px solid var(--bd);background:#000;display:block}
h1{margin:0 0 6px;font-size:28px;line-height:1.3}
h2{font-size:19px;margin:26px 0 10px;border-inline-start:4px solid var(--ac);padding-inline-start:10px}
h3{font-size:16px;margin:14px 0 6px}
.sub{color:var(--mu);margin:0 0 8px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.chips span{background:var(--card);border:1px solid var(--bd);border-radius:999px;padding:2px 12px;font-size:13px;color:var(--mu)}
.desc{white-space:pre-wrap;margin:10px 0 0}
dl.facts{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px;margin:0;background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:12px 16px}
dl.facts dt{color:var(--mu)} dl.facts dd{margin:0;font-weight:600}
.ver{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:12px 16px;margin:10px 0}
.ver h3{margin:0 0 6px}
.ver ul{margin:6px 0 0;padding-inline-start:20px;color:var(--mu)}
.btn{display:inline-block;background:var(--grad);color:#fff;text-decoration:none;font-weight:800;padding:12px 22px;border-radius:12px;margin:8px 8px 8px 0}
.btn.g{background:var(--card);border:1px solid var(--bd);color:var(--tx)}
.note{color:var(--mu);font-size:14px}
.sec img{max-width:100%;height:auto;border-radius:12px;border:1px solid var(--bd)}
.rel{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;padding:0;list-style:none}
.rel a{display:block;text-decoration:none;color:var(--tx);font-size:14px}
.rel img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px;border:1px solid var(--bd);display:block;margin-bottom:4px;background:#000}
footer{max-width:860px;margin:30px auto;padding:0 16px 30px;color:var(--mu);font-size:13px}
@media(max-width:640px){.hero{grid-template-columns:1fr}.hero img{max-width:260px}h1{font-size:23px}}`;

function makeGameHtml(item, slug, ctx = {}) {
  const data = item.data || {};
  const title = str(data.n) || "لعبة";
  const arName = str(data.a);
  const platform = ctx.categories?.[data.c] || "";
  const versions = versionsOf(data);

  const facts = [
    ["الحجم", str(data.s)],
    ["رقم النسخة / الشركة", str(data.cn)],
    ["سنة الإصدار", str(data.yr)],
    ["المنطقة / التصنيف", str(data.rg)],
    ["إصدار اللعبة", str(data.gv)],
    ["النوع", Array.isArray(data.genres) ? data.genres.map(str).filter(Boolean).join("، ") : ""],
    ["نمط اللعب", MODE_AR[data.mode] || ""],
    ["الاتصال", str(data.network)],
    ["صيغة اللعبة", str(data.fm)],
    ["اللغة", str(data.lang)],
    ["متطلبات التشغيل", str(data.rq)],
  ].filter(([, v]) => v);

  const longDesc = str(data.d);
  // The meta description is the real description; when it is very short, only real facts from the data are appended.
  const metaFacts = [platform && `المنصة: ${platform}`, str(data.s) && `الحجم: ${str(data.s)}`, str(data.gv) && `الإصدار: ${str(data.gv)}`].filter(Boolean).join(" · ");
  const description = cut(
    longDesc.length >= 80 ? longDesc : [longDesc || `تحميل لعبة ${title} على ZE ZERO`, metaFacts].filter(Boolean).join(" — "),
    300
  );

  const canonical = `${SITE_URL}/game/${slug}/`;
  const image = str(data.img) || `${SITE_URL}/logo.png`;
  const target = `${SITE_URL}/?gp=${encodeURIComponent("/game/" + slug + "/")}`;
  const e = escapeHtml;

  const verHtml = versions
    .map((v, i) => {
      const rows = [["رقم النسخة", v.cn], ["المنطقة", v.rg], ["إصدار اللعبة", v.gv], ["الحجم", v.s], ["الصيغة", v.fm], ["اللغة", v.lang], ["متطلبات التشغيل", v.rq]]
        .filter(([, x]) => x)
        .map(([k, x]) => `<li>${e(k)}: <span dir="auto">${e(x)}</span></li>`)
        .join("");
      const labels = v.links.map((t) => (t ? `<li>${e(t)}</li>` : "")).join("");
      return `<div class="ver"><h3>النسخة ${i + 1}${v.label ? " — " + e(v.label) : ""}</h3>` +
        (rows ? `<ul>${rows}</ul>` : "") +
        `<p class="note">عدد روابط التحميل لهذه النسخة: <b>${v.links.length}</b>${v.links.length ? "" : " (لا توجد روابط بعد)"}</p>` +
        (labels ? `<ul>${labels}</ul>` : "") + `</div>`;
    })
    .join("\n");

  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .map((sec) => {
      if (!sec) return "";
      const t = str(sec.title), v = str(sec.v);
      if (sec.type === "text" && v) return `<div class="sec">${t ? `<h3>${e(t)}</h3>` : ""}<p class="desc" dir="auto">${e(v)}</p></div>`;
      if (sec.type === "image" && /^https?:\/\//i.test(v)) return `<div class="sec">${t ? `<h3>${e(t)}</h3>` : ""}<img loading="lazy" alt="${e(t || title)}" src="${e(v)}"></div>`;
      return "";
    })
    .join("\n");

  const related = (ctx.related || [])
    .map((r) => `<li><a href="${e(SITE_URL)}/game/${e(r.slug)}/">${r.img ? `<img loading="lazy" alt="${e(r.name)}" src="${e(lightCover(r.img))}">` : ""}${e(r.name)}</a></li>`)
    .join("");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: title,
    description,
    image,
    url: canonical,
    inLanguage: "ar",
    ...(Array.isArray(data.genres) && data.genres.length ? { genre: data.genres.map(str).filter(Boolean) } : {}),
    ...(platform ? { gamePlatform: platform } : {}),
  };

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">

  <title>${e(title)} - ZE ZERO</title>
  <meta name="description" content="${e(description)}">

  <link rel="canonical" href="${e(canonical)}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${e(title)}">
  <meta property="og:description" content="${e(description)}">
  <meta property="og:url" content="${e(canonical)}">
  <meta property="og:image" content="${e(image)}">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${e(title)}">
  <meta name="twitter:description" content="${e(description)}">
  <meta name="twitter:image" content="${e(image)}">
  <meta name="robots" content="index,follow">
  <link rel="icon" href="/logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
  <style>${PAGE_CSS}</style>
</head>

<body>
  <!-- ZE-GENERATED-GAME-PAGE -->
  <div class="top"><a href="${e(SITE_URL)}/"><img src="/logo.png" alt="ZE ZERO" width="34" height="34"><span>ZE – ZERO</span></a></div>

  <main>
    <div class="crumb"><a href="${e(SITE_URL)}/">الرئيسية</a> › ${platform ? e(platform) + " › " : ""}${e(title)}</div>

    <div class="hero">
      <img src="${e(lightCover(image))}" alt="${e(title)}" width="260" height="347" fetchpriority="high">
      <div>
        <h1>${e(title)}</h1>
        ${arName && arName !== title ? `<p class="sub" dir="auto">${e(arName)}</p>` : ""}
        <div class="chips">${[platform, str(data.yr), str(data.s)].filter(Boolean).map((x) => `<span dir="auto">${e(x)}</span>`).join("")}</div>
        ${longDesc ? `<p class="desc" dir="auto">${e(longDesc)}</p>` : ""}
        <p>
          <a class="btn" href="${e(target)}">فتح صفحة التحميل في ZE ZERO</a>
          <a class="btn g" href="${e(SITE_URL)}/">العودة إلى الموقع</a>
        </p>
      </div>
    </div>

    ${facts.length ? `<h2>مواصفات اللعبة</h2><dl class="facts">${facts.map(([k, v]) => `<dt>${e(k)}</dt><dd dir="auto">${e(v)}</dd>`).join("")}</dl>` : ""}

    ${sections}

    <h2>النسخ وروابط التحميل</h2>
    ${verHtml}
    <p class="note">لحماية الروابط تُفتح روابط التحميل من صفحة اللعبة داخل الموقع بعد خطوة التحقق.</p>
    <p><a class="btn" href="${e(target)}">فتح روابط التحميل</a></p>

    ${str(data.nt) ? `<h2>ملاحظات</h2><p class="desc" dir="auto">${e(str(data.nt))}</p>` : ""}

    ${related ? `<h2>ألعاب أخرى${platform ? " من " + e(platform) : ""}</h2><ul class="rel">${related}</ul>` : ""}
  </main>
  <footer>ZE ZERO — مكتبة ألعاب وتطبيقات. <a href="${e(SITE_URL)}/">الصفحة الرئيسية</a></footer>
</body>
</html>`;
}

async function main() {
  const games = await fetchGames();
  const categories = await fetchCategories();

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const activeSlugs = new Set();
  const sitemapUrls = [];

  // Pass 1: slugs (same rule as before), so related-game links can point at real pages.
  const planned = [];
  {
    const seen = new Set();
    for (const item of games) {
      const base = getSlug(item);
      if (!base) continue;
      let slug = base, n = 2;
      while (seen.has(slug)) slug = `${base}-${n++}`;
      seen.add(slug);
      planned.push({ item, slug });
    }
  }
  const relatedFor = (entry) =>
    planned
      .filter((o) => o.slug !== entry.slug && o.item.data?.c && o.item.data.c === entry.item.data?.c)
      .slice(0, 6)
      .map((o) => ({ slug: o.slug, name: str(o.item.data.n), img: /^https?:\/\//i.test(str(o.item.data.img)) ? str(o.item.data.img) : "" }));

  for (const item of games) {
    const baseSlug = getSlug(item);
    if (!baseSlug) {
      console.warn(`Skipping item with invalid slug: ${item?.id}`);
      continue;
    }

    // Match frontend gpSlugs(): keep every game and suffix duplicate slugs.
    let slug = baseSlug;
    let suffix = 2;
    while (activeSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    activeSlugs.add(slug);

    const gameDir = path.join(OUT_DIR, slug);

    fs.mkdirSync(gameDir, { recursive: true });

    const pageFile = path.join(
      gameDir,
      "index.html"
    );

    fs.writeFileSync(
      pageFile,
      makeGameHtml(item, slug, { categories, related: relatedFor({ item, slug }) }),
      "utf8"
    );

    sitemapUrls.push(
      `<url><loc>${xmlEscape(
        `${SITE_URL}/game/${slug}/`
      )}</loc></url>`
    );
  }

  // Remove only pages created by this generator.
  for (const entry of fs.readdirSync(OUT_DIR, {
    withFileTypes: true,
  })) {
    if (!entry.isDirectory()) continue;

    const gameDir = path.join(OUT_DIR, entry.name);

    const pageFile = path.join(
      gameDir,
      "index.html"
    );

    if (!fs.existsSync(pageFile)) continue;

    const content = fs.readFileSync(
      pageFile,
      "utf8"
    );

    if (
      content.includes("ZE-GENERATED-GAME-PAGE") &&
      !activeSlugs.has(entry.name)
    ) {
      fs.rmSync(gameDir, {
        recursive: true,
        force: true,
      });
    }
  }

  const sitemap =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${sitemapUrls.join("\n")}\n` +
    `</urlset>\n`;

  fs.writeFileSync(
    SITEMAP_FILE,
    sitemap,
    "utf8"
  );

  console.log(
    `Generated ${activeSlugs.size} game pages.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
