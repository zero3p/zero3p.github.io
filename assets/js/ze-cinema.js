/* ZE ZERO GAME CINEMA: preview + gameplay highlights (additive; uses existing game-media data) */
(function(){try{
var Z={players:[],cur:null,hl:false},YT='https://www.youtube-nocookie.com',D=document;
function AR(){try{return lang=='ar'}catch(e){return true}}
function el(t,c){var e=D.createElement(t);if(c)e.className=c;return e}
function btn(c,txt,label,fn){var b=el('button',c);b.type='button';b.textContent=txt;b.setAttribute('aria-label',label);b.onclick=function(e){e.stopPropagation();fn(e)};return b}
function auto(){try{if(matchMedia('(prefers-reduced-motion: reduce)').matches||matchMedia('(pointer: coarse)').matches||matchMedia('(max-width: 820px)').matches)return false}catch(e){}try{var c=navigator.connection;if(c&&(c.saveData||/(^|-)2g$/.test(c.effectiveType||'')))return false}catch(e){}return true}
function poster(id){var i=el('img');i.alt='';i.loading='lazy';i.referrerPolicy='no-referrer';i.src='https://i.ytimg.com/vi/'+id+'/maxresdefault.jpg';i.onload=function(){if(i.naturalWidth<200)i.src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg'};i.onerror=function(){i.onerror=null;i.src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg'};return i}
function post(f,o){try{f.contentWindow.postMessage(JSON.stringify(o),YT)}catch(e){}}
function cmd(f,fn,a){post(f,{event:'command',func:fn,args:a||[]})}
function mkIfr(id,q){var f=el('iframe');f.src=YT+'/embed/'+id+'?playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1&origin='+encodeURIComponent(location.origin)+q;f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;f.title='';f.referrerPolicy='strict-origin-when-cross-origin';f.onload=function(){[0,400,1200,2500].forEach(function(ms){setTimeout(function(){if(f.isConnected)post(f,{event:'listening',id:1,channel:'widget'})},ms)})};return f}
function act(p){if(Z.cur&&Z.cur!==p){try{Z.cur.stop()}catch(e){}}Z.cur=p}
function destroy(){Z.players.forEach(function(p){try{p.stop();if(p.io)p.io.disconnect()}catch(e){}});Z.players=[];Z.cur=null;Z.hl=false}
window.addEventListener('message',function(e){for(var i=0;i<Z.players.length;i++){var p=Z.players[i];if(p.ifr&&e.source===p.ifr.contentWindow){var d=e.data;if(typeof d==='string'){try{d=JSON.parse(d)}catch(x){return}}if(!d)return;var s=null;if(d.event==='onStateChange'&&typeof d.info==='number')s=d.info;else if(d.event==='infoDelivery'&&d.info&&typeof d.info.playerState==='number')s=d.info.playerState;if(s!==null)p.onState(s);return}}});
D.addEventListener('visibilitychange',function(){Z.players.forEach(function(p){if(p.kind==='prev'){if(D.hidden)p.pauseAuto();else if(p.vis)p.tryAuto()}})});

/* Official Game Preview: 25s muted autoplay clip, play/pause + manual sound */
function Prev(host,v){
 var p={kind:'prev',ifr:null,st:-1,muted:true,userPaused:false,vis:false,t:0},A=AR(),S=4,E=29;
 var w=el('div','zc-st');p.root=w;w.appendChild(poster(v.id));w.appendChild(el('div','zc-veil'));
 var big=btn('zc-big','\u25B6',A?'\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0645\u0639\u0627\u064A\u0646\u0629':'Play preview',function(){toggle()});w.appendChild(big);
 var bar=el('div','zc-bar'),pp=btn('zc-cb','\u25B6',A?'\u062A\u0634\u063A\u064A\u0644 / \u0625\u064A\u0642\u0627\u0641':'Play / Pause',function(){toggle()}),sn=btn('zc-cb','\uD83D\uDD07',A?'\u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0635\u0648\u062A':'Unmute',function(){sound()});
 bar.appendChild(pp);bar.appendChild(sn);w.appendChild(bar);
 function ui(){var pl=p.st===1||p.st===3;w.classList.toggle('pl',p.st===1);pp.textContent=pl?'\u23F8':'\u25B6';sn.textContent=p.muted?'\uD83D\uDD07':'\uD83D\uDD0A';sn.setAttribute('aria-label',p.muted?(A?'\u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0635\u0648\u062A':'Unmute'):(A?'\u0643\u062A\u0645 \u0627\u0644\u0635\u0648\u062A':'Mute'))}
 p.load=function(muted){if(p.ifr)return;act(p);p.muted=muted;p.ended=false;var f=mkIfr(v.id,'&autoplay=1&mute='+(muted?1:0)+'&controls=0&disablekb=1&fs=0&start='+S+'&end='+E);w.insertBefore(f,w.firstChild.nextSibling);p.ifr=f;p.st=-1;clearTimeout(p.t);p.t=setTimeout(function(){if(p.ifr===f&&p.st!==1&&p.st!==3){p.stop()}},7000);ui()};
 p.stop=function(){clearTimeout(p.t);if(p.ifr&&p.ifr.parentNode)p.ifr.parentNode.removeChild(p.ifr);p.ifr=null;p.st=-1;ui();if(Z.cur===p)Z.cur=null};
 p.onState=function(s){p.st=s;if(s===1)clearTimeout(p.t);if(s===0){p.ended=true;p.userPaused=true}ui()};
 p.pauseAuto=function(){if(p.ifr&&p.st===1){cmd(p.ifr,'pauseVideo');p.autoPaused=true}};
 p.tryAuto=function(){if(p.userPaused||Z.hl||!auto())return;if(!p.ifr)p.load(true);else if(p.st!==1){cmd(p.ifr,'playVideo');p.autoPaused=false}};
 function toggle(){
  if(!p.ifr){p.userPaused=false;p.load(p.muted);return}
  act(p);
  if(p.ended){p.ended=false;p.userPaused=false;cmd(p.ifr,'seekTo',[S,true]);cmd(p.ifr,'playVideo');return}
  if(p.st===1){p.userPaused=true;cmd(p.ifr,'pauseVideo')}else{p.userPaused=false;cmd(p.ifr,'playVideo')}
 }
 function sound(){
  if(!p.ifr){p.userPaused=false;p.load(false);return}
  p.muted=!p.muted;if(p.muted)cmd(p.ifr,'mute');else{cmd(p.ifr,'unMute');cmd(p.ifr,'setVolume',[100])}ui();
 }
 if('IntersectionObserver' in window){p.io=new IntersectionObserver(function(es){var vis=es[es.length-1].isIntersecting;p.vis=vis;if(vis){if(!D.hidden)p.tryAuto()}else p.pauseAuto()},{threshold:.5});p.io.observe(w)}
 Z.players.push(p);ui();return w}

/* Gameplay Highlights: tap to play, one at a time, fullscreen supported */
function Card(v){
 var p={kind:'hl',ifr:null,st:-1},A=AR();
 var c=el('div','zc-card');p.root=c;c.setAttribute('role','button');c.tabIndex=0;c.setAttribute('aria-label',A?'\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0645\u0642\u0637\u0639':'Play clip');
 var im=poster(v.id);c.appendChild(im);
 var b=el('div','zc-big');b.textContent='\u25B6';c.appendChild(b);
 var cap=el('div','zc-cap');cap.textContent=v.title||(A?'\u0644\u0642\u0637\u0627\u062A \u0645\u0646 \u0627\u0644\u0644\u0639\u0628':'Gameplay');c.appendChild(cap);
 var fs=btn('zc-cb zc-fs','\u26F6',A?'\u0645\u0644\u0621 \u0627\u0644\u0634\u0627\u0634\u0629':'Fullscreen',function(){var r=c.requestFullscreen||c.webkitRequestFullscreen;try{if(D.fullscreenElement||D.webkitFullscreenElement){(D.exitFullscreen||D.webkitExitFullscreen).call(D)}else if(r)r.call(c);else if(p.ifr&&p.ifr.requestFullscreen)p.ifr.requestFullscreen()}catch(e){}});c.appendChild(fs);
 p.stop=function(){if(p.ifr&&p.ifr.parentNode)p.ifr.parentNode.removeChild(p.ifr);p.ifr=null;p.st=-1;c.classList.remove('on');if(Z.cur===p)Z.cur=null;if(Z.cur===null||Z.cur.kind!=='hl')Z.hl=false};
 p.onState=function(s){p.st=s;if(s===0){p.stop();Z.players.forEach(function(q){if(q.kind==='prev')q.userPaused=true})}};
 function play(){if(p.ifr)return;act(p);Z.hl=true;Z.players.forEach(function(q){if(q.kind==='prev'){q.userPaused=true}});var f=mkIfr(v.id,'&autoplay=1&controls=1&fs=1');c.insertBefore(f,fs);p.ifr=f;c.classList.add('on')}
 c.onclick=play;c.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();play()}};
 Z.players.push(p);return c}

var STOP={the:1,of:1,a:1,an:1,and:1,for:1,to:1,in:1,on:1,at:1,with:1,vs:1};
var BAD=/review|reaction|react\b|\bmods?\b|modded|tutorial|\bguide\b|how to|\btips?\b|tier list|ranking|top \d+|\bvs\b|versus|unboxing|crack|download|livestream|\bstream(ing)?\b|fan[- ]?(made|film|game)|leak|rumou?r|let'?s play|lets play|commentary|explained|analysis|breakdown|comparison|\bbest\b|\bworst\b|easter egg|secrets?\b|speed ?run|glitch|cheats?|trainer|install|\bapk\b|giveaway|\bnews\b|\u0645\u0631\u0627\u062C\u0639\u0629|\u0634\u0631\u062D|\u062A\u062D\u0645\u064A\u0644|\u062A\u062C\u0631\u0628\u0629/i;
var BRAND={marvel:1,marvels:1,disney:1,tom:1,clancys:1,sid:1,meiers:1,sony:1,bethesda:1,ubisoft:1,rockstar:1,capcom:1,konami:1,nintendo:1,microsoft:1,ea:1,sports:1,tm:1,original:1};
var EDIT=/remake|remaster(ed)?|reboot|reimagined|definitive|reloaded/i;
var GENW='trailer teaser gameplay game play walkthrough official launch story combat cinematic announcement announce reveal footage ingame in demo preview overview first look full match part pt episode ep clip video vol volume chapter level mission stage round day season boss campaign multiplayer coop co op battle race action new live version edition 4k 8k hd uhd 60fps 1080p 720p ps4 ps5 ps3 ps2 psp pc xbox one series x s switch playstation e3 gamescom summer showcase state of play tv spot opening intro release date world premiere extended short full the game games'.split(' ');
var GEN={};GENW.forEach(function(w){GEN[w]=1});
var ROM={ii:2,iii:3,iv:4,vi:6,vii:7,viii:8,ix:9};
function norm(s){var x=String(s||'').toLowerCase();try{x=x.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')}catch(e){}return x.replace(/[\u2019'`\u00B4]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9\u0600-\u06ff]+/g,' ').trim()}
function cleanName(n){var s=String(n||'');s=s.replace(/[\u2122\u00AE\u00A9]/g,' ').replace(/_/g,' ').replace(/\(.*?\)|\[.*?\]/g,' ').replace(/\bv?\d+(\.\d+){1,}\b/gi,' ').replace(/\+\s*(\d+\s*)?(dlcs?|updates?)\b.*$/i,' ').replace(/\b(update|patch|dlcs?|repack|backport|fix|pkg|usa|eur|jpn|multi\d*)\b.*$/i,' ').replace(/\b(deluxe|ultimate|gold|digital|standard|premium|day one|special|collector'?s|launch)\s+edition\b/gi,' ').replace(/\b(ps[1-5]|psp|ps ?vita|pkg|ps one)\b/gi,' ').replace(/\bgame of the year( edition)?\b|\bgoty\b/gi,' ').replace(/\s+-\s*$/,' ').replace(/\s+/g,' ').trim();return s||String(n||'').trim()}
function shortName(n){var s=cleanName(n),m=/^(.{3,}?)\s*(?::|\u2013|\u2014|\s-\s)\s*.+$/.exec(s);return m?m[1].trim():s}
function numTok(x){return /^\d{1,4}$/.test(x)?x:(ROM[x]?String(ROM[x]):null)}
function ginfo(o){var tk=norm(cleanName(o.n)).split(' ').filter(Boolean),sig=[],nums=[];tk.forEach(function(x){var nn=numTok(x);if(nn!==null)nums.push(nn);else if(!STOP[x])sig.push(x)});return{sig:sig,nums:nums,edit:EDIT.test(o.n||''),yr:parseInt(o.yr,10)||0}}
function rel(v,g,strict){
 var t=String(v.title||'');if(!t||BAD.test(t))return null;
 var tt=norm(t).replace(/\b(trailer|teaser|gameplay|walkthrough|part|pt|episode|ep|clip|video|vol|volume|chapter|level|mission|stage|round|day|season|match|no)\s*\d+\b/g,' '),tk=tt.split(' ').filter(Boolean);
 if(EDIT.test(t)&&!g.edit)return null;
 var yrs=tk.filter(function(x){return /^(19|20)\d\d$/.test(x)&&g.nums.indexOf(x)<0});
 if(g.yr&&yrs.length&&yrs.every(function(y){return Math.abs(+y-g.yr)>1}))return null;
 var tn=[];tk.forEach(function(x){if(/^(19|20)\d\d$/.test(x)&&g.nums.indexOf(x)<0)return;var nn=numTok(x);if(nn!==null)tn.push(nn)});
 var hit=0;g.sig.forEach(function(w){if(tk.indexOf(w)>-1)hit++});
 var need=Math.max(1,Math.ceil(g.sig.length*.6)),left=tk.filter(function(x){return g.sig.indexOf(x)<0&&!STOP[x]&&!GEN[x]&&numTok(x)===null&&x.length>1});
 if(hit>=need&&hit>0){
  if(left.some(function(x){return !BRAND[x]}))return null;
  if(tn.length){if(!g.nums.length||!tn.some(function(n){return g.nums.indexOf(n)>-1}))return null}
  else if(g.nums.length)return null;
  return{named:true}}
 if(hit>0)return null;
 if(strict)return null;
 if(left.length>1||tn.length)return null;
 return{named:false}}
function pscore(t){t=String(t||'');if(/official[^|]*trailer/i.test(t))return 5;if(/(launch|story|cinematic|release date|announcement)[^|]*trailer/i.test(t))return 4;if(/gameplay[^|]*trailer/i.test(t))return 3;if(/trailer|teaser|reveal|announce|cinematic|opening|intro|tv spot|world premiere|\u062A\u0631\u064A\u0644\u0631|\u0625\u0639\u0644\u0627\u0646/i.test(t))return 2;return 0}
function hscore(t){return /gameplay|game play|walkthrough|in[- ]?game|footage|combat|full match|\bmatch\b|boss|campaign|mission|multiplayer|co[- ]?op|\bdemo\b|first look|preview|overview|battle|\brace\b|\u0642\u064A\u0645\u0628\u0644\u0627\u064A|\u0623\u0633\u0644\u0648\u0628 \u0627\u0644\u0644\u0639\u0628/i.test(String(t||''))?1:0}
function classify(c,o){
 if(!o||!o.n)return null;var g=ginfo(o);if(!g.sig.length&&!g.nums.length)return null;
 var seen={},ok=[];
 (c||[]).forEach(function(v){if(!v||seen[v.id])return;seen[v.id]=1;var r=rel(v,g,!!v.strict);if(r)ok.push({v:v,named:r.named,p:pscore(v.title),h:hscore(v.title)})});
 var prev=null;ok.forEach(function(x){if(x.p>0){var s=x.p*10-(x.h?1:0);if(!prev||s>prev.s)prev={x:x,s:s}}});
 var pv=prev?prev.x.v:null;
 var hl=ok.filter(function(x){return x.v!==pv&&(x.h||(x.named&&!x.p))}).map(function(x){return x.v}).slice(0,4);
 return(pv||hl.length)?{prev:pv,hl:hl}:null}
var CIN={mem:{},used:{}};
function parseVids(j,strict){var a=[];if(!j||j.status!=='ok'||!Array.isArray(j.videos))return a;j.videos.forEach(function(v){if(v&&typeof v.id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v.id)&&a.length<12)a.push({id:v.id,title:String(v.title||'').slice(0,120),strict:strict})});return a}
function rawFetch(name,year){try{return fetch(SB_URL+'/functions/v1/game-media',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({name:name,year:year||''})}).then(function(r){return r.ok?r.json():null},function(){return null}).catch(function(){return null})}catch(e){return Promise.resolve(null)}}
var GG={};
window.ZCIN_GET=function(o,cb){var k=o.n,e=GG[k];if(e&&Date.now()-e.t<20000){if(e.q)e.q.push(cb);else cb(e.m);return}e=GG[k]={t:Date.now(),q:[cb],m:null};gmGet(o,function(m){var q=e.q;e.q=null;e.m=m;q.forEach(function(f){try{f(m)}catch(x){}})})};
var NEGK='zcin_neg:',NEGT=30*60*1000;
function negGet(k){try{var v=localStorage.getItem(NEGK+k);if(!v)return false;if(Date.now()-(+v)<NEGT)return true;localStorage.removeItem(NEGK+k)}catch(e){}return false}
function negSet(k){try{localStorage.setItem(NEGK+k,String(Date.now()))}catch(e){}}
function build(o){
 if(CIN.mem[o.n])return CIN.mem[o.n];
 var yr=o.yr?String(o.yr):'',nk=o.n+'|'+yr;
 if(negGet(nk))return Promise.resolve(null);
 var cn=cleanName(o.n),same=cn===String(o.n).trim().replace(/\s+/g,' ');
 var p=new Promise(function(res){
  function fin(c){var r=classify(c,o);if(r){var u=[];if(r.prev)u.push(r.prev.id);r.hl.forEach(function(v){u.push(v.id)});CIN.used[o.n]=u;CIN.mem[o.n]=Promise.resolve(r)}else negSet(nk);res(r)}
  if(typeof gmGet!=='function'){res(null);return}
  window.ZCIN_GET(o,function(m){
   var c=(m&&m.videos||[]).map(function(v){return{id:v.id,title:v.title||'',strict:false}}),r=classify(c,o);
   if((r&&r.prev)||same){fin(c);return}
   rawFetch(cn,yr).then(function(j){parseVids(j,false).forEach(function(v){c.push(v)});fin(c)},function(){fin(c)});
  });
 });
 CIN.mem[o.n]=p;p.then(function(r){if(!r&&CIN.mem[o.n]===p)delete CIN.mem[o.n]});
 return p}
window.ZCIN_USED=function(m,o){try{if(o&&CIN.used[o.n])return CIN.used[o.n];var r=classify((m&&m.videos||[]).map(function(v){return{id:v.id,title:v.title||'',strict:false}}),o);if(!r)return[];var u=[];if(r.prev)u.push(r.prev.id);r.hl.forEach(function(v){u.push(v.id)});return u}catch(e){return[]}};
function dedupe(ids){try{var th=D.querySelectorAll('#gmed .gm-it.v img');for(var i=0;i<th.length;i++){var s=th[i].getAttribute('src')||'';if(ids.some(function(id){return s.indexOf('/vi/'+id+'/')>-1}))th[i].parentNode.parentNode&&th[i].parentNode.parentNode.removeChild(th[i].parentNode)}}catch(e){}}
function mount(host){
 host.setAttribute('data-z','1');var n=host.getAttribute('data-n'),o=null;
 try{for(var i=0;i<ITEMS.length;i++)if(ITEMS[i].n===n){o=ITEMS[i];break}}catch(e){}
 if(!o||typeof SB_URL==='undefined'||!SB_URL)return;
 build(o).then(function(pk){
  if(!pk||!host.isConnected||host.getAttribute('data-n')!==n)return;
  var A=AR(),root=el('section','zc');
  root.setAttribute('aria-label','ZE ZERO GAME CINEMA');
  var h=el('div','zc-h'),b=el('span','zc-b');b.textContent='ZE ZERO GAME CINEMA';h.appendChild(b);root.appendChild(h);
  if(pk.prev){var s1=el('div','zc-sec'),t1=el('div','zc-t');t1.textContent=A?'\u0645\u0639\u0627\u064A\u0646\u0629 \u0627\u0644\u0644\u0639\u0628\u0629 \u00B7 Game Preview':'Game Preview';s1.appendChild(t1);s1.appendChild(Prev(host,pk.prev));root.appendChild(s1)}
  if(pk.hl.length){var s2=el('div','zc-sec'),t2=el('div','zc-t');t2.textContent=A?'\u0623\u0628\u0631\u0632 \u0644\u0642\u0637\u0627\u062A \u0627\u0644\u0644\u0639\u0628 \u00B7 Gameplay Highlights':'Gameplay Highlights';s2.appendChild(t2);var g=el('div','zc-grid');pk.hl.forEach(function(v){g.appendChild(Card(v))});s2.appendChild(g);root.appendChild(s2)}
  host.appendChild(root);
  var ids=CIN.used[o.n]||[];dedupe(ids);setTimeout(function(){dedupe(ids)},600);setTimeout(function(){dedupe(ids)},2000);
 });
}
var sched=false;function scan(){sched=false;var l=D.querySelectorAll('.zcin:not([data-z])');for(var i=0;i<l.length;i++){try{mount(l[i])}catch(e){console.error('cinema',e)}}
 Z.players=Z.players.filter(function(p){if(p.root&&p.root.isConnected)return true;try{p.stop();if(p.io)p.io.disconnect()}catch(e){}return false});if(Z.cur&&Z.players.indexOf(Z.cur)<0)Z.cur=null}
function queue(){if(sched)return;sched=true;(window.requestAnimationFrame||setTimeout)(scan)}
new MutationObserver(queue).observe(D.body,{childList:true,subtree:true});
try{var _cd=window.closeDet;if(typeof _cd==='function'){window.closeDet=function(){try{var z=D.querySelector('#dbox .zcin');if(z){destroy();z.innerHTML=''}}catch(e){}return _cd.apply(this,arguments)}}}catch(e){}
window.addEventListener('popstate',function(){setTimeout(function(){Z.players=Z.players.filter(function(p){var ok=p.ifr?p.ifr.isConnected:true;if(!ok){p.ifr=null}return true})},0)});
window.ZCIN_ON=true;queue();
}catch(err){console.error('ZE ZERO cinema init failed',err)}})();
