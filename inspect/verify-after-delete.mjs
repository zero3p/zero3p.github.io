// READ-ONLY verification after the owner deleted item 251. Uses the public anon REST API like any visitor; generates pages only inside the runner.
import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process";
const core = fs.readFileSync("seo/assets/js/ze-core.js", "utf8");
const URL_ = /SB_URL='([^']+)'/.exec(core)[1], KEY = /SB_KEY='([^']+)'/.exec(core)[1];
const H = { apikey: KEY, Authorization: "Bearer " + KEY };
const rows = await (await fetch(`${URL_}/rest/v1/items?select=id,data&order=id.desc`, { headers: H })).json();
const say = (k, v) => console.log("VERIFY " + k + " " + (typeof v === "string" ? v : JSON.stringify(v)));
say("items_total", rows.length);
const fc = rows.filter((r) => /fc\s*-?\s*27/i.test(`${r.data?.n} ${r.data?.a}`));
say("fc27_items", fc.map((r) => ({ id: r.id, n: r.data.n, c: r.data.c, cn: r.data.cn, s: r.data.s, gv: r.data.gv, slugField: r.data.slug || null, archived: !!r.data.archived, topLinkKinds: Object.fromEntries(["u","up","tr","ad","ad2","sv","lc","rv"].filter((k) => r.data[k]).map((k) => [k, r.data[k] === "@" ? "masked" : /^https?:/.test(r.data[k]) ? "url(hidden)" : r.data[k]])) })));
say("id251_exists", rows.some((r) => r.id === 251)); say("id188_exists", rows.some((r) => r.id === 188)); say("id6_exists", rows.some((r) => r.id === 6));
const stats = await (await fetch(`${URL_}/rest/v1/game_stats?select=game,likes,dislikes`, { headers: H })).json();
say("stats_EA_FC27", stats.filter((x) => x.game === "EA Sports FC 27"));
// generator (seo-game-pages code) inside the runner
execSync("node scripts/build-pages.mjs", { cwd: "seo", env: { ...process.env, SITE_URL: "https://zero3p.github.io", SUPABASE_URL: URL_, SUPABASE_KEY: KEY }, stdio: "pipe" });
const gen = fs.readdirSync("seo/game", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const main = fs.readdirSync("main/game", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
say("generated_pages", gen.length); say("main_pages", main.length);
say("in_main_but_NOT_generated (bot would remove)", main.filter((s) => !gen.includes(s)));
say("generated_but_not_in_main (new)", gen.filter((s) => !main.includes(s)));
say("generated_fc27_slugs", gen.filter((s) => /fc-27|ea-sports-fc/.test(s)));
const page = (s) => fs.readFileSync(`seo/game/${s}/index.html`, "utf8");
for (const s of gen.filter((x) => /fc-27|ea-sports-fc/.test(x))) { const h = page(s); say("page " + s, { title: (/<title>([^<]*)/.exec(h) || [])[1], canonical: (/rel="canonical" href="([^"]*)"/.exec(h) || [])[1], size: (/الحجم<\/dt><dd[^>]*>([^<]*)/.exec(h) || [])[1], cn: (/رقم النسخة[^<]*<\/dt><dd[^>]*>([^<]*)/.exec(h) || [])[1], redirect: /location\.replace/.test(h), robots: /index,follow/.test(h), related: [...h.matchAll(/class="rel"[\s\S]*?<\/ul>/g)].flatMap((m) => [...m[0].matchAll(/\/game\/([^/"]+)\//g)].map((x) => x[1])) }); }
const sm = fs.readFileSync("seo/sitemap-games.xml", "utf8"); const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
say("sitemap", { urls: urls.length, unique: new Set(urls).size === urls.length, has_fc27_2: urls.some((u) => u.endsWith("/ea-sports-fc-27-2/")), has_fc27: urls.some((u) => u.endsWith("/ea-sports-fc-27/")), has_fc_27: urls.some((u) => u.endsWith("/fc-27/")), matchesPages: urls.length === gen.length, allExist: urls.every((u) => gen.includes(u.replace("https://zero3p.github.io/game/", "").replace(/\/$/, ""))) });
const dead = []; let links = 0; for (const s of gen) for (const m of page(s).matchAll(/href="https:\/\/zero3p\.github\.io\/game\/([^/"]+)\/"/g)) { links++; if (!gen.includes(m[1])) dead.push(s + " -> " + m[1]); }
const canonBad = gen.filter((s) => !page(s).includes(`rel="canonical" href="https://zero3p.github.io/game/${s}/"`));
say("internal_game_links", { checked: links, dead, canonicalWrong: canonBad, withRedirect: gen.filter((s) => /location\.replace/.test(page(s))).length });
// who links to the removed page today (main's committed static pages + old SPA links)
say("main_pages_linking_to_-2", main.filter((s) => /ea-sports-fc-27-2\//.test(fs.readFileSync(`main/game/${s}/index.html`, "utf8")) && s !== "ea-sports-fc-27-2"));
// touch 1797634333
// 1797634411
