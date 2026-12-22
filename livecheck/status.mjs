// READ-ONLY status probe of the published site + production API (anon key from public front-end code). No writes.
const SITE="https://zero3p.github.io";
const say=(k,v)=>console.log("LIVE "+k+" "+(typeof v==="string"?v:JSON.stringify(v)));
const home=await (await fetch(SITE+"/?t="+Date.now())).text();
const core=await (await fetch(SITE+"/assets/js/ze-core.js?t="+Date.now())).text();
const U=/SB_URL='([^']+)'/.exec(core)[1],K=/SB_KEY='([^']+)'/.exec(core)[1];
const H={apikey:K,Authorization:"Bearer "+K};
for(const [n,p] of [["items","items?select=id&limit=1"],["game_stats","game_stats?select=game&limit=1"],["site_categories","site_categories?select=slug&limit=1"]]){
  const r=await fetch(U+"/rest/v1/"+p,{headers:H}); const t=await r.text(); say("rest_"+n,{status:r.status,body:t.slice(0,160)});
}
const a=await fetch(U+"/auth/v1/health",{headers:{apikey:K}}); say("auth_health",{status:a.status});
const f=await fetch(U+"/functions/v1/get-links",{method:"OPTIONS"}); say("functions_options",{status:f.status});
say("home",{status:200,bytes:home.length});
for(const p of ["/robots.txt","/sitemap.xml","/sitemap-games.xml","/game/hades/","/game/ea-sports-fc-27/","/game/ea-sports-fc-27-2/","/game/fc-27/","/game/ea-sports-fc-26/","/404.html","/privacy/","/contact/","/terms/","/about/"]){
  const r=await fetch(SITE+p,{redirect:"manual"}); const t=await r.text(); say("page "+p,{status:r.status,bytes:t.length,redirectJS:/location\.replace/.test(t),h1:/<h1/.test(t)});
}
const sm=await (await fetch(SITE+"/sitemap-games.xml")).text(); const urls=[...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]); say("sitemap_games",{n:urls.length,unique:new Set(urls).size,fc27:urls.filter(u=>/fc-27/.test(u))});
const rb=await (await fetch(SITE+"/robots.txt")).text(); say("robots",rb.split("\n").filter(l=>/sitemap/i.test(l)));
// sample static pages
let bad=[],redir=0,n=0; for(const u of urls.filter((_,i)=>i%6===0)){const r=await fetch(u,{redirect:"manual"});n++;const t=await r.text();if(r.status!==200)bad.push(r.status+" "+u);if(/location\.replace/.test(t))redir++;}
say("sample_static",{checked:n,bad,legacyRedirect:redir});
