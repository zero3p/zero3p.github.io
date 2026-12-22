import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const SITE_URL = "https://zero3p.github.io";
const failures = [];

function fail(message) {
  failures.push(message);
}

function read(relativePath) {
  const fullPath = path.join(ROOT, relativePath);
  if (!fs.existsSync(fullPath)) {
    fail("Missing required file: " + relativePath);
    return "";
  }
  return fs.readFileSync(fullPath, "utf8");
}

function checkExternalAssets(html) {
  const scriptPattern = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = scriptPattern.exec(html))) {
    const src = match[1];
    if (/^(?:https?:)?\/\//i.test(src)) continue;
    const relative = src.split(/[?#]/, 1)[0].replace(/^\//, "");
    if (!relative) continue;
    const source = read(relative);
    if (!/\.m?js$/i.test(relative) || !source) continue;
    const checked = spawnSync(process.execPath, ["--check", relative], {
      cwd: ROOT,
      encoding: "utf8"
    });
    if (checked.status !== 0) {
      fail("JavaScript syntax error in " + relative + ": " + (checked.stderr || checked.stdout || "node --check failed").trim());
    }
  }

  const stylePattern = /<link\b[^>]*\bhref=["']([^"']+\.css(?:[?#][^"']*)?)["'][^>]*>/gi;
  while ((match = stylePattern.exec(html))) {
    const href = match[1];
    if (/^(?:https?:)?\/\//i.test(href)) continue;
    const relative = href.split(/[?#]/, 1)[0].replace(/^\//, "");
    read(relative);
  }
}

function checkInlineScripts(html, label) {
  const pattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  let index = 0;

  while ((match = pattern.exec(html))) {
    index += 1;
    const attributes = match[1] || "";
    const source = match[2] || "";

    if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;
    if (/application\/ld\+json/i.test(attributes)) continue;

    try {
      new vm.Script(source, { filename: label + ":inline-" + index });
    } catch (error) {
      fail("JavaScript syntax error in " + label + ", inline script " + index + ": " + error.message);
    }
  }
}

const indexHtml = read("index.html");
checkExternalAssets(indexHtml);
if (!/^\s*<!doctype html>/i.test(indexHtml)) fail("index.html must start with a doctype.");
if (!/<meta\s+name=["']viewport["']/i.test(indexHtml)) fail("index.html is missing its viewport meta tag.");
if (!/<title>[^<]+<\/title>/i.test(indexHtml)) fail("index.html is missing its page title.");
if (!/manifest\.webmanifest/.test(indexHtml)) fail("index.html is missing the PWA manifest link.");
if (!/logo\.png/.test(indexHtml)) fail("index.html is missing the site logo reference.");
checkInlineScripts(indexHtml, "index.html");

const homepageIds = [...indexHtml.matchAll(/\s+id=["']([^"']+)["']/gi)].map(match => match[1]);
const homepageIdSet = new Set(homepageIds);
if (homepageIdSet.size !== homepageIds.length) {
  const seenIds = new Set();
  const duplicates = homepageIds.filter(id => seenIds.has(id) || !seenIds.add(id));
  fail("index.html contains duplicate element IDs: " + [...new Set(duplicates)].join(", "));
}

// These are client-rendered pages selected by the URL hash, not DOM anchors.
const virtualPages = new Set(["home", "about", "privacy", "contact", "terms"]);
const hashLinks = [...indexHtml.matchAll(/\shref=["']#([^"' ]+)["']/gi)].map(match => match[1]);
for (const target of hashLinks) {
  if (!homepageIdSet.has(target) && !virtualPages.has(target)) {
    fail("index.html contains a broken in-page link: #" + target);
  }
}


const manifestText = read("manifest.webmanifest");
let manifest;
try {
  manifest = JSON.parse(manifestText);
} catch (error) {
  fail("manifest.webmanifest is not valid JSON: " + error.message);
}
if (manifest && Array.isArray(manifest.icons) && manifest.icons.length) {
  for (const icon of manifest.icons) {
    const iconPath = String(icon.src || "").replace(/^\//, "");
    if (!iconPath || !fs.existsSync(path.join(ROOT, iconPath))) {
      fail("PWA icon file is missing: " + (icon.src || "(empty)"));
    }
  }
} else {
  fail("PWA manifest must define at least one icon.");
}

const packageText = read("package.json");
let packageData;
try {
  packageData = JSON.parse(packageText);
} catch (error) {
  fail("package.json is not valid JSON: " + error.message);
}
const repositoryUrl = packageData && packageData.repository ? packageData.repository.url || "" : "";
if (repositoryUrl !== "https://github.com/zero3p/zero3p.github.io.git") {
  fail("package.json repository URL must be the public ZE ZERO repository URL.");
}
if (/\/\/[^/ \t\r\n:@]+:[^@ \t\r\n]+@/.test(repositoryUrl)) {
  fail("package.json repository URL must not contain embedded credentials.");
}

for (const relativePath of ["scripts/build-pages.mjs", "service-worker.js"]) {
  read(relativePath);
  const checked = spawnSync(process.execPath, ["--check", relativePath], {
    cwd: ROOT,
    encoding: "utf8"
  });
  if (checked.status !== 0) {
    fail("JavaScript syntax error in " + relativePath + ": " + (checked.stderr || checked.stdout || "node --check failed").trim());
  }
}

const buildScript = fs.readFileSync(path.join(ROOT, "scripts/build-pages.mjs"), "utf8");
const slugifyMatch = buildScript.match(/function slugify\(value\)\s*\{[\s\S]*?\n\}/);
if (!slugifyMatch) {
  fail("scripts/build-pages.mjs is missing its slugify function.");
} else {
  try {
    const slugify = new Function(slugifyMatch[0] + "\nreturn slugify;")();
    for (const [input, expected] of [
      ["The Last of Us", "the-last-of-us"],
      ["Pokémon Café", "pokemon-cafe"],
      ["Assassin's Creed Unity", "assassin-s-creed-unity"]
    ]) {
      if (slugify(input) !== expected) {
        fail("Game slug generation failed for " + input + ": expected " + expected + ", got " + slugify(input));
      }
    }
  } catch (error) {
    fail("Unable to test game slug generation: " + error.message);
  }
}

const gameRoot = path.join(ROOT, "game");
if (!fs.existsSync(gameRoot)) fail("Missing game/ directory.");

const gameSlugs = fs.existsSync(gameRoot)
  ? fs.readdirSync(gameRoot, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && fs.existsSync(path.join(gameRoot, entry.name, "index.html")))
      .map(entry => entry.name)
      .sort()
  : [];

const sitemap = read("sitemap-games.xml");
if (!/<urlset\b[^>]*>/.test(sitemap) || !/<\/urlset>\s*$/.test(sitemap)) {
  fail("sitemap-games.xml has an invalid urlset wrapper.");
}
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
const sitemapSet = new Set(sitemapUrls);
if (sitemapUrls.length !== sitemapSet.size) fail("sitemap-games.xml contains duplicate URLs.");
if (sitemapUrls.length !== gameSlugs.length) {
  fail("Sitemap/page count mismatch: " + sitemapUrls.length + " sitemap URLs vs " + gameSlugs.length + " game pages.");
}

let legacyPages = 0;
for (const slug of gameSlugs) {
  const relativePath = "game/" + slug + "/index.html";
  const html = read(relativePath);
  const canonical = SITE_URL + "/game/" + slug + "/";

  if (!/^\s*<!doctype html>/i.test(html)) fail(relativePath + " is missing its doctype.");
  if (!html.includes("ZE-GENERATED-GAME-PAGE")) fail(relativePath + " is missing the generated-page marker.");
  if (!html.includes('rel="canonical" href="' + canonical + '"')) fail(relativePath + " has an incorrect canonical URL.");
  if (!sitemapSet.has(canonical)) fail(relativePath + " is missing from sitemap-games.xml.");
  if (!/<title>[^<]+<\/title>/i.test(html)) fail(relativePath + " is missing its title.");
  checkInlineScripts(html, relativePath);

  // New template: readable page, no forced redirect, button to the SPA page.
  // Pages still in the legacy template (committed before the next bot run) only warn.
  if (/location\.replace/.test(html)) {
    legacyPages++;
  } else {
    if (!/<h1[\s>]/i.test(html)) fail(relativePath + " has no <h1>.");
    if (!html.includes("?gp=%2Fgame%2F" + slug + "%2F")) fail(relativePath + " is missing its button to the site game page.");
    if (!/application\/ld\+json/.test(html)) fail(relativePath + " is missing JSON-LD.");
  }
}
if (legacyPages) console.warn("Note: " + legacyPages + " game page(s) still use the legacy redirect template; the build-pages bot will regenerate them.");

const robotsTxt = read("robots.txt");
if (!robotsTxt.includes(SITE_URL + "/sitemap-games.xml")) fail("robots.txt does not list sitemap-games.xml.");

for (const url of sitemapUrls) {
  if (!url.startsWith(SITE_URL + "/game/")) {
    fail("Unexpected non-game URL in sitemap: " + url);
    continue;
  }
  const slug = url.slice((SITE_URL + "/game/").length).replace(/\/$/, "");
  if (!gameSlugs.includes(slug)) fail("Sitemap points to a missing game page: " + url);
}

if (failures.length) {
  console.error("ZE ZERO validation failed with " + failures.length + " issue(s):");
  for (const failure of failures) console.error("- " + failure);
  process.exitCode = 1;
} else {
  console.log("ZE ZERO validation passed: homepage, PWA manifest, service worker, build script, " + gameSlugs.length + " game pages, and sitemap.");
}
