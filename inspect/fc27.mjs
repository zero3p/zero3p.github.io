// READ-ONLY: prints the real data of the FC 27 items from the public REST API (anon key, same as every visitor). Link URLs are never printed, only their kind.
import fs from "node:fs";
const core = fs.readFileSync("assets/js/ze-core.js", "utf8");
const URL_ = /SB_URL='([^']+)'/.exec(core)[1], KEY = /SB_KEY='([^']+)'/.exec(core)[1];
const kind = (u) => (u == null || u === "" ? "empty" : u === "@" ? "masked(@)" : u === "#" ? "none(#)" : /^https?:\/\//i.test(u) ? "REAL-URL-HIDDEN" : "other");
const H = { apikey: KEY, Authorization: "Bearer " + KEY };
const rows = await (await fetch(`${URL_}/rest/v1/items?select=id,data&order=id.desc`, { headers: H })).json();
const fc = rows.filter((r) => /fc\s*-?\s*27|ea sports fc 27/i.test(`${r.data?.n} ${r.data?.a}`));
const stats = await (await fetch(`${URL_}/rest/v1/game_stats?select=game,likes,dislikes`, { headers: H })).json();
const dl = await (await fetch(`${URL_}/functions/v1/download-counts`, { headers: { ...H, Origin: "https://zero3p.github.io" } })).json().catch(() => ({}));
for (const r of fc) {
  const d = r.data, ver = (d.versions || []).map((v) => ({ label: v.label, cn: v.cn, rg: v.rg, gv: v.gv, s: v.s, fm: v.fm, lang: v.lang, rq: v.rq, links: (v.links || []).map((l) => ({ t: l.t, f: l.f, u: kind(l.u) })) }));
  const top = Object.fromEntries(["u", "up", "tr", "ad", "ad2", "sv", "lc", "rv", "dp"].filter((k) => d[k] != null && d[k] !== "").map((k) => [k, kind(d[k])]));
  console.log("ITEM " + JSON.stringify({ id: r.id, n: d.n, a: d.a, c: d.c, archived: !!d.archived, featured: !!d.featured, cn: d.cn, s: d.s, yr: d.yr, rg: d.rg, gv: d.gv, fm: d.fm, lang: d.lang, rq: d.rq, genres: d.genres, mode: d.mode, network: d.network, d: d.d, nt: d.nt ? "(has note)" : "", hasPw: !!d.pw, img: d.img ? d.img.replace(/^.*\//, "") : "", topLinks: top, versions: ver, sections: (d.sections || []).map((s) => s.type), extraKeys: Object.keys(d).filter((k) => !["n","a","c","d","s","cn","yr","rg","gv","fm","lang","rq","genres","mode","network","versions","sections","img","u","up","tr","ad","ad2","sv","lc","rv","dp","nt","pw","archived","featured"].includes(k)) }));
  console.log("  STATS " + JSON.stringify(stats.filter((x) => x.game === d.n)) + " DL " + JSON.stringify(Object.entries(dl).filter(([k]) => k === d.n || k.startsWith(d.n)).slice(0, 3)));
}
console.log("MATCHES " + fc.length + " of " + rows.length);
