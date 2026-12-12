// Writes /about/, /privacy/, /contact/ and /terms/ from the same text the app shows (assets/js/ze-core.js).
// Run after editing that text: node scripts/build-info-pages.mjs   (--check fails if the pages are stale)
import fs from "node:fs";
import vm from "node:vm";

const SITE = "https://zero3p.github.io";
const core = fs.readFileSync("assets/js/ze-core.js", "utf8");
const block = core.slice(core.indexOf("var PG={home:"), core.indexOf("\nfunction curPg()"));
const ctx = { lang: "ar" };
vm.runInNewContext(block, ctx);

const descriptions = {
  about: "تعرّف على موقع ZE ZERO وما يقدمه.",
  privacy: "البيانات التي يتعامل معها موقع ZE ZERO وكيف تُستخدم.",
  contact: "طرق التواصل مع موقع ZE ZERO.",
  terms: "شروط استخدام موقع ZE ZERO.",
};
const keys = Object.keys(descriptions);
const body = (key, lang) => {
  ctx.lang = lang;
  return ctx.PGS[key]()
    .replace(/<a class="back"[^>]*>[^<]*<\/a>/, "")
    .replace(/href="#(about|privacy|contact|terms)"/g, 'href="/$1/"');
};

let stale = 0;
for (const key of keys) {
  const nav = ['<a href="/">الرئيسية</a>']
    .concat(keys.map((k) => `<a href="/${k}/">${ctx.PG[k].ar}</a>`))
    .join(" · ");
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${ctx.PG[key].ar} | ZE ZERO</title>
<meta name="description" content="${descriptions[key]}">
<link rel="canonical" href="${SITE}/${key}/">
<link rel="icon" href="/logo.png" type="image/png">
<link rel="stylesheet" href="/assets/css/ze-zero.css?v=20261213-fixes-1">
</head>
<body>
<main class="pg">
<nav>${nav}</nav>
${body(key, "ar")}
<hr>
<section lang="en" dir="ltr">
${body(key, "en")}
</section>
</main>
</body>
</html>
`;
  const file = `${key}/index.html`;
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== html) {
      console.error("Stale page: " + file);
      stale++;
    }
  } else {
    fs.mkdirSync(key, { recursive: true });
    fs.writeFileSync(file, html);
  }
}
if (stale) process.exitCode = 1;
