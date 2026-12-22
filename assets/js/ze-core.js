// عدّل القائمة لإضافة ملفاتك / Edit to add your files
// c القسم, l اللغة (en/ar للألعاب), n الاسم, a الاسم عربي, s الحجم, u الرابط, new جديد
/* site monitor: sends sanitized front-end errors to the report-error function */
var ZM=(function(){
 var FN='report-error',sent=0,seen={},QK='zmq',busy=false;
 var rawFetch=window.fetch?window.fetch.bind(window):null;
 function on(){return typeof SB_URL==='string'&&!!SB_URL&&typeof SB_KEY==='string'}
 function scrub(s){
  return String(s==null?'':s)
   .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g,'[jwt]')
   .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g,'[key]')
   .replace(/Bearer\s+[A-Za-z0-9._~+\/=-]+/gi,'Bearer [x]')
   .replace(/(apikey|api_key|access_token|refresh_token|password|passwd|secret|token)(["']?\s*[:=]\s*["']?)[^&\s"',}]+/gi,'$1$2[x]')
   .replace(/(https?:\/\/[^\s?#"']+)\?[^\s"']*/g,'$1')
 }
 function where(){
  try{
   var a=document.getElementById('adm'),d=document.getElementById('det');
   return (a&&a.classList.contains('on')?'admin-panel':d&&d.classList.contains('on')?'game-page':'home')+' '+location.pathname+(location.hash||'')
  }catch(e){return 'unknown'}
 }
 function queue(p){try{var q=JSON.parse(localStorage.getItem(QK)||'[]');q.push(p);localStorage.setItem(QK,JSON.stringify(q.slice(-20)))}catch(e){}}
 function post(p,cb){
  if(!rawFetch){if(cb)cb(false);return}
  rawFetch(SB_URL+'/functions/v1/'+FN,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(p),keepalive:true})
   .then(function(r){if(cb)cb(r.status<500)},function(){if(cb)cb(false)})
 }
 function flush(){
  try{
   if(!on()||busy)return;
   var q=JSON.parse(localStorage.getItem(QK)||'[]');
   if(!q.length)return;
   busy=true;localStorage.removeItem(QK);
   var i=0;
   (function next(){
    if(i>=q.length){busy=false;return}
    var p=q[i++];
    post(p,function(ok){if(!ok)queue(p);setTimeout(next,400)})
   })()
  }catch(e){busy=false}
 }
 function report(kind,msg,detail,status,wh){
  try{
   if(!on())return;
   msg=scrub(msg).slice(0,300);
   if(msg.length<2)return;
   wh=scrub(wh||where()).slice(0,200);
   var key=kind+'|'+wh+'|'+msg.slice(0,80),now=Date.now();
   if(seen[key]&&now-seen[key]<300000)return;
   seen[key]=now;
   if(sent>=15)return;
   sent++;
   var p={kind:kind,message:msg,detail:scrub(detail||'').slice(0,1500),status:status||0,location:wh,ua:String(navigator.userAgent||'').slice(0,200)};
   post(p,function(ok){if(!ok)queue(p)})
  }catch(e){}
 }
 function http(u,m,r){
  if(r.ok||r.status===429)return;
  var path=u.slice(SB_URL.length).split('?')[0],s=r.status,wr=m!=='GET'&&m!=='HEAD';
  var fn=path.match(/^\/functions\/v1\/([\w-]+)/);
  if(fn){report('edge_function','Edge function '+fn[1]+' returned HTTP '+s,m+' '+path,s,'fn:'+fn[1]);return}
  if(/^\/storage\/v1\/object\//.test(path)){
   if(wr)report('upload','Storage upload failed HTTP '+s,m+' '+path,s,'storage:'+(path.split('/')[4]||''));
   return
  }
  if(/^\/rest\/v1\//.test(path)){
   var tb=path.split('/')[3]||'';
   if(tb==='rpc'){if(s>=500)report('supabase','RPC failed HTTP '+s,m+' '+path,s,'rpc:'+(path.split('/')[4]||''));return}
   if(wr){if(s===401||s===403||s===409)return;report('save','Write to '+tb+' failed HTTP '+s,m+' '+path,s,'rest:'+tb);return}
   if(tb==='items'){if(s===401)return;report('load','Loading items failed HTTP '+s,m+' '+path,s,'rest:items');return}
   if(s>=500)report('supabase','Read from '+tb+' failed HTTP '+s,m+' '+path,s,'rest:'+tb);
   return
  }
  if(s>=500)report('supabase','Supabase returned HTTP '+s,m+' '+path,s,'sb:'+path.split('/').slice(0,4).join('/'))
 }
 function net(u,m,e){
  if(e&&e.name==='AbortError')return;
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
  var path=u.slice(SB_URL.length).split('?')[0],msg=String(e&&e.message||e||'network error');
  var fn=path.match(/^\/functions\/v1\/([\w-]+)/);
  if(fn){report('edge_function','Network error calling edge function '+fn[1]+': '+msg,m+' '+path,0,'fn:'+fn[1]);return}
  if(m!=='GET'&&/^\/rest\//.test(path)){report('save','Network error writing to Supabase: '+msg,m+' '+path,0,'rest:'+(path.split('/')[3]||''));return}
  if(/^\/rest\/v1\/items/.test(path)){report('load','Network error loading items: '+msg,m+' '+path,0,'rest:items');return}
  report('supabase','Network error calling Supabase: '+msg,m+' '+path,0,'sb:'+path.split('/').slice(0,4).join('/'))
 }
 if(rawFetch){
  window.fetch=function(input,init){
   var p=rawFetch(input,init);
   try{
    var u=typeof input==='string'?input:(input&&input.url)||'';
    var m=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();
    if(on()&&u.indexOf(SB_URL)===0&&u.indexOf('/functions/v1/'+FN)<0&&u.indexOf('/functions/v1/game-media')<0){
     p.then(function(r){try{http(u,m,r)}catch(x){}},function(e){try{net(u,m,e)}catch(x){}})
    }
   }catch(x){}
   return p
  }
 }
 window.addEventListener('error',function(e){
  try{
   var t=e.target;
   if(t&&t!==window&&t.tagName){
    if(t.tagName==='IMG'){
     var s=t.currentSrc||t.src||'';
     if(s&&!/^(data|blob):/i.test(s)&&!/^https:\/\/(images\.igdb\.com|i\.ytimg\.com)\//i.test(s))report('image','Image failed to load: '+s,'',0,where())
    }
    return
   }
   var f=String(e.filename||'');
   if(f&&f.indexOf(location.origin)!==0)return;
   var m=String(e.message||'');
   if(!m||/ResizeObserver loop/i.test(m)||m==='Script error.')return;
   report('js_error',m,(e.error&&e.error.stack)||'',0,(f.replace(location.origin,'')||'inline')+':'+e.lineno+':'+e.colno)
  }catch(x){}
 },true);
 window.addEventListener('unhandledrejection',function(e){
  try{
   var r=e.reason;
   if(!r||typeof r!=='object')return;
   var m=String(r.message||'');
   if(!m)return;
   report('promise',m,r.stack||'',0,where())
  }catch(x){}
 });
 window.addEventListener('online',flush);
 setTimeout(flush,6000);
 setTimeout(function(){try{if(typeof LOADING!=='undefined'&&LOADING)report('load','Items still loading after 25 seconds','',0,'home')}catch(e){}},25000);
 return {report:report,flush:flush}
})();
var SRC='';try{SRC=document.documentElement.outerHTML}catch(e){}
var FB_URL='';var PUBLIC=false;
var SB_URL='https://nnzfzmpvmnromnaumujg.supabase.co',SB_KEY='sb_publishable_BaoKQfoBoDPuw-mXZ3E2tQ_OGhiQhNz',DL_URL='https://nnzfzmpvmnromnaumujg.supabase.co/functions/v1/download-counts',imgBlob=null,LOADING=false;
var ITEMS=[
{c:'ps5',l:'en',n:'Sample Game 1',a:'لعبة تجريبية ١',s:'45 GB',u:'#',new:1},
{c:'ps5',l:'ar',n:'Arabic Sample Game',a:'لعبة عربية تجريبية',s:'30 GB',u:'#',new:1},
{c:'ps4',l:'en',n:'Sample Game 2',a:'لعبة تجريبية ٢',s:'22 GB',u:'#'},
{c:'ps3',l:'ar',n:'Arabic Sample PS3',a:'لعبة بلايستيشن ٣',s:'9 GB',u:'#'},
{c:'ps2',l:'ar',n:'Arabic Sample PS2',a:'لعبة بلايستيشن ٢ عربية',s:'4 GB',u:'#'},
{c:'psp',l:'en',n:'Sample PSP Game',a:'لعبة PSP تجريبية',s:'1 GB',u:'#'},
{c:'pc',l:'en',n:'Sample PC Game',a:'لعبة كمبيوتر تجريبية',s:'18 GB',u:'#',new:1},
{c:'x360',l:'en',n:'Sample Xbox 360 Game',a:'لعبة إكس بوكس ٣٦٠',s:'7 GB',u:'#'},
{c:'emu',l:'en',n:'Sample Emulator',a:'محاكي تجريبي',s:'60 MB',u:'#'},
{c:'app',n:'Direct',a:'دايركت',s:'',u:'https://www.rootz.so/d/psGY4',img:'/assets/sample-app.jpg',new:1},
{c:'theme',l:'en',n:'Sample Theme',a:'ثيم تجريبي',s:'8 MB',u:'#'},
{c:'theme',l:'ar',n:'Arabic Sample Theme',a:'ثيم عربي تجريبي',s:'6 MB',u:'#'},
{c:'app',l:'ar',n:'Arabic Sample Program',a:'برنامج عربي تجريبي',s:'80 MB',u:'#'}
];
var COL={ps5:['#1d4ed8','#0b1b4d'],ps4:['#0e7490','#082f3d'],ps3:['#475569','#111827'],ps2:['#4338ca','#14123d'],ps1:['#6b7280','#1f2937'],psp:['#0f766e','#052e2b'],pc:['#b45309','#2d1704'],x360:['#15803d','#052e16'],xbox:['#16a34a','#052e16'],emu:['#a21caf','#2e0a35'],app:['#be123c','#3b0614'],theme:['#c2410c','#3a1306']};
var G=['ps5','ps4','ps3','ps2','ps1','psp','pc','x360'];
var TC={all:'#ef4444',fav:'#ec4899',new:'#22c55e',top:'#fbbf24',recent:'#38bdf8',ps5:'#3b82f6',ps4:'#06b6d4',ps3:'#94a3b8',ps2:'#818cf8',ps1:'#d4d4d8',psp:'#14b8a6',pc:'#f59e0b',x360:'#4ade80',xbox:'#22c55e',emu:'#d946ef',app:'#fb7185',theme:'#fb923c'};
var TABS=[
{id:'all',ar:'كل الألعاب',en:'All games'},{id:'fav',ar:'المفضلة',en:'Favorites'},{id:'new',ar:'جديد',en:'New'},{id:'recent',ar:'شوهدت مؤخراً',en:'Recently viewed'},
{id:'ps5',ar:'PS5',en:'PS5'},{id:'ps4',ar:'PS4',en:'PS4'},{id:'ps3',ar:'PS3',en:'PS3'},{id:'ps2',ar:'PS2',en:'PS2'},{id:'ps1',ar:'PS1',en:'PS1'},{id:'psp',ar:'PSP',en:'PSP'},{id:'pc',ar:'PC',en:'PC'},{id:'xbox',ar:'Xbox',en:'Xbox'},{id:'x360',ar:'Xbox 360',en:'Xbox 360'},
{id:'emu',ar:'محاكيات',en:'Emulators'},{id:'app',ar:'برامج',en:'Programs'},{id:'theme',ar:'ثيمات',en:'Themes'}
];
var BASE_TABS=TABS.slice(0,4),CAT_ROWS=[];
var SRT=[{id:'def',ar:'الأحدث',en:'Latest'},{id:'dl',ar:'الأكثر تحميلاً',en:'Most downloaded'},{id:'likes',ar:'الأكثر إعجاباً',en:'Most liked'},{id:'az',ar:'الاسم: أ إلى ي',en:'Name: A to Z'}];
var SEL=[{id:'all',ar:'كل اللغات',en:'All languages'},{id:'en',ar:'إنجليزي',en:'English'},{id:'ar',ar:'عربي',en:'Arabic'}];
var T={ar:{s:'ابحث عن لعبة...',t:'أحدث الملفات',none:'لا توجد ملفات بعد.',dl:'تحميل',sw:'English',f:'زيرو © 2026',n:'ملف'},en:{s:'Search for a game...',t:'Latest files',none:'No files yet.',dl:'Download',sw:'العربية',f:'Zero © 2026',n:'files'}};
var lang='ar',tab='all',sub='all',q='',favs={},srt='def',RECENT=[],genreFilter='all';
try{lang=localStorage.getItem('zl')||'ar';favs=JSON.parse(localStorage.getItem('zf')||'{}');RECENT=JSON.parse(localStorage.getItem('zrecent')||'[]');if(!Array.isArray(RECENT))RECENT=[]}catch(e){RECENT=[]}
function rememberGame(name){RECENT=[name].concat(RECENT.filter(function(x){return x!==name})).slice(0,30);try{localStorage.setItem('zrecent',JSON.stringify(RECENT))}catch(e){}}
function $(i){return document.getElementById(i)}
/* ===== الثيم + إشعار تلغرام / Theme + Telegram notice ===== */
var th='dark';try{th=localStorage.getItem('zt')||'dark'}catch(e){}
function thUI(){document.documentElement.setAttribute('data-theme',th);$('thm').textContent=th=='dark'?'☀️':'🌙'}
$('thm').onclick=function(){th=th=='dark'?'light':'dark';try{localStorage.setItem('zt',th)}catch(e){}thUI()};
function tgUI(){var a=lang=='ar';$('tgt').textContent=a?'📢 تابع قناتنا على تلغرام لآخر الألعاب والتحديثات':'📢 Join our Telegram channel for the latest games & updates';$('tgb').textContent=a?'انضم':'Join'}
function closeTg(){$('tg').classList.remove('on');try{localStorage.setItem('ztg',Date.now())}catch(e){}}
setTimeout(function(){var t=0;try{t=+localStorage.getItem('ztg')||0}catch(e){}if(Date.now()-t>3*864e5)$('tg').classList.add('on')},3500);
/* ===== شعارات المنصات (مثل الصورة) ===== */
var __pm=0;
var ZE_LOGOS={ps5:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(1.6 1.6) scale(1.2)" fill="#003791" stroke="#003791" stroke-width=".22" stroke-linejoin="round" d="M10.4499 14.56905a1.38287 1.38287 0 001.38287-1.38287v-2.37841a.83315.83315 0 01.83416-.83315h2.68403a.03732.03732 0 00.03631-.03732V9.4612a.03631.03631 0 00-.0363-.0363H12.1172a1.38287 1.38287 0 00-1.38388 1.38286v2.38043a.83416.83416 0 01-.83315.83415H7.25347a.03631.03631 0 00-.03631.03632v.47608a.03631.03631 0 00.03631.03631zm6.04488-3.21156V9.4612a.03631.03631 0 01.0363-.0363h7.30772a.03732.03732 0 01.03732.0363v.47609a.03833.03833 0 01-.03732.03732h-6.20929a.03631.03631 0 00-.0363.03631v1.2356a.3954.3954 0 00.3964.39741h4.62267a1.46457 1.46457 0 010 2.9251h-6.0812a.03631.03631 0 01-.0363-.0363v-.47407a.03631.03631 0 01.0363-.03632h5.53047a.91586.91586 0 10-.00706-1.8307h-4.72656a.83315.83315 0 01-.83315-.83416m-10.84608.28645a.83466.83466 0 000-1.66932H.03654a.03732.03732 0 01-.03632-.03732V9.4612a.03631.03631 0 01.03632-.0363h6.1528a1.38388 1.38388 0 010 2.76673H1.9328a.83315.83315 0 00-.83315.83416v1.51299a.03631.03631 0 01-.03631.0363H.03654a.03631.03631 0 01-.03632-.04034v-1.51298a1.38287 1.38287 0 011.38388-1.37783Z"/></svg>',ps4:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(1.6 1.6) scale(1.2)" fill="#003791" stroke="#003791" stroke-width=".22" stroke-linejoin="round" d="M12.302 13.18v-2.387c0-.486.227-.834.712-.834h2.99c.017 0 .035-.018.035-.036v-.475c0-.004 0-.008-.003-.012h-3.66c-.792.1-1.18.653-1.18 1.357v2.386c0 .482-.233.831-.71.831H7.332c-.018 0-.036.012-.036.036v.475c0 .02.01.035.023.04h3.584c.933-.025 1.393-.62 1.393-1.385zM.024 14.564h1.05a.042.042 0 00.025-.04v-1.52c0-.487.275-.823.676-.823h4.323c.974 0 1.445-.6 1.445-1.384 0-.705-.386-1.257-1.18-1.357H.006c0 .003-.006.005-.006.01v.475c0 .024.013.036.037.036h5.697c.484 0 .712.35.712.833 0 .484-.227.836-.712.836H1.226c-.7 0-1.226.592-1.226 1.373v1.519c0 .02.01.036.028.04zm15.998-.55h5.738c.017 0 .03.012.03.024v.483c0 .024.017.036.035.036h1.035c.018 0 .036-.01.036-.036v-.475c0-.018.02-.036.04-.036h1.028c.024 0 .036-.018.036-.036v-.484c0-.018-.01-.036-.035-.036h-1.03c-.02 0-.037-.017-.037-.035V9.96c0-.283-.104-.463-.28-.523h-.3a1.153 1.153 0 00-.303.132l-6.18 3.815c-.24.15-.323.318-.263.445.048.104.185.182.454.182zm.895-.637l4.79-2.961c.03-.024.09-.018.09.048v2.961c0 .018-.016.036-.034.036h-4.817c-.04 0-.06-.012-.065-.024-.006-.024.005-.042.036-.06z"/></svg>',ps3:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(1.6 1.6) scale(1.2)" fill="#003791" stroke="#003791" stroke-width=".22" stroke-linejoin="round" d="M15.362 9.433h-3.148c-.97 0-1.446.6-1.446 1.38v2.365c0 .483-.228.83-.71.83H7.304a.035.035 0 00-.035.035v.47c0 .02.01.032.03.032h3.11c.97 0 1.45-.597 1.45-1.377v-2.363c0-.484.224-.832.71-.832h2.781c.02 0 .04-.014.04-.033v-.475c0-.02-.02-.035-.04-.035zm-9.266 0H.038c-.022 0-.038.017-.038.035v.477c0 .02.016.036.038.036h5.694c.48 0 .71.347.71.83s-.228.83-.71.83H1.228c-.7 0-1.227.586-1.227 1.365v1.513c0 .02.02.037.04.037h1.03c.02 0 .04-.016.04-.037v-1.513c0-.48.28-.82.68-.82H6.1c.97 0 1.444-.594 1.444-1.374 0-.778-.473-1.38-1.442-1.38zm17.453 2.498a.04.04 0 010-.056c.3-.25.45-.627.45-1.062 0-.778-.474-1.38-1.446-1.38h-6.057c-.02 0-.036.018-.036.038v.475c0 .02.02.04.04.04h5.7c.48 0 .715.35.715.83s-.23.83-.712.83h-5.7c-.02 0-.036.02-.036.04v.48c0 .02.016.033.037.033h5.7c.63.007.71.62.71.93v.06c0 .485-.23.833-.71.833h-5.7c-.02 0-.036.015-.036.034v.477c0 .02.015.037.036.037h6.05c.973 0 1.446-.645 1.446-1.38v-.057c0-.47-.15-.916-.45-1.19z"/></svg>',ps2:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(1.6 1.6) scale(1.2)" fill="#003791" stroke="#003791" stroke-width=".22" stroke-linejoin="round" d="M7.46 13.779v.292h4.142v-3.85h3.796V9.93h-4.115v3.85zm16.248-3.558v1.62h-7.195v2.23H24v-.292h-7.168v-1.646H24V9.929h-7.487v.292zm-16.513 0v1.62H0v2.23h.292v-1.938H7.46V9.929H0v.292Z"/></svg>',psp:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(1.6 1.6) scale(1.2)" fill="#003791" stroke="#003791" stroke-width=".22" stroke-linejoin="round" d="M0 9.93v.296h7.182v1.626H.001v2.217h.295v-1.921h7.182V9.93zm11.29 0v3.844H7.478v.296h4.124v-3.844h3.813V9.93zm5.233 0v.296h7.182v1.626h-7.182v2.217h.296v-1.921H24V9.93z"/></svg>',ps1:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(4 4)" fill="#0070D1" stroke="none" d="M8.984 2.596v17.547l3.915 1.261V6.688c0-.69.304-1.151.794-.991.636.18.76.814.76 1.505v5.875c2.441 1.193 4.362-.002 4.362-3.152 0-3.237-1.126-4.675-4.438-5.827-1.307-.448-3.728-1.186-5.39-1.502zm4.656 16.241l6.296-2.275c.715-.258.826-.625.246-.818-.586-.192-1.637-.139-2.357.123l-4.205 1.5V14.98l.24-.085s1.201-.42 2.913-.615c1.696-.18 3.785.03 5.437.661 1.848.601 2.04 1.472 1.576 2.072-.465.6-1.622 1.036-1.622 1.036l-8.544 3.107V18.86zM1.807 18.6c-1.9-.545-2.214-1.668-1.352-2.32.801-.586 2.16-1.052 2.16-1.052l5.615-2.013v2.313L4.205 17c-.705.271-.825.632-.239.826.586.195 1.637.15 2.343-.12L8.247 17v2.074c-.12.03-.256.044-.39.073-1.939.331-3.996.196-6.038-.479z"/></svg>',xbox:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(4 4)" fill="#107C10" stroke="none" d="M4.102 21.033C6.211 22.881 8.977 24 12 24c3.026 0 5.789-1.119 7.902-2.967 1.877-1.912-4.316-8.709-7.902-11.417-3.582 2.708-9.779 9.505-7.898 11.417zm11.16-14.406c2.5 2.961 7.484 10.313 6.076 12.912C23.002 17.48 24 14.861 24 12.004c0-3.34-1.365-6.362-3.57-8.536 0 0-.027-.022-.082-.042-.063-.022-.152-.045-.281-.045-.592 0-1.985.434-4.805 3.246zM3.654 3.426c-.057.02-.082.041-.086.042C1.365 5.642 0 8.664 0 12.004c0 2.854.998 5.473 2.661 7.533-1.401-2.605 3.579-9.951 6.08-12.91-2.82-2.813-4.216-3.245-4.806-3.245-.131 0-.223.021-.281.046v-.002zM12 3.551S9.055 1.828 6.755 1.746c-.903-.033-1.454.295-1.521.339C7.379.646 9.659 0 11.984 0H12c2.334 0 4.605.646 6.766 2.085-.068-.046-.615-.372-1.52-.339C14.946 1.828 12 3.545 12 3.545v.006z"/></svg>',x360:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#fff" stroke="none"/><path transform="translate(4 4)" fill="#107C10" stroke="none" d="M4.102 21.033C6.211 22.881 8.977 24 12 24c3.026 0 5.789-1.119 7.902-2.967 1.877-1.912-4.316-8.709-7.902-11.417-3.582 2.708-9.779 9.505-7.898 11.417zm11.16-14.406c2.5 2.961 7.484 10.313 6.076 12.912C23.002 17.48 24 14.861 24 12.004c0-3.34-1.365-6.362-3.57-8.536 0 0-.027-.022-.082-.042-.063-.022-.152-.045-.281-.045-.592 0-1.985.434-4.805 3.246zM3.654 3.426c-.057.02-.082.041-.086.042C1.365 5.642 0 8.664 0 12.004c0 2.854.998 5.473 2.661 7.533-1.401-2.605 3.579-9.951 6.08-12.91-2.82-2.813-4.216-3.245-4.806-3.245-.131 0-.223.021-.281.046v-.002zM12 3.551S9.055 1.828 6.755 1.746c-.903-.033-1.454.295-1.521.339C7.379.646 9.659 0 11.984 0H12c2.334 0 4.605.646 6.766 2.085-.068-.046-.615-.372-1.52-.339C14.946 1.828 12 3.545 12 3.545v.006z"/></svg>',pc:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#0078D4" stroke="none"/><g transform="translate(6 6) scale(.8333)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2" /><line x1="8" x2="16" y1="21" y2="21" /><line x1="12" x2="12" y1="17" y2="21" /></g></svg>',emu:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#7C3AED" stroke="none"/><g transform="translate(6 6) scale(.8333)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" x2="10" y1="11" y2="11" /><line x1="8" x2="8" y1="9" y2="13" /><line x1="15" x2="15.01" y1="12" y2="12" /><line x1="18" x2="18.01" y1="10" y2="10" /><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5" /></g></svg>',app:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#E11D48" stroke="none"/><g transform="translate(6 6) scale(.8333)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></g></svg>',theme:'<svg class="pi-f pi-o" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect width="32" height="32" rx="8" fill="#F59E0B" stroke="none"/><g transform="translate(6 6) scale(.8333)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /><circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /><circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /></g></svg>'};ZE_LOGOS.xone=ZE_LOGOS.xbox360=ZE_LOGOS.xboxone=ZE_LOGOS.xseries=ZE_LOGOS.xbox;ZE_LOGOS.windows=ZE_LOGOS.pc;
function brandIcon(id){
 var ZI=ZE_LOGOS[id];if(ZI)return ZI;
 var o='<svg class="pi-f" viewBox="0 0 48 48" aria-hidden="true" focusable="false">',e='</svg>',m;
 if(/^ps[1-5]$/.test(id)||id==='playstation'||id==='ps')
  return o+'<path d="M17 6v33l7 3V12c0-2 1-2 2-1.6 3 .9 4 3.5 4 8.6 0 4-1 6-3 7v5.5c6-1.700 10-6 10-13.500 0-8-3-12-9-14-3-1-8-2-12-3z"/><path d="M26 33.500l10.500-3.800c3-1.100 3.500-2.800 1.400-3.600-2-.8-5.400-.5-8.200.5L26 28.200v-3.600l.8-.3s3.500-1.600 7.800-1.700c4.300-.1 9.500.6 11.200 3.300 1.700 2.700-.2 5.500-5 7.300L26 38.100zM5 36.800c-3.500-1.100-4.100-3.400-1.800-5 2-1.500 5.400-2.600 5.400-2.600l14.200-5v4.100l-10.100 3.600c-2.700 1-3.100 2.300-.9 3.100 1.700.6 4.800.5 7.300-.4l3.700-1.300v3.700l-.6.200c-5.400 1.800-12.100 1.500-17.200-.4z" transform="translate(0 0) scale(.96) translate(1 1)"/>'+e;
 if(id==='xbox'||id==='x360'||id==='xone'||id==='xbox360'||id==='xboxone'||id==='xseries'){m='xm'+(__pm++);
  return o+'<defs><mask id="'+m+'"><rect width="48" height="48" fill="#fff"/><path d="M13 11l22 26M35 11L13 37" stroke="#000" stroke-width="4.200" fill="none" stroke-linecap="round"/><path d="M11 14c8-6 18-6 26 0" stroke="#000" stroke-width="2.400" fill="none" stroke-linecap="round"/></mask></defs><circle cx="24" cy="24" r="21" mask="url(#'+m+')"/>'+e}
 if(id==='android'||id==='apk')
  return o+'<path fill-rule="evenodd" d="M10.500 20a13.500 13.500 0 0 1 27 0zM19 14.500a1.500 1.500 0 1 0 .01 0zM29 14.500a1.500 1.500 0 1 0 .01 0z"/><path d="M10.500 22h27v14a3 3 0 0 1-3 3H13.500a3 3 0 0 1-3-3z"/><rect x="3.500" y="22" width="5" height="13" rx="2.500"/><rect x="39.500" y="22" width="5" height="13" rx="2.500"/><rect x="16" y="35" width="5.500" height="9" rx="2.700"/><rect x="26.500" y="35" width="5.500" height="9" rx="2.700"/><path d="M15 3.500l3 5M33 3.500l-3 5" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" fill="none"/>'+e;
 if(id==='pc'||id==='windows')
  return o+'<path fill-rule="evenodd" d="M6 6h36a2 2 0 0 1 2 2v26a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm1.500 3.500v21h33v-21z"/><path d="M19 36h10l1.500 6h-13z"/><path fill-rule="evenodd" d="M15 15h18c2.500 0 4 2 4.500 5l.7 4c.3 2-1.600 2.500-2.600 1.200L33 23H15l-2.600 2.200c-1 1.300-2.900.8-2.600-1.200l.7-4c.5-3 2-5 4.500-5zM17.500 17.500v1.200h-1.200v1.200h1.200v1.200h1.200v-1.200h1.200v-1.200h-1.200v-1.200z"/>'+e;
 if(id==='switch'||id==='nsw'||id==='ns')
  return o+'<path fill-rule="evenodd" d="M16 4h-3a9 9 0 0 0-9 9v22a9 9 0 0 0 9 9h3zm-3.500 3.500H12.500a5.500 5.500 0 0 0-5 5.500v22a5.500 5.500 0 0 0 5 5.500h.0z" opacity="0"/><path d="M16 4.800H12a8 8 0 0 0-8 8v22.400a8 8 0 0 0 8 8h4v-3.400h-4a4.600 4.600 0 0 1-4.600-4.600V12.800A4.600 4.600 0 0 1 12 8.200h4z"/><circle cx="12" cy="16.500" r="3"/><path fill-rule="evenodd" d="M21 4.800h15a8 8 0 0 1 8 8v22.400a8 8 0 0 1-8 8H21zm14 20.200a3.200 3.200 0 1 0 .01 0z"/>'+e;
 if(id==='psp')
  return o+'<circle cx="24" cy="10" r="6"/><circle cx="38" cy="24" r="6"/><circle cx="24" cy="38" r="6"/><circle cx="10" cy="24" r="6"/><path d="M24 17l7 7-7 7-7-7z"/>'+e;
 if(id==='psvita'||id==='vita'||id==='psv')
  return o+'<path fill-rule="evenodd" d="M12 12h24c7 0 11 4.500 11 12s-4 12-11 12H12C5 36 1 31.500 1 24s4-12 11-12zm0 3.500c-5 0-7.500 3-7.500 8.500s2.500 8.500 7.500 8.500h24c5 0 7.500-3 7.500-8.500S41 15.500 36 15.500z" transform="translate(0 0)"/><rect x="10" y="19.500" width="28" height="9" rx="4.500"/>'+e;
 if(id==='more')
  return o+'<rect x="6" y="6" width="15" height="15" rx="4" fill="none" stroke="currentColor" stroke-width="3.500"/><rect x="27" y="6" width="15" height="15" rx="4" fill="none" stroke="currentColor" stroke-width="3.500"/><rect x="6" y="27" width="15" height="15" rx="4" fill="none" stroke="currentColor" stroke-width="3.500"/><rect x="27" y="27" width="15" height="15" rx="4" fill="none" stroke="currentColor" stroke-width="3.500"/>'+e;
 return '';
}

function platformIcon(id){
 var BI=brandIcon(id);if(BI)return BI;
 var common='viewBox="0 0 48 48" aria-hidden="true" focusable="false"';
 var paths={
  ps5:'<path d="M15 5v37M15 5c10 0 16 5 16 13 0 7-5 11-13 11M15 29l19 8c3 1 4 4 1 5l-4 1M15 29l-8 3c-3 1-3 4 0 5l10 4"/>',
  ps4:'<path d="M16 5c9 0 16 5 16 13 0 7-5 11-13 11M16 5v37M16 29l19 8c3 1 4 4 1 5l-4 1M16 29l-8 3c-3 1-3 4 0 5l10 4"/>',
  ps3:'<path d="M16 5c9 0 16 5 16 13 0 7-5 11-13 11M16 5v37M16 29l19 8c3 1 4 4 1 5l-4 1M16 29l-8 3c-3 1-3 4 0 5l10 4"/>',
  ps2:'<path d="M16 5c9 0 16 5 16 13 0 7-5 11-13 11M16 5v37M16 29l19 8c3 1 4 4 1 5l-4 1M16 29l-8 3c-3 1-3 4 0 5l10 4"/>',
  ps1:'<path d="M16 5c9 0 16 5 16 13 0 7-5 11-13 11M16 5v37M16 29l19 8c3 1 4 4 1 5l-4 1M16 29l-8 3c-3 1-3 4 0 5l10 4"/>',
  xbox:'<path d="M8 10c9-7 23-7 32 0M8 38c9 7 23 7 32 0M10 9c10 7 18 21 19 31M38 9c-10 7-18 21-19 31"/>',
  pc:'<rect x="5" y="7" width="38" height="27" rx="3"/><path d="M24 34v8M15 42h18"/>',
  psp:'<rect x="4" y="11" width="40" height="26" rx="7"/><path d="M12 24h10m-5-5v10M31 21h.1M36 27h.1"/>',
  x360:'<path d="M8 10c9-7 23-7 32 0M8 38c9 7 23 7 32 0M10 9c10 7 18 21 19 31M38 9c-10 7-18 21-19 31"/>',
  emu:'<circle cx="24" cy="24" r="17"/><path d="M12 24h24M24 12v24"/>',
  app:'<rect x="9" y="5" width="30" height="38" rx="4"/><path d="M16 15h16M16 23h16M16 31h11"/>',
  theme:'<path d="M24 4l18 20-18 20L6 24 24 4z"/><circle cx="24" cy="24" r="6"/>'
 };
 if(id==='all')return '<svg '+common+'><path d="M6 14h14l4 4h18v17H6z"/><path d="M6 14V9h14l4 5"/></svg>';
 return '<svg '+common+'>'+ (paths[id]||'<circle cx="24" cy="24" r="16"/>') +'</svg>';
}
function clearRecent(){RECENT=[];try{localStorage.removeItem('zrecent')}catch(e){}render();toast(lang=='ar'?'تم مسح سجل المشاهدة':'Recently visited cleared')}

var HOME_VIEW=true,PG_SIZE=24,PG_N=1,PG_KEY='';
function goPg(n){PG_N=n;render();var m=document.getElementById('main');if(m){var y=m.getBoundingClientRect().top+window.pageYOffset-70;window.scrollTo({top:Math.max(0,y),behavior:'smooth'})}}
function drawPager(total,from,shown,pages){
 var el=$('pager');if(!el)return;
 if(total<=PG_SIZE){el.innerHTML='';el.style.display='none';return}
 el.style.display='';
 var ar=lang=='ar',nf=function(x){return String(x).replace(/\B(?=(\d{3})+(?!\d))/g,',')},c=PG_N,arr=[],seen={};
 [1,2,c-2,c-1,c,c+1,c+2,pages-1,pages].forEach(function(x){if(x>=1&&x<=pages&&!seen[x]){seen[x]=1;arr.push(x)}});
 arr.sort(function(a,b){return a-b});
 var P=ar?'›':'‹',N=ar?'‹':'›',PP=ar?'»':'«',NN=ar?'«':'»';
 function b(label,n,dis,on,aria){return '<button type="button" class="pg-b'+(on?' on':'')+'"'+(dis?' disabled':'')+' aria-label="'+(aria||label)+'"'+(on?' aria-current="page"':'')+(dis?'':' onclick="goPg('+n+')"')+'>'+label+'</button>'}
 var h='<div class="pg-info">'+(ar?'عرض ':'Showing ')+'<b>'+nf(from+1)+'–'+nf(from+shown)+'</b> '+(ar?'من':'of')+' <b>'+nf(total)+'</b> '+(ar?'لعبة':'games')+'</div><div class="pg-row">';
 h+=b(PP,1,c<=1,0,ar?'الأولى':'First')+b(P,c-1,c<=1,0,ar?'السابقة':'Previous');
 var last=0;arr.forEach(function(x){if(last&&x-last>1)h+='<span class="pg-dots">…</span>';h+=b(x,x,0,x===c);last=x});
 h+=b(N,c+1,c>=pages,0,ar?'التالية':'Next')+b(NN,pages,c>=pages,0,ar?'الأخيرة':'Last')+'</div>';
 el.innerHTML=h;
}
function render(){
 var d=document.documentElement;d.lang=lang;d.dir=lang=='ar'?'rtl':'ltr';
 var L=T[lang];
 $('lang').textContent=L.sw;$('q').placeholder=L.s;$('ttl').textContent=L.t;$('fcp').textContent=L.f;footUI();pageUI();thUI();tgUI();accUI();
 $('tabs').innerHTML=TABS.filter(function(x){return ['fav','new','recent','theme'].indexOf(x.id)<0}).map(function(x){return '<button data-id="'+x.id+'" class="tab'+(x.id==tab?' on':'')+'" style="--tc:'+(TC[x.id]||'#a855f7')+'" onclick="setTab(\''+x.id+'\')"><span class="platform-icon">'+(plgTabImg(x.id)||platformIcon(x.id))+'</span><span>'+esc(x[lang])+'</span></button>'}).join('');
 var mn=['mn-home','mn-games','mn-fav','mn-recent','mn-settings'];mn.forEach(function(id){var el=$(id);if(el)el.classList.remove('on')});var activeNav=tab=='fav'?'mn-fav':srt=='dl'?'mn-recent':tab=='all'?'mn-games':'mn-games';if($(activeNav))$(activeNav).classList.add('on');
 $('sel').innerHTML=SEL.map(function(x){return '<option value="'+x.id+'"'+(x.id==sub?' selected':'')+'>'+x[lang]+'</option>'}).join('');
 var gf=$('genreFilter');if(gf){var gs=['all','أكشن','مغامرات','رعب','رياضة','سباق','قتال','عالم مفتوح','RPG','ألغاز','محاكاة','Action','Adventure','Horror','Sports','Racing','Fighting','Open World','Puzzle','Simulation'];gf.innerHTML=gs.map(function(x){return '<option value="'+esc(x)+'"'+(x==genreFilter?' selected':'')+'>'+(x=='all'?(lang=='ar'?'كل الأنواع':'All genres'):x)+'</option>'}).join('')} 
 $('srt').innerHTML=SRT.map(function(x){return '<option value="'+x.id+'"'+(x.id==srt?' selected':'')+'>'+x[lang]+'</option>'}).join('');
 var out=ITEMS.filter(function(i){
  if(i.archived)return false;
  if(tab=='all'&&i.c=='theme')return false;
  if(genreFilter!='all'&&(i.genres||[]).indexOf(genreFilter)<0)return false;
  if(tab=='fav'&&!favs[i.n])return false;
  if(tab=='new'&&!i.new)return false;
  if(tab=='recent'&&RECENT.indexOf(i.n)<0)return false;
  if(tab!='all'&&tab!='fav'&&tab!='new'&&tab!='recent'&&i.c!=tab)return false;
  if(sub!='all'&&i.l&&i.l!=sub)return false;
  var cat=TABS.filter(function(x){return x.id==i.c})[0]||CAT_ROWS.filter(function(x){return x.slug==i.c})[0];
  var searchable=[i.n,i.a,i.d,i.cn,i.yr,i.gv,i.rg,i.fm,i.s,cat?cat.ar:'',cat?cat.en:''].join(' ').toLowerCase();
  return !q||searchable.indexOf(q)>-1;
 });
 var by=srt;if(by=='dl')out.sort(function(x,y){return (counts[ckey(y.n)]||0)-(counts[ckey(x.n)]||0)});else if(by=='likes')out.sort(function(x,y){var a=STATS[x.n]||{l:0},b=STATS[y.n]||{l:0};return (b.l||0)-(a.l||0)});else if(by=='az')out.sort(function(x,y){return String(lang=='ar'?x.a:x.n).localeCompare(String(lang=='ar'?y.a:y.n),lang=='ar'?'ar':'en')});
 $('cnt').textContent=out.length+' '+L.n;subUI();
 function gameCard(i){
  var c=COL[i.c]||['#17314b','#0b1728'],cat=TABS.filter(function(x){return x.id==i.c})[0]||CAT_ROWS.filter(function(x){return x.slug==i.c})[0]||{ar:i.c,en:i.c},t=cat[lang]||cat.ar||cat.en,k=ITEMS.indexOf(i);
  return zeCard(i,k,t);
 }

 var homeMode=HOME_VIEW&&tab=='all'&&!q&&genreFilter=='all'&&sub=='all'&&srt=='def'&&!curPg();
 var hs=$('homeSections'),mainHome=$('main');
 var zb0=$('zeBanner');if(zb0&&!homeMode)zb0.hidden=true;
 if(hs){
  if(homeMode){
   hs.hidden=false;if(mainHome)mainHome.style.display='none';
   /* games of disabled categories stay out of every home section (incl. the Arabic / most-downloaded rollups) */
   var homePool=ITEMS.filter(function(i){return i&&!i.archived&&i.c!=='theme'&&zeCatOn(i.c)});
   function homeSection(title,items,target,label,extraClass){
    var clean=[],seen={};
    (items||[]).forEach(function(i){if(i&&!seen[i.n]&&clean.length<12){seen[i.n]=1;clean.push(i)}});
    if(!clean.length)return '';
    var action=target?'<button type="button" onclick="'+target+'">'+(label|| (lang=='ar'?'المزيد':'More'))+' ←</button>':'';
    var cards=clean.map(function(i){
     var card=gameCard(i),coverAt=card.indexOf('>',card.indexOf('<div class="cover'));
     var marks='';
     if(i.new)marks+='<span class="ze-home-tag ze-home-new">'+(lang=='ar'?'جديد':'NEW')+'</span>';
     if(coverAt>0&&marks)card=card.slice(0,coverAt+1)+'<div class="ze-home-cover-meta">'+marks+'</div>'+card.slice(coverAt+1);
     return card;
    }).join('');
    return '<section class="home-section '+(extraClass||'')+'"><div class="home-section-head"><h3>'+title+'</h3>'+action+'</div><div class="grid">'+cards+'</div></section>';
   }
   var byDownloads=homePool.slice().sort(function(a,b){return (counts[ckey(b.n)]||0)-(counts[ckey(a.n)]||0)});
   var html='';
   var chipsHtml=zeChipsHtml();
   if(chipsHtml)html+='<section class="home-section ze-platforms"><div class="ze-chips">'+chipsHtml+'</div></section>';
   html+=homeSection(lang=='ar'?'🔥 الأكثر تحميلاً':'🔥 Most downloaded',byDownloads,"homeBrowse('dl')",null,'home-most-viewed');
   var arabicGames=homePool.filter(function(i){return i.l==='ar'});
   ['ps5','ps4','ps3'].forEach(function(id){
    if(!zeCatOn(id))return;
    var cat=TABS.filter(function(x){return x.id===id})[0]||CAT_ROWS.filter(function(x){return x.slug===id})[0];
    var catName=cat?(cat[lang]||cat.ar||cat.en):id.toUpperCase();
    var games=homePool.filter(function(i){return i.c===id});
    var arGames=games.filter(function(i){return i.l==='ar'});
    html+=homeSection(esc(catName)+'<span class="ze-tag ze-tag-new">'+(lang=='ar'?'جديدة':'New')+'</span>',games,"setTab('"+id+"')");
    html+=homeSection(esc(catName)+'<span class="ze-tag ze-tag-ar">'+(lang=='ar'?'عربي':'Arabic')+'</span>',arGames,"homeBrowse('def','ar')");
   });
   var ps2Arabic=zeCatOn('ps2')?homePool.filter(function(i){return i.c==='ps2'&&i.l==='ar'}):[];
   html+=homeSection('PS2<span class="ze-tag ze-tag-ar">'+(lang=='ar'?'عربي':'Arabic')+'</span>',ps2Arabic,"setTab('ps2')");
   html+=homeSection(lang=='ar'?'الألعاب المعربة جديدة':'New Arabic games',arabicGames.slice().sort(function(a,b){return ITEMS.indexOf(b)-ITEMS.indexOf(a)}),"homeBrowse('def','ar')");
   html+=homeSection(lang=='ar'?'الألعاب المعربة الأكثر تحميلاً':'Popular Arabic games',arabicGames.slice().sort(function(a,b){return (counts[ckey(b.n)]||0)-(counts[ckey(a.n)]||0)}),"homeBrowse('dl','ar')");

   ['psp','pc','xbox','x360','emu','app','theme'].forEach(function(id){
    var cat=TABS.filter(function(x){return x.id===id})[0]||CAT_ROWS.filter(function(x){return x.slug===id})[0];
    var games=zeCatOn(id)?homePool.filter(function(i){return i.c===id}):[];
    if(games.length)html+=homeSection(cat?(cat[lang]||cat.ar||cat.en):id.toUpperCase(),games,"setTab('"+id+"')");
   });
   html=html||(LOADING?'<div class="home-loading" aria-busy="true"></div>':'<div class="home-empty">'+(lang=='ar'?'لا توجد ألعاب لعرضها حالياً.':'No games to show yet.')+'</div>');
   /* Skip the heavy DOM rebuild when nothing visible changed (periodic category/theme refreshes, tab re-focus);
      it reset every carousel and re-created all cover images while the visitor was scrolling. */
   if(hs._zeH===html&&hs.children.length){
    /* identical content: keep the existing DOM, carousels and banner as they are */
   }else if(hs._zeH&&hs.children.length&&Date.now()-(hs._zeT||0)<250){
    /* a burst of data-load renders: rebuild once, shortly after the last one */
    if(!hs._zeQ)hs._zeQ=setTimeout(function(){hs._zeQ=0;try{render()}catch(e){console.error(e)}},260);
   }else{
    clearTimeout(hs._zeQ);hs._zeQ=0;hs.innerHTML=html;hs._zeH=html;hs._zeT=Date.now();
    try{zeCarousels(hs)}catch(e){console.error('ZE carousel',e)}
    try{zeBannerDraw(homePool,byDownloads)}catch(e){console.error('ZE banner',e)}
   }
  }else{
   hs.hidden=true;hs.innerHTML='';hs._zeH='';clearTimeout(hs._zeQ);hs._zeQ=0;if(mainHome)mainHome.style.display=curPg()?'none':'';
  }
 }
 window.homeBrowse=function(sort,language){HOME_VIEW=false;tab='all';srt=sort||'def';sub=language||'all';render();if(mainHome)mainHome.scrollIntoView({behavior:'smooth',block:'start'})};

 var fkey=[tab,q,sub,genreFilter,srt].join('|');if(fkey!==PG_KEY){PG_KEY=fkey;PG_N=1}
 var pages=Math.max(1,Math.ceil(out.length/PG_SIZE));if(PG_N>pages)PG_N=pages;if(PG_N<1)PG_N=1;
 var from=(PG_N-1)*PG_SIZE,slice=out.slice(from,from+PG_SIZE);
 $('grid').innerHTML=slice.length?slice.map(gameCard).join(''):'<div class="empty">'+(LOADING?'…':L.none)+'</div>';
 drawPager(out.length,from,slice.length,pages);
 var rs=document.getElementById('recentlyVisited');if(rs)rs.remove();
 if(homeMode){var seen=RECENT.map(function(n){return ITEMS.filter(function(i){return i.n===n&&!i.archived&&i.c!=='theme'})[0]}).filter(Boolean).slice(0,8);if(seen.length){var box=document.createElement('section');box.id='recentlyVisited';box.className='recently-visited';box.innerHTML='<div class="home-section-head"><h3>◷ '+(lang=='ar'?'شوهدت مؤخراً':'Recently Visited')+'</h3><button type="button" onclick="clearRecent()">'+(lang=='ar'?'مسح الكل':'Clear')+'</button></div><div class="grid">'+seen.map(gameCard).join('')+'</div>';var pgr=$('pager');pgr.parentNode.insertBefore(box,pgr.nextSibling)}}
}
function zeBannerDraw(pool,byDl){
 var el=$('zeBanner');if(!el)return;
 var L=lang=='ar',seen={},list=[];
 function add(i){if(i&&i.img&&!seen[i.n]&&list.length<6){seen[i.n]=1;list.push(i)}}
 pool.filter(function(i){return i.featured}).forEach(add);
 byDl.slice(0,8).forEach(add);
 pool.slice(0,6).forEach(add);
 var sig=(L?'a':'e')+'|'+list.map(function(i){return i.n}).join('|');
 el.hidden=false;
 if(el.dataset.sig===sig&&el.firstChild)return;
 el.dataset.sig=sig;
 if(window.__zbT){clearInterval(window.__zbT);window.__zbT=0}
 var slides='<div class="zb-slide zb-art" style="--zb-bg:url(\'/assets/hero-art.webp\')"><div class="zb-txt"><span class="zb-kick">ZE ZERO</span><h2>'+(L?'جميع أقسام الألعاب':'All game categories')+'</h2><p>'+(L?'اختر منصتك المفضلة':'Pick your favourite platform')+'</p><button type="button" class="zb-cta" onclick="var t=document.querySelector(\'.ze-platforms\');if(t)t.scrollIntoView({behavior:\'smooth\'})">'+(L?'تصفح الأقسام':'Browse')+' <b>↓</b></button></div></div>';
 list.forEach(function(i){
  var k=ITEMS.indexOf(i);if(k<0)return;
  var cat=TABS.filter(function(x){return x.id==i.c})[0]||CAT_ROWS.filter(function(x){return x.slug==i.c})[0]||{ar:i.c,en:i.c},ct=cat[lang]||cat.ar||cat.en||'';
  slides+='<div class="zb-slide zb-game" data-k="'+k+'" style="--zb-bg:url(\''+esc(zeThumbOf(i.img)||i.img)+'\')"><img class="zb-cover" loading="lazy" alt="" src="'+esc(zeThumbOf(i.img)||i.img)+'"'+(zeThumbOf(i.img)?' data-zt="'+esc(i.img)+'" onerror="zeThumbFail(this)"':'')+'><div class="zb-txt"><span class="zb-kick">'+esc(ct)+(i.yr?' • '+esc(i.yr):'')+'</span><h2 dir="auto">'+esc(L?(i.a||i.n):i.n)+'</h2>'+(i.s?'<p dir="ltr">'+esc(i.s)+'</p>':'')+'<a class="zb-cta" href="'+gpUrl(k)+'" onclick="return gpGo('+k+')">'+(L?'تفاصيل وتحميل':'Details & download')+' <b>←</b></a></div></div>'});
 el.innerHTML='<div class="zb-track" tabindex="0">'+slides+'</div><button type="button" class="zb-arr zb-prev" aria-label="prev">›</button><button type="button" class="zb-arr zb-next" aria-label="next">‹</button><div class="zb-dots"></div>';
 /* upgrade to wide IGDB screenshots when the game has them (existing game-media cache/function) */
 [].forEach.call(el.querySelectorAll('.zb-game'),function(sl){var o=ITEMS[+sl.dataset.k];if(!o||typeof gmGet!=='function')return;
  gmGet(o,function(m){var id=m&&m.shots&&m.shots[0];if(!id)return;var u=gmImg(id,'t_1080p'),im=new Image();im.referrerPolicy='no-referrer';im.onload=function(){sl.style.setProperty('--zb-bg',"url('"+u+"')");sl.classList.add('zb-wide')};im.src=u})});
 var tr=el.querySelector('.zb-track'),n=tr.children.length,dots=el.querySelector('.zb-dots'),cur=0,hold=false;
 dots.innerHTML=new Array(n+1).join('<i></i>');
 function sgn(){return getComputedStyle(tr).direction=='rtl'?-1:1}
 function go(i){i=(i+n)%n;tr.scrollTo({left:sgn()*i*tr.clientWidth,behavior:'smooth'})}
 function mark(){cur=Math.round(Math.abs(tr.scrollLeft)/Math.max(1,tr.clientWidth));[].forEach.call(dots.children,function(d,x){d.className=x===cur?'on':''})}
 tr.addEventListener('scroll',function(){window.requestAnimationFrame(mark)},{passive:true});
 el.querySelector('.zb-prev').onclick=function(){go(cur-1)};el.querySelector('.zb-next').onclick=function(){go(cur+1)};
 [].forEach.call(dots.children,function(d,x){d.onclick=function(){go(x)}});
 ['mouseenter','touchstart','focusin'].forEach(function(ev){el.addEventListener(ev,function(){hold=true},{passive:true})});
 ['mouseleave','touchend','focusout'].forEach(function(ev){el.addEventListener(ev,function(){hold=false},{passive:true})});
 mark();
 window.__zbT=setInterval(function(){if(hold||el.hidden||document.hidden)return;go(cur+1)},5500);
}
/* Image resilience (front-end only): retry a failed image a couple of times, then show the existing fallback. Never edits the stored image URL. */
var ZE_IMG_RETRIES=2;
/* Small WebP card thumbnails (assets/thumbs, listed in data/public.json). The original cover stays the fallback and is what
   the game page, banner and "suggested" box keep using. */
var ZT={},ZT_KEY='ze_thumbs_v1';
try{var _zt=JSON.parse(localStorage.getItem(ZT_KEY)||'null');if(Array.isArray(_zt))_zt.forEach(function(k){if(/^[A-Za-z0-9_-]+$/.test(k))ZT[k]=1})}catch(e){}
function zeThumbSet(list){var n={};list.forEach(function(k){if(typeof k==='string'&&/^[A-Za-z0-9_-]+$/.test(k))n[k]=1});ZT=n;try{localStorage.setItem(ZT_KEY,JSON.stringify(Object.keys(n)))}catch(e){}}
function zeThumbOf(url){var m=/\/storage\/v1\/object\/public\/covers\/([A-Za-z0-9_-]+)\.(?:jpe?g|png|webp)(?:[?#].*)?$/i.exec(url||'');return m&&ZT[m[1]]===1?'/assets/thumbs/'+m[1]+'.webp':''}
function zeThumbFail(im){var o=im.dataset.zt;if(o){delete im.dataset.zt;im.dataset.zo=o;im.src=o;return}zeImgFail(im)}
function zeImgFail(im){
 if(!im||im.dataset.zdone)return;
 var n=+im.dataset.zr||0,orig=im.dataset.zo||im.getAttribute('src')||'';
 if(!orig||/^data:/i.test(orig)){zeImgGiveUp(im);return}
 if(!im.dataset.zo)im.dataset.zo=orig;
 if(n>=ZE_IMG_RETRIES){zeImgGiveUp(im);return}
 zeImgShowFb(im);
 im.dataset.zr=n+1;
 setTimeout(function(){
  if(!im.isConnected||im.dataset.zdone)return;
  im.hidden=false;
  im.src=orig+(orig.indexOf('?')>-1?'&':'?')+'zr='+(n+1);
 },900*(n+1)+Math.floor(Math.random()*300));
}
function zeImgShowFb(im){
 im.hidden=true;var p=im.parentNode;
 if(p&&im.classList.contains('cover-art')){p.classList.add('cover-failed');var fb=p.querySelector('.cover-fallback');if(fb)fb.style.display='flex'}
}
function zeImgGiveUp(im){im.dataset.zdone='1';im.dataset.zfail='1';zeImgShowFb(im)}
function zeImgOk(im){
 if(!im)return;if(im.dataset)delete im.dataset.zfail;
 var p=im.parentNode;if(p&&p.classList){p.classList.remove('cover-failed');var fb=p.querySelector('.cover-fallback');if(fb&&im.dataset&&im.dataset.zr)fb.style.display=''}
}
/* other site images (platform logos, banner covers, game page images): same bounded retry */
document.addEventListener('error',function(e){var t=e.target;if(t&&t.tagName==='IMG'&&!t.hasAttribute('onerror')&&(t.classList.contains('plg')||t.classList.contains('zb-cover')||t.classList.contains('gp-img')))zeImgFail(t)},true);
/* when the connection comes back, give images that gave up one more chance */
window.addEventListener('online',function(){[].forEach.call(document.querySelectorAll('img[data-zfail]'),function(im){delete im.dataset.zdone;delete im.dataset.zfail;im.dataset.zr='0';im.hidden=false;zeImgFail(im);})});
function zeCarousels(root){
 root.querySelectorAll('.home-section:not(.ze-platforms)').forEach(function(sec){
  var g=sec.querySelector('.grid');if(!g||g.dataset.zc)return;g.dataset.zc=1;
  var wrap=document.createElement('div');wrap.className='ze-car';g.parentNode.insertBefore(wrap,g);wrap.appendChild(g);
  var dots=document.createElement('div');dots.className='ze-dots';
  var prev=document.createElement('button'),next=document.createElement('button');
  prev.type=next.type='button';prev.className='ze-car-btn ze-prev';next.className='ze-car-btn ze-next';
  prev.setAttribute('aria-label','prev');next.setAttribute('aria-label','next');prev.textContent='›';next.textContent='‹';
  wrap.appendChild(prev);wrap.appendChild(next);wrap.parentNode.insertBefore(dots,wrap.nextSibling);
  function pages(){return Math.max(1,Math.ceil((g.scrollWidth-4)/Math.max(1,g.clientWidth)))}
  function pos(){return Math.abs(g.scrollLeft)}
  function max(){return g.scrollWidth-g.clientWidth}
  function draw(){var n=Math.min(pages(),8),cur=max()>0?Math.round(pos()/max()*(n-1)):0,h='';
   if(n<2){dots.innerHTML='';prev.hidden=next.hidden=true;return}
   for(var k=0;k<n;k++)h+='<i'+(k===cur?' class="on"':'')+'></i>';dots.innerHTML=h;prev.hidden=next.hidden=false;
   next.disabled=pos()>=max()-2;prev.disabled=pos()<=2}
  function by(dir){var d=Math.max(160,g.clientWidth*.85);g.scrollBy({left:(document.dir=='rtl'||getComputedStyle(g).direction=='rtl'?-1:1)*dir*d,behavior:'smooth'})}
  prev.onclick=function(){by(-1)};next.onclick=function(){by(1)};
  g.addEventListener('scroll',function(){window.requestAnimationFrame(draw)},{passive:true});
  setTimeout(draw,60);setTimeout(draw,600);
 });
}
function setTab(t){HOME_VIEW=false;tab=t;render()}
function fav(n){n=decodeURIComponent(n);if(favs[n])delete favs[n];else favs[n]=1;try{localStorage.setItem('zf',JSON.stringify(favs))}catch(e){}render()}
$('sel').onchange=function(){sub=this.value;render()};
$('srt').onchange=function(){srt=this.value;render()};
$('genreFilter').onchange=function(){genreFilter=this.value;render()};
$('lang').onclick=function(){lang=lang=='ar'?'en':'ar';try{localStorage.setItem('zl',lang)}catch(e){}render()};
$('q').oninput=function(){gpLeave();HOME_VIEW=false;q=this.value.toLowerCase();render()};
function hideSplash(){var s=$('splash');if(s){s.classList.add('out');setTimeout(function(){s.remove()},600)}}
$('splash').onclick=hideSplash;setTimeout(hideSplash,1200);
/* ===== لوحة الإدارة / Admin ===== */
var ORIG=JSON.stringify(ITEMS),editing=-1,img='',taps=0,tp=0,tt=0,ADMIN_PASS='';
try{var sv=JSON.parse(localStorage.getItem('zi')||'null');if(sv&&sv.length&&!PUBLIC&&!SB_URL)ITEMS=sv}catch(e){}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
/* ===== الصلاحيات: admin / moderator (مرتبطة بـ Supabase: is_admin() و is_staff()) ===== */
var ROLE='',NOPERM='ليست لديك صلاحية لهذا الإجراء';
function legacyFlag(){try{return localStorage.getItem('za')=='1'}catch(e){return false}}
function isAdmin(){if(PUBLIC)return false;if(SB_URL)return !!sess()&&ROLE==='admin';return legacyFlag()}
function isStaff(){if(PUBLIC)return false;if(SB_URL)return !!sess()&&(ROLE==='admin'||ROLE==='moderator');return legacyFlag()}
function isAdm(){return isStaff()}
function rpcNoArgs(fn,tok){return fetch(SB_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:sbH(tok),body:'{}'}).then(function(r){if(!r.ok)throw r.status;return r.json()})}
function roleFromTable(tok){return fetch(SB_URL+'/rest/v1/admins?select=role&limit=1',{headers:sbH(tok)}).then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(rows){var v=String(rows&&rows[0]&&rows[0].role||'').toLowerCase();return v==='admin'?'admin':(v==='moderator'||v==='mod'||v==='staff')?'moderator':''})}
/* يجلب الدور من الخادم؛ أي فشل = بدون صلاحيات (fail-closed) */
function loadRole(){
 if(!SB_URL||!sess()){ROLE='';return Promise.resolve('')}
 return sbTok().then(function(tok){
  return rpcNoArgs('is_admin',tok).then(function(a){if(a===true)return 'admin';return rpcNoArgs('is_staff',tok).then(function(t){return t===true?'moderator':''})})
   .catch(function(){return roleFromTable(tok)})
 }).catch(function(){return ''}).then(function(r){ROLE=r;return r});
}
/* فحص صلاحية من الخادم قبل كل عملية حساسة: level = 'admin' | 'staff' */
function guard(level){
 return loadRole().then(function(r){
  var ok=level==='admin'?r==='admin':(r==='admin'||r==='moderator');
  if(!ok){applyAdm();toast(NOPERM);return Promise.reject('perm')}
  return r;
 });
}
function applyAdm(){var b=document.body;b.classList.toggle('adm',isAdm());b.classList.toggle('r-admin',isAdm()&&isAdmin());b.classList.toggle('r-mod',isAdm()&&!isAdmin());var rl=$('admRole');if(rl)rl.textContent=isAdmin()?'أدمن':isStaff()?'مشرف':''}
function toast(m){var t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(tt);tt=setTimeout(function(){t.style.display='none'},2400)}
function openAdm(){if(PUBLIC)return;var a=isAdm();$('adm').classList.add('on');$('lg').style.display=a?'none':'flex';$('lem').style.display=SB_URL?'':'none';$('mig').style.display=SB_URL?'':'none';$('ad').style.display=a?'flex':'none';applyAdm();if(a){drawList();if(isAdmin()){drawCategoryList();$('ffb').value=FB_URL;loadSubs();loadReqs()}loadCategories()}}
function closeAdm(){$('adm').classList.remove('on')}
function login(){if(SB_URL)return sbLogin();if(!PUBLIC&&ADMIN_PASS&&$('pw').value===ADMIN_PASS){try{localStorage.setItem('za','1')}catch(e){}$('pw').value='';applyAdm();openAdm()}else toast('كلمة السر غلط')}
function logoutAdm(){setSess(null);ROLE='';try{localStorage.removeItem('za')}catch(e){}applyAdm();closeAdm()}
function arm(b,fn){if(b.dataset.a){fn();return}b.dataset.a=1;var t=b.textContent;b.textContent='تأكيد؟';setTimeout(function(){delete b.dataset.a;b.textContent=t},2500)}
function persist(){try{localStorage.setItem('zi',JSON.stringify(ITEMS))}catch(e){toast('المساحة ممتلئة، استخدم صور أصغر')}render();drawList()}
function resetForm(){gfVReset();editing=-1;img='';imgBlob=null;upCoverSet('');['fnE','fnA','fs','fu','fdp','fi','fup','ftr','fad','frv','fpw','fd','fcn','fyr','fad2','fsv','flc','fnt','fgv','frg','ffm','frq'].forEach(function(k){$(k).value=''});$('fnw').checked=false;$('ffeat').checked=false;$('fgenres').value='';$('fmode').value='';$('fnetwork').value='';$('fl').value='';setLinks([]);$('fsave').textContent='إضافة'}
function saveItem(){if(!isStaff())return toast(NOPERM);var n=$('fnE').value.trim(),a=$('fnA').value.trim(),u=$('fu').value.trim();
 if(!n&&!a)return toast('اكتب الاسم');
 var lks=getLinks();if(lks===null)return toast('كل رابط لازم يبدأ بـ https://');
 if([u,$('fdp').value,$('fup').value,$('ftr').value,$('fad').value,$('fad2').value,$('fsv').value,$('flc').value,$('frv').value].some(function(v){v=v.trim();return v&&!/^https?:\/\//i.test(v)}))return toast('الرابط لازم يبدأ بـ https://');
 var o={c:$('fc').value,n:n||a,a:a||n,s:$('fs').value.trim(),u:u||'#'},old=editing>-1?ITEMS[editing]:null;if(old&&old.archived)o.archived=true;if(old)['versions','sections'].forEach(function(f){if(old[f])o[f]=old[f]});o.slug=gpSlugFor(o,editing,old);var pls=plgGet();if(pls&&pls.length)o.plats=pls;else if(!pls&&old&&old.plats)o.plats=old.plats;
 if($('fl').value)o.l=$('fl').value;if(lks.length)o.links=lks;var gs=$('fgenres').value.split(/[،,]/).map(function(x){return x.trim()}).filter(Boolean);if(gs.length)o.genres=gs;if($('fmode').value)o.mode=$('fmode').value;if($('fnetwork').value)o.network=$('fnetwork').value;if($('ffeat').checked)o.featured=true;[['dp','fdp'],['up','fup'],['tr','ftr'],['ad','fad'],['ad2','fad2'],['sv','fsv'],['lc','flc'],['rv','frv'],['nt','fnt'],['rg','frg'],['fm','ffm'],['rq','frq']].forEach(function(p){var v=$(p[1]).value.trim();if(v)o[p[0]]=v});if($('fpw').value.trim())o.pw=$('fpw').value.trim();if($('fd').value.trim())o.d=$('fd').value.trim();if($('fcn').value.trim())o.cn=$('fcn').value.trim();if($('fyr').value.trim())o.yr=$('fyr').value.trim();if($('fgv').value.trim())o.gv=$('fgv').value.trim();if($('fnw').checked)o.new=1;
 var ve=veGet();if(ve===null)return;if(ve.versions.length)o.versions=ve.versions;else delete o.versions;if(ve.sections.length)o.sections=ve.sections;else delete o.sections;if(JSON.stringify(o).indexOf(':"@"')>-1)return toast('الروابط المحمية لم تُحمّل، أعد فتح التعديل');
 if(old){o.img_original=old.img_original||old.img||'';o.img_ar=old.img_ar||'';o.img_bi=old.img_bi||'';o.img_variant=old.img_variant||''}
 if(GFV.arabicBlob&&GFV.bilingualBlob&&GFV.originalBlob){o.img_variant=GFV.choice;o.img_original=o.img_original||GFV.originalUrl||''}
 if(img)o.img=img;else if(old&&old.img)o.img=old.img;
 if(SB_URL)return sbSave(o,editing>-1?ITEMS[editing]._id:0);if(editing>-1)ITEMS[editing]=o;else ITEMS.unshift(o);
 resetForm();persist();toast('تم الحفظ ✅')}
function editItem(k){if(!isStaff())return toast(NOPERM);var o=ITEMS[k];gfVReset();editing=k;img='';imgBlob=null;upCoverSet(o.img||'');gfPrevSync();plgSet(o.plats);$('fnE').value=o.n||'';$('fnA').value=o.a||'';$('fc').value=o.c;$('fl').value=o.l||'';$('fgenres').value=(o.genres||[]).join('، ');$('fmode').value=o.mode||'';$('fnetwork').value=o.network||'';$('ffeat').checked=!!o.featured;$('fs').value=o.s||'';$('fu').value=o.u=='#'?'':o.u;$('fup').value=o.up||'';$('ftr').value=o.tr||'';$('fad').value=o.ad||'';$('frv').value=o.rv||'';$('fad2').value=o.ad2||'';$('fsv').value=o.sv||'';$('flc').value=o.lc||'';$('fnt').value=o.nt||'';$('fpw').value=o.pw||'';$('fd').value=o.d||'';$('fcn').value=o.cn||'';$('fyr').value=o.yr||'';$('fgv').value=o.gv||'';$('frg').value=o.rg||'';$('ffm').value=o.fm||'';$('frq').value=o.rq||'';$('fdp').value=o.dp||'';setLinks(o.links);$('fnw').checked=!!o.new;$('fsave').textContent='حفظ التعديل';$('adm').scrollTo(0,0)}
function delItem(k){if(!isAdmin())return toast(NOPERM);archiveItem(k)}
function archiveItem(k){if(!isAdmin())return toast(NOPERM);var o=Object.assign({},ITEMS[k]);o.archived=!o.archived;if(SB_URL)return guard('admin').then(function(){return sbSave(o,o._id)}).catch(function(){});ITEMS[k]=o;if(editing==k)resetForm();persist();toast(o.archived?'تمت أرشفة اللعبة ويمكن استرجاعها':'تم استرجاع اللعبة')}

function resetAll(){if(!isAdmin())return toast(NOPERM);if(SB_URL)return toast('غير متاح مع قاعدة البيانات');ITEMS=JSON.parse(ORIG);try{localStorage.removeItem('zi')}catch(e){}resetForm();render();drawList();toast('رجعت الملفات الأصلية')}
function drawList(){drawAdminStats();var term=$('adminQ')?$('adminQ').value.trim().toLowerCase():'';$('lst').innerHTML=ITEMS.map(function(o,k){return {o:o,k:k}}).filter(function(x){return !term||[x.o.n,x.o.a,x.o.c,(x.o.genres||[]).join(' ')].join(' ').toLowerCase().indexOf(term)>-1}).map(function(x){var o=x.o,k=x.k,t=TABS.filter(function(x){return x.id==o.c})[0]||{ar:o.c};return '<div class="li"><span>'+esc(o.a||o.n)+' · '+esc(t.ar)+(o.archived?' · (مؤرشفة)':'')+'</span><button class="btn g" onclick="editItem('+k+')">تعديل</button><button class="btn g" title="فحص روابط هذه اللعبة" onclick="lcOne('+k+')">🔗</button>'+(isAdmin()?'<button class="btn '+(o.archived?'g':'d')+'" onclick="archiveItem('+k+')">'+(o.archived?'استرجاع':'أرشفة')+'</button><button class="btn d" title="حذف اللعبة نهائياً (أدمن فقط)" onclick="zeDel('+k+')">🗑️ حذف اللعبة</button>':'')+'</div>'}).join('')||'<div style="font-size:13px;color:var(--mu)">لا توجد نتائج</div>';drawCategoryList()}
function drawAdminStats(){var el=$('adstats');if(!el)return;var total=Object.keys(counts||{}).reduce(function(n,k){return n+(+counts[k]||0)},0),likes=Object.keys(STATS||{}).reduce(function(n,k){return n+((STATS[k]&&+STATS[k].l)||0)},0);el.innerHTML=[['🎮','الألعاب',ITEMS.filter(function(x){return !x.archived}).length],['🗄️','المؤرشفة',ITEMS.filter(function(x){return !!x.archived}).length],['⬇️','التحميلات',total],['👍','الإعجابات',likes]].map(function(x){return '<div style="flex:1;min-width:105px;background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:9px;text-align:center"><div style="font-size:19px">'+x[0]+'</div><b>'+x[2]+'</b><div style="font-size:11px;color:var(--mu)">'+x[1]+'</div></div>'}).join('')} 
function upCoverSet(src){var p=$('upCoverPreview');if(!p)return;if(src){p.style.backgroundImage='url("'+src+'")';p.innerHTML=''}else{p.style.backgroundImage='';p.innerHTML='<span>ZERO</span><small>معاينة الغلاف</small>'}}
$('fi').onchange=function(){var f=this.files[0];if(!f)return;if(!/^image\//i.test(f.type))return toast('اختَر ملف صورة');var r=new FileReader();r.onload=function(){var m=new Image();m.onload=function(){var k=Math.min(1,1000/Math.max(m.width,m.height)),c=document.createElement('canvas');c.width=Math.round(m.width*k);c.height=Math.round(m.height*k);c.getContext('2d').drawImage(m,0,0,c.width,c.height);img=c.toDataURL('image/jpeg',.86);upCoverSet(img);c.toBlob(function(b){imgBlob=b},'image/jpeg',.86);toast('تم تجهيز الغلاف ومعاينته ✅');gfPrevSync()};m.onerror=function(){toast('تعذر قراءة الصورة')};m.src=r.result};r.readAsDataURL(f)};
function exportSite(pub){
 if(!isAdmin())return toast(NOPERM);
 var b='var ITEMS=[\n'+ITEMS.map(function(i){return JSON.stringify(i).replace(/</g,'\\u003c')}).join(',\n')+'\n];';
 var h='<!DOCTYPE html>\n'+SRC.replace(/var FB_URL='[^']*';/,function(){return "var FB_URL='"+FB_URL.replace(/'/g,'')+"';"}).replace(/var ITEMS=\[[\s\S]*?\n\];/,function(){return b}).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,function(m){return m.indexOf('var ITEMS=')>-1?m:''});
 if(pub)h=h.replace(/var PUBLIC=false;/,'var PUBLIC=true;').replace(/ADMIN_PASS='[^']*'/,"ADMIN_PASS=''");
 function fb(){try{var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([h],{type:'text/html'}));a.download=pub?'index.html':'index-admin.html';document.body.appendChild(a);a.click();a.remove();toast('تم التصدير ✅')}catch(e){try{navigator.clipboard.writeText(h);toast('تم نسخ الكود')}catch(e2){toast('تعذر التصدير')}}}
 if(window.claude&&claude.use){claude.use('downloads').then(function(d){if(!d)return fb();return d.save({filename:pub?'index.html':'index-admin.html',data:h}).then(function(){toast('تم التصدير ✅')},function(e){if(e&&e.code=='declined')toast('ألغيت');else fb()})},fb)}else fb()}
$('logo').onclick=function(){var n=Date.now();if(n-tp>3000)taps=0;tp=n;taps++;if(taps>=5){taps=0;openAdm()}};
function refreshCategorySelect(){var active=TABS.filter(function(x){return ['all','fav','new','top','recent'].indexOf(x.id)<0});var fcEl=$('fc'),keep=fcEl.value;fcEl.innerHTML=active.map(function(x){return '<option value="'+esc(x.id)+'">'+esc(x.ar)+'</option>'}).join('');if(keep&&active.some(function(x){return x.id===keep}))fcEl.value=keep}
refreshCategorySelect();
var DT={ar:{g:'اللعبة',u:'رابط التحديث',tr:'رابط التعريب',a:'الإضافة',a2:'الإضافة الثانية',sv:'ملف الحفظ',lc:'ملف الترخيص',nt:'ملاحظة',r:'مراجعة اللعبة',p:'كلمة السر',cp:'نسخ',sz:'الحجم'},en:{g:'Game',u:'Update link',tr:'Arabic patch link',a:'Add-on',a2:'Add-on 2',sv:'Save file',lc:'License file',nt:'Note',r:'Review',p:'Password',cp:'Copy',sz:'Size'}};
function lnk(k,f,u,t,g){if(!u||u=='#')return '';var c='btn'+(g?' g':''),s='style="text-align:center;text-decoration:none"';return f=='rv'?'<a class="'+c+'" target="_blank" rel="noopener" href="'+esc(u)+'" '+s+'>'+t+'</a>':'<a class="'+c+'" href="#" onclick="return cd('+k+',\''+f+'\')" '+s+'>'+t+'</a>'}
var detHistoryOpen=false;
function showDet(k){var o=ITEMS[k],D=DT[lang],c=COL[o.c]||COL.app,nm=esc(lang=='ar'?o.a:o.n);
 $('dbox').innerHTML='<h3><span>'+nm+'</span><button class="btn g" onclick="closeDet()">✕</button></h3><div class="cover dcv" style="border-radius:12px;background:'+(o.img?'#000 url('+o.img+') center/cover no-repeat':'linear-gradient(135deg,'+c[0]+','+c[1]+')')+'">'+(o.img?'':'<strong>'+nm+'</strong>')+'</div><div class="zcin" data-n="'+esc(o.n)+'"></div><div id="gmed"></div>'+(o.d?'<p style="margin:0;color:var(--mu);font-size:14px;white-space:pre-wrap">'+esc(o.d)+'</p>':'')+(o.genres&&o.genres.length?'<div style="font-size:13px;color:var(--mu)">'+(lang=='ar'?'النوع':'Genres')+': '+esc(o.genres.join('، '))+'</div>':'')+(o.mode?'<div style="font-size:13px;color:var(--mu)">'+(lang=='ar'?'اللعب':'Play mode')+': '+esc(o.mode=='single'?'فردي':o.mode=='multi'?'جماعي':'فردي وجماعي')+'</div>':'')+(o.network?'<div style="font-size:13px;color:var(--mu)">'+(lang=='ar'?'الاتصال':'Network')+': '+esc(o.network)+'</div>':'')+(o.featured?'<div style="font-size:13px;color:#f59e0b">★ '+(lang=='ar'?'لعبة مميزة':'Featured')+'</div>':'')+plgDet(o)+[[D.sz,o.s],[lang=='ar'?'رقم النسخة':'Version ID',o.cn],[lang=='ar'?'سنة الإصدار':'Release year',o.yr],[lang=='ar'?'إصدار اللعبة':'Game version',o.gv],[lang=='ar'?'المنطقة':'Region',o.rg],[lang=='ar'?'صيغة اللعبة':'Format',o.fm],[lang=='ar'?'متطلبات التشغيل':'Requirements',o.rq],[lang=='ar'?'التحميلات':'Downloads',String(counts[ckey(o.n)]||0)]].map(function(r){return r[1]?'<div style="font-size:13px;color:var(--mu)">'+r[0]+': <span dir="auto">'+esc(r[1])+'</span></div>':''}).join('')+gpBtn(k,o)+(o.dp?'<div class="r2"><input id="ps4ip" dir="ltr" inputmode="decimal" placeholder="PS4 IP  192.168.x.x" value="'+esc(ps4ip())+'"><button class="btn" style="white-space:nowrap" onclick="sendPs4('+k+')">'+(lang=='ar'?'إرسال للبلايستيشن':'Send to PS4')+'</button></div>':'')+lnk(k,'up',o.up,D.u,1)+lnk(k,'tr',o.tr,D.tr,1)+lnk(k,'ad',o.ad,D.a,1)+lnk(k,'ad2',o.ad2,D.a2,1)+lnk(k,'sv',o.sv,D.sv,1)+lnk(k,'lc',o.lc,D.lc,1)+lnk(k,'rv',o.rv,D.r,1)+(o.nt?'<div style="font-size:13px;color:var(--mu);white-space:pre-wrap">'+D.nt+': '+esc(o.nt)+'</div>':'')+((o.pw||o.pwh)?'<div style="font-size:13px;color:var(--mu)">'+D.p+'</div><div class="r2"><input readonly dir="ltr" id="zePwIn" value="'+esc(o.pw||'')+'"><button class="btn g" onclick="copyPw('+k+')">'+D.cp+'</button></div>':'')+'<div id="soc"></div>';
 rememberGame(o.n);curK=k;try{gmedDet(o)}catch(e){}var det=$('det');
 if(!det.classList.contains('on')){
  det.classList.add('on');
  document.body.style.overflow='hidden';
  if(!detHistoryOpen){detHistoryOpen=true;history.pushState({zeroDet:true},'',location.href)}
 }
 if(SB_URL){socUI(k);loadComments(k);if(o.pwh&&!o.pw)zeLoadPw(k)}}
function closeDet(fromPop){
 var gmx=document.getElementById('gmed');if(gmx)gmx.innerHTML='';
 var det=$('det');
 if(!det.classList.contains('on'))return;
 det.classList.remove('on');
 document.body.style.overflow='';
 if(detHistoryOpen&&!fromPop){
  detHistoryOpen=false;
  if(history.state&&history.state.zeroDet)history.back();
 }else detHistoryOpen=false;
}
window.addEventListener('popstate',function(){
 if($('det').classList.contains('on'))closeDet(true);
});
var cdTimer=0;
function cd(k,f){var o=ITEMS[k],u=o&&(/^L\d+$/.test(f)?(o.links&&o.links[+f.slice(1)]||{}).u:o[f]),L=lang=='ar';
 if(!u||u=='#'){toast(L?'لا يوجد رابط بعد':'No link yet');return false}
 if(!/^https?:\/\//i.test(u)){toast('رابط غير صالح');return false}
 var n=3 ,b=$('cdb');cdKey=o.n;cdHit=false;clearInterval(cdTimer);
 $('cdt').textContent=(L?'جاري تجهيز التحميل: ':'Preparing download: ')+(L?o.a:o.n);
 b.className='btn g';b.href='#';b.style.pointerEvents='none';b.textContent=L?'انتظر...':'Please wait...';
 $('cdn').textContent=n;$('cdw').classList.add('on');
 cdTimer=setInterval(function(){n--;$('cdn').textContent=n;if(n<=0){clearInterval(cdTimer);$('cdn').textContent='✓';b.className='btn';b.href=u;b.style.pointerEvents='auto';b.textContent=L?'تحميل الآن':'Download now'}},1000);
 return false}
function closeCd(){clearInterval(cdTimer);$('cdw').classList.remove('on')}
var counts={},cdKey='',cdHit=false;
try{var fz=localStorage.getItem('zfb');if(fz&&!PUBLIC)FB_URL=fz}catch(e){}
function ckey(n){return String(n).replace(/[.$#\[\]\/]/g,'_')}
function cnt(i){return ''} // عداد التحميلات مخفي على صورة اللعبة؛ يبقى ظاهراً داخل التفاصيل
function loadCounts(){if(!FB_URL){zePublic().then(function(j){var m=j&&j.dl;if(m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).every(function(k){return isFinite(m[k])&&m[k]>=0&&typeof m[k]!=='object'})){counts=m;render();drawAdminStats()}else loadCountsLive()});return}loadCountsLive()}
function loadCountsLive(){var url=FB_URL?FB_URL+'/counts.json':DL_URL;fetch(url,{headers:FB_URL?{}:{apikey:SB_KEY},cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(d){counts=d&&typeof d==='object'?d:{};render();drawAdminStats()}).catch(function(e){console.warn('ZERO download counts load failed:',e)})}
function hit(n){var k=ckey(n);counts[k]=(counts[k]||0)+1;render();if(FB_URL){fetch(FB_URL+'/counts/'+encodeURIComponent(k)+'.json',{method:'PUT',body:JSON.stringify({'.sv':{increment:1}})}).catch(function(e){console.warn('ZERO Firebase count save failed:',e)});return}fetch(DL_URL,{method:'POST',headers:{apikey:SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({key:k})}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(d){if(d&&Number.isFinite(Number(d.count))){counts[k]=Number(d.count);render();drawAdminStats()}}).catch(function(e){console.warn('ZERO download count save failed:',e)})}
function saveFb(){if(!isAdmin())return toast(NOPERM);var v=$('ffb').value.trim().replace(/\/+$/,'');if(v&&!/^https:\/\//i.test(v))return toast('الرابط لازم يبدأ بـ https://');FB_URL=v;try{localStorage.setItem('zfb',v)}catch(e){}counts={};loadCounts();render();toast('تم ✅')}
$('cdb').addEventListener('click',function(){if(cdHit||this.style.pointerEvents=='none')return;cdHit=true;hit(cdKey)});
var ADS=false;
var PG={home:{ar:'الرئيسية',en:'Home'},about:{ar:'من نحن',en:'About Us'},privacy:{ar:'سياسة الخصوصية',en:'Privacy Policy'},contact:{ar:'اتصل بنا',en:'Contact Us'},terms:{ar:'شروط الاستخدام',en:'Terms of Use'}};
function wrap(h,b){return '<a class="back" href="#home">'+(lang=='ar'?'→ الرئيسية':'← Home')+'</a><h2>'+PG[h][lang]+'</h2>'+b}
var PGS={
about:function(){return wrap('about',lang=='ar'?`<p><b>ZERO</b> منصة عربية تهتم بألعاب وبرامج PlayStation 4، وتعرض المعلومات والتحديثات في مكان واحد بشكل منظّم وسريع.</p><h3>رسالتنا</h3><p>تسهيل وصولك إلى ما تبحث عنه: أقسام واضحة، بحث سريع، ومعلومات مرتبة لكل ملف مثل الحجم ورقم النسخة وسنة الإصدار.</p><h3>ماذا نقدّم؟</h3><ul><li>ألعاب وبرامج PlayStation 4 مع تحديث المحتوى باستمرار.</li><li>أقسام إضافية لمنصات أخرى وللمحاكيات والبرامج والثيمات.</li></ul><h3>لماذا ZERO؟</h3><p>واجهة بسيطة تدعم العربية والإنجليزية، تعمل بسلاسة على الهاتف والكمبيوتر، ومحتوى مصنّف لتصل إلى ما تريد بأقل خطوات.</p><p>تابعنا عبر قناتنا الرسمية على تلغرام لتصلك آخر التحديثات.</p>`:`<p><b>ZERO</b> is an Arabic-English platform focused on PlayStation 4 games and programs, along with updates, organized in one fast, easy place.</p><h3>Our mission</h3><p>To make what you need easy to find: clear sections, quick search, and tidy details for every file such as size, version ID and release year.</p><h3>What we offer</h3><ul><li>PlayStation 4 games and programs, updated regularly.</li><li>Extra sections for other platforms, emulators, programs and themes.</li></ul><h3>Why ZERO?</h3><p>A simple interface in Arabic and English that runs smoothly on phones and desktops, with categorized content so you get where you want in fewer steps.</p><p>Follow our official Telegram channel for the latest updates.</p>`)},
privacy:function(){return wrap('privacy',lang=='ar'?`<p>آخر تحديث: 13 كانون الأول 2026</p><p>توضح هذه السياسة البيانات التي يتعامل معها موقع ZE ZERO عند استخدامه.</p><h3>1. الحساب (اختياري)</h3><p>عند إنشاء حساب نجمع البريد الإلكتروني واسم المستخدم وكلمة المرور. تتم المصادقة عبر خدمة Supabase، وتُحفظ جلسة الدخول في متصفحك. المشترك يمكنه رفع صورة شخصية، وعند طلب الاشتراك نحفظ الطلب والملاحظة التي تكتبها معه. الدفع يتم خارج الموقع ولا نطلب بيانات بطاقتك.</p><h3>2. التعليقات والتقييمات</h3><p>الاسم الذي تكتبه ونص التعليق يظهران للعموم. التقييم أو الإعجاب يُربط بمعرّف عشوائي محفوظ في متصفحك.</p><h3>3. إحصائيات الزيارة والأخطاء</h3><p>ننشئ معرّفاً عشوائياً للزائر وللجلسة ونسجل الصفحات والألعاب المعروضة ووقتها والبلد التقريبي، ولا نخزّن عنوان IP الخام ضمن الإحصائيات. إذا كنت مسجلاً دخولك فقد يُرسل رمز جلستك مع طلب الإحصاء. نحفظ أيضاً أعداد التحميل الإجمالية وتقارير تقنية عن الأخطاء لإصلاحها.</p><h3>4. التخزين في متصفحك</h3><p>نستخدم التخزين المحلي لحفظ اللغة والمظهر والمفضلة وما شاهدته مؤخراً والإعدادات المشابهة. يمكنك مسحه من إعدادات المتصفح.</p><h3>5. الإعلانات وملفات تعريف الارتباط</h3><p>الموقع يحمّل كود Google AdSense. يستخدم مزودو الطرف الثالث، ومنهم Google، ملفات تعريف الارتباط لعرض الإعلانات بناءً على زياراتك السابقة لهذا الموقع ولمواقع أخرى. يمكنك إيقاف الإعلانات المخصصة من <a href="https://adssettings.google.com" target="_blank" rel="noopener">إعدادات إعلانات Google</a>، ومعرفة <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">كيف تستخدم Google البيانات من مواقع شركائها</a>.</p><h3>6. خدمات الطرف الثالث</h3><p>نعتمد على GitHub Pages للاستضافة، وSupabase لقاعدة البيانات والحسابات، وGoogle Fonts للخطوط، وقد تُحمَّل مقاطع YouTube وصور من مزودي بيانات الألعاب، وخدمة Cloudflare Turnstile عند تفعيل التحقق. هذه الجهات قد تستلم عنوان IP ونوع المتصفح. الروابط الخارجية وقناة Telegram لها سياساتها الخاصة.</p><h3>7. الحذف والتواصل</h3><p>لا نبيع بياناتك الشخصية. لطلب حذف حسابك أو تعليقاتك أو للاستفسار، تواصل معنا من <a href="#contact">صفحة اتصل بنا</a>.</p><h3>8. الأطفال</h3><p>الموقع غير موجّه للأطفال دون 13 عاماً.</p><h3>9. تعديل السياسة</h3><p>عند تحديث السياسة يتغير التاريخ في أعلاها.</p>`:`<p>Last updated: December 13, 2026</p><p>This policy explains what data ZE ZERO handles when you use it.</p><h3>1. Account (optional)</h3><p>If you sign up we collect your email, username and password. Sign-in is handled by Supabase and your session is kept in your browser. Subscribers may upload a profile picture, and a subscription request is stored with any note you write. Payment happens outside the site; we do not ask for your card details.</p><h3>2. Comments and ratings</h3><p>The name and text you post are public. Ratings and reactions are linked to a random identifier kept in your browser.</p><h3>3. Visit statistics and errors</h3><p>We create random visitor and session identifiers and record the pages and games viewed, the time and the approximate country. Raw IP addresses are not stored in these statistics. If you are signed in, your session token may be sent with the statistics request. We also keep total download counts and technical error reports.</p><h3>4. Browser storage</h3><p>Local storage keeps your language, theme, favorites, recently viewed items and similar settings. You can clear it in your browser.</p><h3>5. Advertising and cookies</h3><p>The site loads Google AdSense code. Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this and other websites. You can turn off personalized ads in <a href="https://adssettings.google.com" target="_blank" rel="noopener">Google Ads Settings</a> and read <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">how Google uses data from partner sites</a>.</p><h3>6. Third-party services</h3><p>We rely on GitHub Pages for hosting, Supabase for the database and accounts and Google Fonts; YouTube videos, images from game-data providers and, when verification is enabled, Cloudflare Turnstile may also load. These providers may receive your IP address and browser type. External links and our Telegram channel have their own policies.</p><h3>7. Deletion and contact</h3><p>We do not sell your personal data. To ask for your account or comments to be deleted, or with any question, use the <a href="#contact">Contact Us</a> page.</p><h3>8. Children</h3><p>The site is not directed to children under 13.</p><h3>9. Changes</h3><p>The date above changes when this policy is updated.</p>`)},
contact:function(){return wrap('contact',lang=='ar'?`<p>يسعدنا تواصلك لأي استفسار أو اقتراح أو مشكلة برابط أو ملف.</p><h3>قناتنا الرسمية على تلغرام</h3><p><a class="btn" target="_blank" rel="noopener" href="https://t.me/zerop3" style="display:inline-block;text-decoration:none">Telegram · @zerop3</a></p><h3>ماذا تراسلنا بشأنه؟</h3><ul><li>الإبلاغ عن رابط لا يعمل.</li><li>طلب إضافة لعبة أو برنامج.</li><li>طلبات حذف البريد من الاشتراك أو استفسارات الخصوصية.</li><li>إذا كنت صاحب حقوق وترى أن محتوىً معيناً يخالف حقوقك، راسلنا مع رابط المحتوى المقصود وسنراجعه بأقرب وقت.</li></ul>`:`<p>We are glad to hear from you about any question, suggestion, or problem with a link or file.</p><h3>Our official Telegram channel</h3><p><a class="btn" target="_blank" rel="noopener" href="https://t.me/zerop3" style="display:inline-block;text-decoration:none">Telegram · @zerop3</a></p><h3>What to contact us about</h3><ul><li>Reporting a broken link.</li><li>Requesting a game or program.</li><li>Email removal from the subscription list or privacy questions.</li><li>If you are a rights holder and believe specific content infringes your rights, send us the link to the content and we will review it promptly.</li></ul>`)},
terms:function(){return wrap('terms',lang=='ar'?`<p>آخر تحديث: 13 كانون الأول 2026</p><p>باستخدامك موقع ZE ZERO فإنك توافق على هذه الشروط.</p><h3>الاستخدام المقبول</h3><p>لا تحاول تعطيل الموقع أو الوصول إلى حسابات غيرك أو لوحة الإدارة دون إذن، ولا تنشر محتوى مسيئاً أو مضللاً أو منتهكاً لحقوق الآخرين.</p><h3>الحسابات والتعليقات</h3><p>أنت مسؤول عن حسابك وكلمة مرورك وما تنشره. قد نحذف التعليقات المخالفة.</p><h3>الاشتراك</h3><p>الاشتراك اختياري، ويُعرض سعره ومدته ومزاياه داخل صفحة حسابك قبل الطلب، ويُفعَّل بعد مراجعة الإدارة.</p><h3>الروابط الخارجية</h3><p>المواقع الخارجية لا نديرها، ولها شروطها الخاصة. أنت مسؤول عن التزامك بقوانين بلدك وتراخيص ما تستخدمه.</p><h3>حقوق الملكية</h3><p>أسماء الألعاب وشعاراتها وأغلفتها ملك لأصحابها. إذا كنت صاحب حق وترى أن محتوى ينتهك حقوقك، أرسل رابطه وما يثبت ملكيتك من <a href="#contact">صفحة اتصل بنا</a> لمراجعته وإزالته.</p><h3>التعديلات</h3><p>قد نحدّث هذه الشروط، ويظهر تاريخ التحديث في أعلاها.</p>`:`<p>Last updated: December 13, 2026</p><p>By using ZE ZERO you agree to these terms.</p><h3>Acceptable use</h3><p>Do not try to disrupt the site or access other accounts or the admin panel without permission, and do not post abusive, misleading or infringing content.</p><h3>Accounts and comments</h3><p>You are responsible for your account, password and posts. Comments that break these terms may be removed.</p><h3>Subscription</h3><p>Subscribing is optional. Its price, length and benefits are shown in your account page before you ask for it, and it is activated after review by the administrators.</p><h3>External links</h3><p>We do not run external websites; they have their own terms. You are responsible for following your local laws and the licences of what you use.</p><h3>Intellectual property</h3><p>Game names, logos and covers belong to their owners. If you are a rights holder and believe content infringes your rights, send its link and proof of ownership through the <a href="#contact">Contact Us</a> page for review and removal.</p><h3>Changes</h3><p>We may update these terms; the date above shows the latest version.</p>`)}
};
function curPg(){var h=(location.hash||'').slice(1);return PGS[h]?h:''}
function pageUI(){var h=curPg();var zh=document.querySelector('.zero-hero'),zb=document.querySelector('.zero-benefits');if(zh)zh.style.display=h?'none':'';if(zb)zb.style.display=h?'none':'';$('main').style.display=h?'none':'';$('tabs').style.display=h?'none':'';$('page').style.display=h?'block':'none';if(h){$('page').innerHTML=PGS[h]();document.title=PG[h][lang]+' | ZERO';if(h==='game'){var gk=gpIndex();if(gk>-1&&SB_URL){curK=gk;socUI(gk);loadComments(gk)}}}else document.title='ZE – ZERO | زيرو';var t=lang=='ar'?'إعلان':'Advertisement';$('ad-top').dataset.l=t;$('ad-bot').dataset.l=t;document.body.classList.toggle('ads',ADS&&!isPrem())}

/* Old ?gp=/game/<slug>/ links. Tolerant parsing: repeated slashes (/game//gta-v), a missing leading or trailing slash are normalised to /game/<slug>/.
   Only history.replaceState is used (no reload, no navigation), so it can never loop; an unknown slug shows the normal 'Page not found' game page. */
(function(){var m=/[?&]gp=([^&]+)/.exec(location.search);if(m){try{var p=('/'+decodeURIComponent(m[1]).split(/[?#]/)[0]).replace(/\/{2,}/g,'/');if(/^\/game\/[^\/]+\/?$/.test(p)){if(p.slice(-1)!=='/')p+='/';history.replaceState(null,'',p)}}catch(e){}}})();
function gpSlugify(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'')}
function gpSlugs(){
 var used={},out=[];
 ITEMS.forEach(function(o,i){
  var base=o.slug||gpSlugify(o.n)||('game-'+(o._id||i+1)),s=base,n=1;
  while(used[s]){n++;s=base+'-'+n}
  used[s]=1;out.push(s)});
 return out}
function gpSlugFor(o,idx,old){
 if(old&&old.slug)return old.slug;
 var all=gpSlugs(),used={};
 all.forEach(function(s,i){if(i!==idx)used[s]=1});
 if(old&&idx>-1&&all[idx])return all[idx];
 var base=gpSlugify(o.n)||'game',s=base,n=1;
 while(used[s]){n++;s=base+'-'+n}
 return s}
function gpUrl(k){return '/game/'+gpSlugs()[k]+'/'}
function gpPathSlug(){var m=/^\/game\/([^\/]+)\/?$/.exec(location.pathname);if(!m)return '';try{return decodeURIComponent(m[1])}catch(e){return ''}}
function gpRoute(){return !!gpPathSlug()&&!location.hash}
function gpIndex(){var s=gpPathSlug(),a=gpSlugs();for(var i=0;i<a.length;i++)if(a[i]===s)return i;return -1}
var _gpCp=curPg;curPg=function(){return gpRoute()?'game':_gpCp()};
PG.game={get ar(){var k=gpIndex();return k>-1?ITEMS[k].a||ITEMS[k].n:'ZERO'},get en(){var k=gpIndex();return k>-1?ITEMS[k].n||ITEMS[k].a:'ZERO'}};
function gpVers(o){
 if(Array.isArray(o.versions)&&o.versions.length)return o.versions.map(function(v,i){return {label:v.label||'',cn:v.cn,rg:v.rg,gv:v.gv,s:v.s,fm:v.fm,lang:v.lang,rq:v.rq,links:(v.links||[]).map(function(l,j){return {f:'V'+i+'_'+j,t:l.t,u:l.u}})}});
 var ls=[];if(o.u&&o.u!='#')ls.push({f:'u',t:'',u:o.u});
 (o.links||[]).forEach(function(l,i){if(l&&l.u)ls.push({f:'L'+i,t:l.t||'',u:l.u})});
 return [{label:'',cn:o.cn,rg:o.rg,gv:o.gv,s:o.s,fm:o.fm,lang:o.lang,rq:o.rq,links:ls}]}
function gpHasLinks(o){return gpVers(o).some(function(v){return v.links.length>0})}
function gpBtn(k,o){
 if(!gpHasLinks(o))return '';
 return '<a class="btn" id="gpGo" href="'+gpUrl(k)+'" onclick="return gpGo('+k+')" style="text-align:center;text-decoration:none">⬇ '+(lang=='ar'?'تحميل الآن':'Download now')+'</a>'}
function gpGo(k){
 k=Number(k);var o=ITEMS[k];if(!o)return false;
 try{closeDet(true)}catch(e){}
 try{history.pushState({gp:1},'',gpUrl(k))}catch(e){location.href=gpUrl(k);return false}
 try{render()}catch(e){console.error('ZE game page render:',e)}
 var hero=document.querySelector('.zero-hero'),benefits=document.querySelector('.zero-benefits'),tabs=$('tabs'),main=$('main'),home=$('homeSections'),page=$('page');
 if(hero)hero.style.display='none';
 if(benefits)benefits.style.display='none';
 if(tabs)tabs.style.display='none';
 if(main)main.style.display='none';
 if(home){home.hidden=true;home.style.display='none'}
 if(page){
  try{page.innerHTML=gpHtml();page.style.display='block'}catch(e){page.innerHTML='<h2>تعذر فتح صفحة اللعبة</h2><button class="btn" onclick="gpBack()">رجوع</button>';page.style.display='block';console.error('ZE game page content:',e)}
 }
 window.scrollTo(0,0);return false}
function gpBack(){
 if(history.state&&history.state.gp){history.back();return false}
 history.replaceState(null,'','/');render();window.scrollTo(0,0);return false}
function gpLeave(){if(!gpPathSlug()&&curPg())history.replaceState(null,'',location.pathname+location.search);if(gpPathSlug()){history.replaceState(null,'','/');var c=document.querySelector('link[rel=canonical]');if(c)c.href='https://zero3p.github.io/'}}
function gpRow(a,b){return b?'<div class="gp-r"><span>'+a+'</span><b dir="auto">'+esc(b)+'</b></div>':''}
function gpYt(u){var m=/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(u||'');return m?m[1]:''}
function gpSecs(o){var h='';(o.sections||[]).forEach(function(s){
 if(!s)return;var t=s.title?'<h3>'+esc(s.title)+'</h3>':'',v=s.v||'';
 if(s.type=='text'&&v)h+=t+'<p class="gp-tx" dir="auto">'+esc(v)+'</p>';
 else if(s.type=='image'&&/^https?:\/\//i.test(v))h+=t+'<img class="gp-img" loading="lazy" alt="" src="'+esc(v)+'">';
 else if(s.type=='video'&&/^https?:\/\//i.test(v)){var y=gpYt(v);h+=t+(y?'<div class="gp-vid"><iframe src="https://www.youtube-nocookie.com/embed/'+y+'" allowfullscreen loading="lazy"></iframe></div>':'<video class="gp-img" controls preload="metadata" src="'+esc(v)+'"></video>')}});
 return h}
function gpHtml(){
 var L=lang=='ar',D=DT[lang],k=gpIndex(),o=k>-1?ITEMS[k]:null,col='';
 var back='<a class="back" href="/" onclick="return gpBack()">'+(L?'→ رجوع':'← Back')+'</a>';
 if(!o||(o.archived&&!isStaff())){
  document.title='ZERO';
  return back+'<h2>'+(LOADING?(L?'جاري التحميل...':'Loading...'):(L?'الصفحة غير موجودة':'Page not found'))+'</h2>'+(LOADING?'':'<p style="color:var(--mu)">'+(L?'قد تكون اللعبة حُذفت أو تغيّر رابطها.':'The game may have been removed or its link changed.')+'</p>')}
 var c=COL[o.c]||COL.app,nm=esc(L?o.a:o.n),sub=L?o.n:o.a,vs=gpVers(o);
 try{var cn=document.querySelector('link[rel=canonical]');if(cn)cn.href='https://zero3p.github.io'+gpUrl(k)}catch(e){}
 var h=back+'<div class="gp-top"><div class="cover gp-cv" style="background:'+(o.img?'#000 url('+esc(o.img)+') center/cover no-repeat':'linear-gradient(135deg,'+c[0]+','+c[1]+')')+'">'+(o.img?'':'<strong>'+nm+'</strong>')+'</div><div class="gp-in"><h2 style="margin:0">'+nm+'</h2>'+(sub&&sub!=(L?o.a:o.n)?'<div style="color:var(--mu);font-size:14px" dir="auto">'+esc(sub)+'</div>':'')+zeLg(o,1)+plgDet(o)
  +'<h3 class="gp-ih">'+(L?'معلومات اللعبة':'Game info')+'</h3><div class="gp-n">'+(L?'عدد النسخ':'Versions')+': <b>'+vs.length+'</b></div>'
  +gpRow(L?'النوع':'Genres',o.genres&&o.genres.length?o.genres.join('، '):'')
  +gpRow(L?'اللعب':'Play mode',o.mode=='single'?(L?'فردي':'Single'):o.mode=='multi'?(L?'جماعي':'Multi'):o.mode=='both'?(L?'فردي وجماعي':'Single & multi'):'')
  +gpRow(L?'الاتصال':'Network',o.network)+gpRow(L?'سنة الإصدار':'Release year',o.yr)+gpRow(L?'التحميلات':'Downloads',String(counts[ckey(o.n)]||0))+'</div></div>';
 h+='<div class="zcin" data-n="'+esc(o.n)+'"></div>';if(o.d)h+='<p style="color:var(--mu);font-size:14px;white-space:pre-wrap;margin:10px 0 0">'+esc(o.d)+'</p>';
 h+=gpSecs(o);h+='<h3>'+(L?'النسخ وروابط اللعبة':'Versions & game links')+'</h3>';
 vs.forEach(function(v,i){
  var vname=(L?'النسخة ':'Version ')+(i+1)+(v.label?' — '+esc(v.label):'');
  var vmeta=[v.cn,v.rg,v.gv,v.fm,v.s].filter(Boolean).join(' · ');
  h+='<details class="gp-v"><summary class="gp-vh"><span>'+vname+'</span><span class="gp-vsum"><small>'+esc(vmeta|| (L?'تفاصيل النسخة':'Version details'))+'</small><b class="gp-varrow" aria-hidden="true">⌄</b></span></summary>'
   +'<div class="gp-vbody">'+gpRow(L?'رقم النسخة':'Version ID',v.cn)+gpRow(L?'المنطقة':'Region',v.rg)+gpRow(L?'إصدار اللعبة':'Game version',v.gv)+gpRow(D.sz,v.s)+gpRow(L?'صيغة اللعبة':'Format',v.fm)+gpRow(L?'اللغة':'Language',v.lang)+gpRow(L?'متطلبات التشغيل':'Requirements',v.rq)
   +'<div class="gp-vcount">'+(L?'روابط هذه النسخة: ':'Links for this version: ')+'<b>'+v.links.length+'</b></div>'
   +(v.links.length?'<div class="gp-l">'+v.links.map(function(l){return lnk(k,l.f,l.u,esc(l.t||D.g))}).join('')+'</div>':'<div style="color:var(--mu);font-size:13px">'+(L?'لا توجد روابط لهذه النسخة بعد':'No links for this version yet')+'</div>')+'</div></details>'});
var ex=lnk(k,'up',o.up,D.u,1)+lnk(k,'tr',o.tr,D.tr,1)+lnk(k,'ad',o.ad,D.a,1)+lnk(k,'ad2',o.ad2,D.a2,1)+lnk(k,'sv',o.sv,D.sv,1)+lnk(k,'lc',o.lc,D.lc,1)+lnk(k,'rv',o.rv,D.r,1);
 if(ex)h+='<h3>'+(L?'روابط إضافية':'More links')+'</h3><div class="gp-l">'+ex+'</div>';
 if(o.nt)h+='<div style="font-size:13px;color:var(--mu);white-space:pre-wrap;margin-top:8px">'+D.nt+': '+esc(o.nt)+'</div>';
 if(o.pw)h+='<div style="font-size:13px;color:var(--mu);margin-top:8px">'+D.p+'</div><div class="r2"><input readonly dir="ltr" value="'+esc(o.pw)+'"><button class="btn g" onclick="copyPw('+k+')">'+D.cp+'</button></div>';
 h+='<div id="'+'soc'+'"></div>';
 return h}
PGS.game=gpHtml;
window.addEventListener('hashchange',function(){if(gpPathSlug()&&location.hash){history.replaceState(null,'','/'+location.hash);var c=document.querySelector('link[rel=canonical]');if(c)c.href='https://zero3p.github.io/'}});
window.addEventListener('popstate',function(e){
 var st=e.state||history.state;render();window.scrollTo(0,0);
 if(!gpRoute()&&st&&st.zeroDet&&typeof curK!=='undefined'&&curK>-1&&ITEMS[curK]&&!$('det').classList.contains('on')){detHistoryOpen=true;showDet(curK)}});
var _gpSt=setTab;setTab=function(t){gpLeave();_gpSt(t)};
(function(){var q=document.getElementById('q');if(q)q.addEventListener('input',gpLeave)})();


var DVSENT='@',DVF=['u','up','tr','ad','ad2','sv','lc','dp'],DVK={},DVRUN=0,DVTS=0,DVTQ=[],DVTW=null,VEL=0,VE={versions:[],sections:[]};
var DV={mode:'countdown',seconds:3,sitekey:'',skip_premium:true,protect:false},DVREADY=null,DVREADYOK=false,DVWAITING=false;
function dvReal(u){return /^https?:\/\//i.test(u||'')}
function dvSecs(){var n=parseInt(DV.seconds,10);return isNaN(n)?3:Math.max(0,Math.min(30,n))}
function dvSkip(){return isStaff()||(DV.skip_premium&&isPrem())}
function dvFill(){
 if(!$('dvMode'))return;
 $('dvMode').value=DV.mode;$('dvSec').value=DV.seconds;$('dvKey').value=DV.sitekey||'';
 $('dvSkip').checked=!!DV.skip_premium;$('dvProt').checked=!!DV.protect}
function dvLoad(){
 if(!SB_URL)return Promise.resolve(false);
 return fetch(SB_URL+'/functions/v1/get-links',{method:'POST',headers:sbH(),body:JSON.stringify({action:'config'})}).then(function(r){if(!r.ok)throw new Error('config_http_'+r.status);return r.json()}).then(function(j){
  var v=j&&j.config;
  if(!v||['off','countdown','turnstile'].indexOf(v.mode)<0)return false;
  DV.mode=v.mode;
  if(v.seconds!=null)DV.seconds=v.seconds;
  DV.sitekey=v.sitekey||'';DV.skip_premium=v.skip_premium!==false;DV.protect=!!v.protect;
  if(DV.mode=='turnstile'&&!DV.sitekey)return false;
  dvFill();return true
 }).catch(function(){return false})}
function dvMsg(t,bad){var m=$('dvMsg');if(!m)return;m.style.display=t?'block':'none';m.textContent=t||'';m.style.color=bad?'#ff6b6b':'var(--g,#00f19a)'}
function dvSave(){
 if(!isAdmin())return toast(NOPERM);
 var mode=$('dvMode').value,sec=parseInt($('dvSec').value,10),key=$('dvKey').value.trim();
 if(isNaN(sec))sec=3;if(sec<0||sec>30)return dvMsg('الثواني من 0 إلى 30',1);
 if(mode=='turnstile'&&!/^[0-9A-Za-z_-]{10,}$/.test(key))return dvMsg('اكتب Site key الخاص بـ Turnstile (يبدأ غالباً بـ 0x)',1);
 var v={mode:mode,seconds:sec,sitekey:key,skip_premium:$('dvSkip').checked,protect:$('dvProt').checked};
 dvMsg('جاري الحفظ...');
 guard('admin').then(function(){return sbTok()}).then(function(tok){
  var h=sbH(tok);h.Prefer='resolution=merge-duplicates,return=minimal';
  return fetch(SB_URL+'/rest/v1/site_settings?on_conflict=key',{method:'POST',headers:h,body:JSON.stringify({key:'dl_verify',value:v,updated_at:new Date().toISOString()})})}).then(function(r){
  if(!r.ok)return r.text().then(function(t){throw {status:r.status,detail:t}});
  DV=v;dvMsg('تم حفظ إعدادات الحماية ✅');toast('تم الحفظ ✅')}).catch(function(e){
  if(e&&e.status)dvMsg((e.status==404||/42P01|does not exist|schema cache/i.test(e.detail||''))?'جدول الإعدادات غير موجود: شغّل ملف protect_links.sql أولاً':'تعذر الحفظ ('+e.status+')',1);
  else if(e!=='perm')dvMsg('تعذر الحفظ',1)})}
function dvLocal(o,f){
 var m=/^V(\d+)_(\d+)$/.exec(f);
 if(m){var v=(o.versions||[])[+m[1]];return v&&v.links&&v.links[+m[2]]?v.links[+m[2]].u:''}
 if(/^L\d+$/.test(f))return (o.links&&o.links[+f.slice(1)]||{}).u||'';
 return o[f]||''}
function dvCall(o,tsTok,extra){
 return sbTok().then(function(t){return t},function(){return null}).then(function(t){
  var b={id:o._id,token:tsTok||''};
  if(extra)Object.keys(extra).forEach(function(x){b[x]=extra[x]});
  return fetch(SB_URL+'/functions/v1/get-links',{method:'POST',headers:sbH(t),body:JSON.stringify(b)})}).then(function(r){
  if(r.status===403)return r.json().catch(function(){return {}}).then(function(j){throw {c:j&&j.error=='early'?'early':'verify',w:j&&j.wait}});
  if(r.status===429)throw {c:'rate'};if(r.status===404)throw {c:'gone'};
  if(!r.ok)throw {c:'fail'};return r.json()}).then(function(j){return j||{}})}
function dvTsLoad(cb){
 if(window.turnstile)return cb();
 DVTQ.push(cb);
 if(DVTS)return;DVTS=1;
 var s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;
 s.onload=function(){DVTS=2;var q=DVTQ;DVTQ=[];q.forEach(function(f){f()})};
 s.onerror=function(){DVTS=0;DVTQ=[];dvCdMsg('تعذر تحميل التحقق. تأكد من الإنترنت ثم أعد المحاولة.',1)};
 document.head.appendChild(s)}
function dvCdMsg(t,bad){var m=$('cdm');if(!m)return;m.textContent=t||'';m.style.color=bad?'#ff6b6b':'var(--mu)'}
function dvOpen(k,f,cb){
 if(!DVREADYOK){
  if(DVREADY&&!DVWAITING){DVWAITING=true;DVREADY.then(function(ok){DVWAITING=false;if(ok)dvOpen(k,f,cb);else toast(lang=='ar'?'تعذر تحميل إعدادات حماية التحميل، حدّث الصفحة وحاول مرة ثانية':'Could not load download protection settings. Refresh and try again')})}
  else if(!DVREADY)toast(lang=='ar'?'إعدادات الحماية لم تجهز بعد، حاول مرة ثانية':'Protection settings are not ready yet');
  return false
 }
 var o=ITEMS[k],L=lang=='ar';
 if(!o)return false;
 var loc=dvLocal(o,f);
 if(!loc||loc=='#'){toast(L?'لا يوجد رابط بعد':'No link yet');return false}
 var need=DV.mode=='turnstile'&&!dvSkip()&&!!SB_URL&&!!o._id;
 var remote=!!SB_URL&&!!o._id&&(need||loc===DVSENT);
 if(!remote&&!dvReal(loc)){toast(L?'رابط غير صالح':'Invalid link');return false}
 var b=$('cdb'),run=++DVRUN,n=need?0:(DV.mode=='off'?0:dvSecs()),got=remote?null:loc,tdone=n<=0&&!need,st={t:tdone};
 cdKey=o.n;cdHit=false;clearInterval(cdTimer);
 $('cdt').textContent=(L?'جاري تجهيز التحميل: ':'Preparing download: ')+(L?o.a:o.n);
 b.className='btn g';b.href='#';b.style.pointerEvents='none';b.textContent=L?'انتظر...':'Please wait...';
 $('cdn').style.display=need?'none':'';$('cdn').textContent=n;
 $('tsw').style.display=need?'block':'none';$('tsw').innerHTML='';dvCdMsg('');
 $('cdw').classList.add('on');
 function fin(){
  if(run!==DVRUN||!st.t||!got)return;
  if(!dvReal(got)){dvCdMsg(L?'الرابط غير متاح':'Link unavailable',1);return}
  $('cdn').style.display='';$('cdn').textContent='✓';
  if(cb){closeCd();cb(got,allLinks);return}
  b.className='btn';b.href=got;b.style.pointerEvents='auto';b.textContent=L?'تحميل الآن':'Download now'}
 function errMsg(e){var c=e&&e.c||e;return c=='verify'?(L?'فشل التحقق، حاول مرة ثانية':'Verification failed, try again'):c=='early'?(L?'لم تكتمل مدة الانتظار':'Wait time not over'):c=='rate'?(L?'محاولات كثيرة، انتظر قليلاً':'Too many tries, wait a bit'):c=='gone'?(L?'اللعبة غير متاحة':'Game unavailable'):(L?'تعذر جلب الرابط، حاول لاحقاً':'Could not fetch the link, try later')}
 var allLinks=null;
 function take(j,tk){
  if(run!==DVRUN)return;
  if(j&&j.links){allLinks=j.links;got=j.links[f]||'';dvCdMsg('');if(!got){dvCdMsg(L?'الرابط غير متاح':'Link unavailable',1);return}n=need?dvSecs():0;if(n>0){$('cdn').style.display='';$('cdn').textContent=n;clearInterval(cdTimer);cdTimer=setInterval(function(){if(run!==DVRUN){clearInterval(cdTimer);return}n--;$('cdn').textContent=n;if(n<=0){clearInterval(cdTimer);st.t=true;fin()}},1000)}else{st.t=true;fin()}return}
  if(j&&j.ticket){var w=Math.max(1,j.wait|0),tt=j.ticket;n=w;$('cdn').style.display='';$('cdn').textContent=n;dvCdMsg('');clearInterval(cdTimer);
   cdTimer=setInterval(function(){n--;$('cdn').textContent=n;if(n<=0){clearInterval(cdTimer);redeem(tt)}},1000);return}
  dvCdMsg(errMsg('fail'),1)}
 function redeem(tt){
  dvCall(o,'',{ticket:tt}).then(function(j){take(j)}).catch(function(e){
   if(run!==DVRUN)return;
   if(e&&e.c=='early'){n=Math.max(1,e.w|0);$('cdn').textContent=n;clearInterval(cdTimer);cdTimer=setInterval(function(){n--;$('cdn').textContent=n;if(n<=0){clearInterval(cdTimer);redeem(tt)}},1000);return}
   dvCdMsg(errMsg(e),1)})}
 function fetchLinks(tok){
  dvCdMsg(L?'جاري التحقق...':'Verifying...');
  return dvCall(o,tok).then(function(j){take(j)}).catch(function(e){
   if(run!==DVRUN)return;
   dvCdMsg(errMsg(e),1);
   if(need&&window.turnstile&&DVTW!==null){try{turnstile.reset(DVTW)}catch(x){}}})}
 if(need){
  dvCdMsg(L?'أكمل التحقق ثم سيظهر زر التحميل':'Complete the check to continue');
  dvTsLoad(function(){
   if(run!==DVRUN)return;
   try{DVTW=turnstile.render('#tsw',{sitekey:DV.sitekey,theme:'dark',callback:function(tok){fetchLinks(tok)},'error-callback':function(){dvCdMsg(L?'تعذر التحقق، أعد تحميل الصفحة':'Check failed, reload the page',1)}})}
   catch(x){dvCdMsg(L?'تعذر تشغيل التحقق':'Could not start the check',1)}});
  return false}
 if(remote){
  dvCdMsg(L?'جاري التجهيز...':'Preparing...');
  dvCall(o,'',{step:'start'}).then(function(j){take(j)}).catch(function(e){if(run===DVRUN)dvCdMsg(errMsg(e),1)});
  return false}
 if(n<=0){st.t=true;fin();return false}
 cdTimer=setInterval(function(){n--;$('cdn').textContent=n;if(n<=0){clearInterval(cdTimer);st.t=true;fin()}},1000);
 return false}
var cdOld=cd;

var ZE_DL={k:-1,f:'',url:'',links:{},ip:'',task:null,poll:0};
function zeDlBuild(){
 if(document.getElementById('zeDlChoice'))return;
 var st=document.createElement('style');st.id='zeDlCss';
 st.textContent='#zeDlChoice,#zePS4Panel,#zeDlShare{position:fixed;inset:0;z-index:460;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(0,0,0,.82);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px)}'
 +'#zeDlChoice.on,#zePS4Panel.on,#zeDlShare.on{display:flex}'
 +'#zeDlChoice .zdl-box,#zePS4Panel .zdl-box,#zeDlShare .zdl-box{width:min(540px,100%);max-height:90dvh;overflow:auto;background:var(--bar,#071326);color:var(--tx,#fff);border:1px solid var(--bd,#294563);border-radius:20px;padding:17px;box-shadow:0 18px 55px #000a;direction:rtl}'
 +'#zeDlChoice .zdl-head,#zePS4Panel .zdl-head,#zeDlShare .zdl-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:7px}'
 +'#zeDlChoice .zdl-head b,#zePS4Panel .zdl-head b,#zeDlShare .zdl-head b{font-size:19px}'
 +'#zeDlChoice .zdl-sub,#zePS4Panel .zdl-sub,#zeDlShare .zdl-sub{color:var(--mu);font-size:13px;line-height:1.75;margin:4px 0 14px}'
 +'#zeDlChoice .zdl-close,#zePS4Panel .zdl-close,#zeDlShare .zdl-close{border:1px solid var(--bd);border-radius:10px;background:transparent;color:var(--tx);padding:7px 11px;font:inherit}'
 +'#zeDlChoice .zdl-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}'
 +'#zeDlChoice .zdl-option,#zePS4Panel .zdl-option,#zeDlShare .zdl-option{min-height:88px;text-align:start;padding:13px;border:1px solid var(--bd);border-radius:14px;background:var(--card);color:var(--tx);font:inherit;cursor:pointer;width:100%}'
 +'#zeDlChoice .zdl-option b{display:block;font-size:14px;margin-bottom:5px}#zeDlChoice .zdl-option small{display:block;color:var(--mu);font-size:11px;line-height:1.55}'
 +'#zePS4Panel label{display:block;font-size:12px;color:var(--mu);margin:9px 0 5px}#zePS4Panel input,#zePS4Panel select{box-sizing:border-box;width:100%;padding:12px;border:1px solid var(--bd);border-radius:11px;background:var(--bg);color:var(--tx);font:inherit}#zePS4Panel .zdl-row{display:grid;grid-template-columns:1fr 1fr;gap:9px}#zePS4Panel .zdl-primary{width:100%;margin-top:12px;padding:12px;border:0;border-radius:12px;background:var(--ac,#7c3aed);color:white;font:inherit;font-weight:800;cursor:pointer}#zePS4Panel .zdl-secondary{width:100%;margin-top:8px;padding:10px;border:1px solid var(--bd);border-radius:12px;background:transparent;color:var(--tx);font:inherit;cursor:pointer}#zePS4Panel .zdl-note{padding:10px;border-radius:11px;background:var(--bg);color:var(--mu);font-size:12px;line-height:1.7;margin-top:10px}#zePS4Panel .zdl-status{font-size:12px;line-height:1.7;margin-top:9px;min-height:18px;color:var(--mu)}#zePS4Panel .zdl-job{padding:12px;border:1px solid var(--bd);border-radius:13px;margin-top:10px;background:var(--card)}#zePS4Panel .zdl-job b{display:block;margin-bottom:5px}#zePS4Panel .zdl-job small{color:var(--mu)}#zePS4Panel .zdl-job button{margin:8px 5px 0 0;padding:7px 10px;border-radius:9px;border:1px solid var(--bd);background:transparent;color:var(--tx)}'
 +'@media(max-width:430px){#zeDlChoice .zdl-grid{grid-template-columns:1fr}#zeDlChoice .zdl-option{min-height:70px}}';document.head.appendChild(st);
 var d=document.createElement('div');d.id='zeDlChoice';d.innerHTML='<div class="zdl-box" role="dialog" aria-modal="true"><div class="zdl-head"><b>📦 ملفات اللعبة وروابط التحميل</b><button class="zdl-close" onclick="zeDlClose()">✕</button></div><div class="zdl-sub" id="zeDlGameMeta">اكتمل التحقق. اختر الملف الذي تريد تحميله.</div><div id="zeDlFiles" style="display:grid;gap:9px"></div><div class="zdl-sub" style="margin:12px 0 0">تظهر هنا الروابط المتوفرة لهذه اللعبة فقط.</div></div>';
 d.addEventListener('click',function(e){if(e.target===d)zeDlClose()});document.body.appendChild(d);
 var ps=document.createElement('div');ps.id='zePS4Panel';ps.innerHTML='<div class="zdl-box" role="dialog" aria-modal="true"><div class="zdl-head"><b>🎮 ربط جهاز PlayStation</b><button class="zdl-close" onclick="zePS4Close()">✕</button></div><div class="zdl-sub" id="zePS4Game">اختر الجهاز وأدخل عنوان IP الموجود في إعدادات الشبكة.</div><div class="zdl-row"><div><label>نوع الجهاز</label><select id="zePSType" onchange="zePSTypeChange()"><option value="PS4">PS4 – GoldHEN / RPI</option><option value="PS5">PS5 – مستقبل متوافق</option></select></div><div><label>عنوان IP للبلاي</label><input id="zePS4IP" inputmode="decimal" dir="ltr" placeholder="192.168.1.105"></div></div><label>البوابة الافتراضية (اختياري)</label><input id="zePS4GW" inputmode="decimal" dir="ltr" placeholder="192.168.1.1"><div class="zdl-row"><button class="zdl-secondary" onclick="zePS4Scan()">🔎 البحث عن أجهزة PlayStation بالشبكة</button><button class="zdl-secondary" onclick="zePS4Connect()">اختبار الاتصال</button></div><div class="zdl-status" id="zePS4Status">أدخل IP جهاز PlayStation. البحث التلقائي قد تمنعه قيود المتصفح والشبكة المحلية؛ لن نعرض جهازاً غير مكتشف فعلياً.</div><button class="zdl-primary" id="zePS4Send" onclick="zePS4Send()">إرسال اللعبة إلى PS4</button><div class="zdl-note">مهم: يجب أن يكون الهاتف والبلاي على نفس Wi‑Fi، وأن يكون تطبيق Remote Package Installer مفتوحاً على PS4 ويستمع على المنفذ 12800. لا تستخدم منفذ BinLoader 9090 لهذا الغرض.</div><div id="zePS4Queue"></div></div>';
 ps.addEventListener('click',function(e){if(e.target===ps)zePS4Close()});document.body.appendChild(ps);
 var sh=document.createElement('div');sh.id='zeDlShare';sh.innerHTML='<div class="zdl-box" role="dialog" aria-modal="true"><div class="zdl-head"><b>اختيار تطبيق التحميل الخارجي</b><button class="zdl-close" onclick="zeDlShareClose()">✕</button></div><div class="zdl-sub">اختر 1DM أو ADM أو أي تطبيق متوافق من قائمة المشاركة. إذا لم يظهر التطبيق، يمكنك نسخ الرابط وفتحه داخله يدوياً.</div><button class="zdl-option" onclick="zeDlShareAction(\'share\')">📤 فتح قائمة التطبيقات الخارجية</button><button class="zdl-option" onclick="zeDlShareAction(\'copy\')">📋 نسخ الرابط</button></div>';sh.addEventListener('click',function(e){if(e.target===sh)zeDlShareClose()});document.body.appendChild(sh)
}
function zeDlClose(){var e=document.getElementById('zeDlChoice');if(e)e.classList.remove('on')}
function zePS4Close(){var e=document.getElementById('zePS4Panel');if(e)e.classList.remove('on')}
function zeDlShareClose(){var e=document.getElementById('zeDlShare');if(e)e.classList.remove('on')}
function zeDlOpenShare(u){ZE_DL.url=u;var e=document.getElementById('zeDlShare');if(e)e.classList.add('on');else if(u&&navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(function(){toast('تم نسخ الرابط')},function(){window.prompt('انسخ الرابط',u)});else if(u)window.prompt('انسخ الرابط',u)}
function zeDlShareAction(a){var u=ZE_DL.url;if(!u)return;if(a==='share'&&navigator.share){navigator.share({title:'ZE ZERO',text:'رابط تحميل اللعبة',url:u}).catch(function(e){if(e&&e.name!=='AbortError')toast('تعذرت المشاركة')});return}if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(function(){toast('تم نسخ الرابط')},function(){window.prompt('انسخ الرابط',u)});else window.prompt('انسخ الرابط',u);zeDlShareClose()}
function zeDlAction(a){var k=ZE_DL.k,f=ZE_DL.f,o=ITEMS[k],u=ZE_DL.url;if(!o)return;if(!u){toast('لم يكتمل تجهيز رابط التحميل بعد');return}zeDlClose();if(a==='phone'){if(!cdHit){cdHit=true;hit(o.n)}window.location.href=u;return}if(a==='manager'){if(!cdHit){cdHit=true;hit(o.n)}zeDlOpenShare(u);return}if(a==='ps4'){if(!o.dp||o.dp==='#'){toast('لا يوجد رابط PKG مباشر لهذه اللعبة');return}ZE_DL.f='dp';ZE_DL.url='';dvOpen(k,'dp',function(pkgUrl){ZE_DL.url=pkgUrl;zePS4Open(k)})}}
function zeDlField(o){if(o&&o.u&&o.u!=='#')return 'u';var vs=gpVers(o||{});for(var i=0;i<vs.length;i++)if(vs[i].links&&vs[i].links.length)return vs[i].links[0].f;return o&&o.dp&&o.dp!=='#'?'dp':''}
function zeDlChoose(k,f){var o=ITEMS[k];if(f==='dp'&&o&&!o.dp)f=zeDlField(o);var loc=o&&dvLocal(o,f);if(!o||!loc||loc==='#'){toast(lang==='ar'?'لا يوجد رابط بعد':'No link yet');return false}ZE_DL.k=k;ZE_DL.f=f;ZE_DL.url='';ZE_DL.links={};dvOpen(k,f,function(u,all){ZE_DL.url=u||'';ZE_DL.links=all&&typeof all==='object'?all:{};if(!ZE_DL.links[f]&&u)ZE_DL.links[f]=u;zeDlBuild();var d=document.getElementById('zeDlChoice');document.getElementById('zeDlGameMeta').textContent=(lang==='ar'?o.a:o.n)+' · '+(o.c||'')+(o.fm?' · '+o.fm:'')+(o.s?' · '+o.s:'');zeDlRenderFiles(k,f);d.classList.add('on')});return false}
function zeDlLabel(o,f){var L=lang==='ar',m=/^L(\d+)$/.exec(f),v=/^V(\d+)_(\d+)$/.exec(f);if(f==='u')return L?'اللعبة الأساسية':'Main game';if(f==='dp')return L?'ملف اللعبة PKG':'Game PKG';if(f==='up')return L?'التحديث':'Update';if(f==='tr')return L?'التعريب':'Arabic patch';if(f==='ad')return L?'الإضافات (DLC)':'Add-ons (DLC)';if(f==='ad2')return L?'ملف إضافي':'Additional file';if(f==='sv')return L?'ملف الحفظ':'Save file';if(f==='lc')return L?'ملف إضافي':'Extra file';if(m&&o.links&&o.links[+m[1]]&&o.links[+m[1]].t)return o.links[+m[1]].t;if(v&&o.versions&&o.versions[+v[1]]&&o.versions[+v[1]].links&&o.versions[+v[1]].links[+v[2]])return o.versions[+v[1]].links[+v[2]].t||((L?'ملف النسخة ':'Version file ')+(Number(v[1])+1)+'.'+(Number(v[2])+1));return L?'ملف إضافي':'Additional file'}
function zeDlRenderFiles(k,selected){var o=ITEMS[k],box=document.getElementById('zeDlFiles'),all=ZE_DL.links||{},keys=Object.keys(all).filter(function(f){return /^[A-Za-z0-9_]{1,30}$/.test(f)&&dvReal(all[f])});var rank={u:0,dp:1,up:2,tr:3,ad:4,ad2:5,sv:6,lc:7};keys.sort(function(a,b){var ra=rank[a]===undefined?20:rank[a],rb=rank[b]===undefined?20:rank[b];if(ra!==rb)return ra-rb;var ma=/^(L|V)(\d+)(?:_(\d+))?$/.exec(a),mb=/^(L|V)(\d+)(?:_(\d+))?$/.exec(b);if(ma&&mb){if(ma[1]!==mb[1])return ma[1]==='L'?-1:1;return Number(ma[2])-Number(mb[2])||Number(ma[3]||0)-Number(mb[3]||0)}return a.localeCompare(b)});if(!keys.length&&ZE_DL.url&&dvReal(ZE_DL.url)){all[selected]=ZE_DL.url;keys=[selected]}if(!keys.length){box.innerHTML='<div class="zdl-sub">'+(lang==='ar'?'لم يتم العثور على روابط متاحة لهذه اللعبة.':'No available files were returned for this game.')+'</div>';return}var h='<div style="font-size:12px;color:var(--mu);margin-bottom:2px">'+(lang==='ar'?'عدد الملفات المتاحة: ':'Available files: ')+keys.length+'</div>';keys.forEach(function(f){var label=esc(zeDlLabel(o,f)),key=f.replace(/[^A-Za-z0-9_]/g,'');h+='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:11px;border:1px solid var(--bd);border-radius:13px;background:var(--card)"><div style="min-width:120px;flex:1"><b style="display:block;font-size:14px">'+label+'</b><small style="color:var(--mu)">'+esc(f)+'</small></div><div style="display:flex;gap:7px;flex-wrap:wrap"><button class="btn" style="padding:7px 11px" onclick="zeDlFileAction(\''+key+'\',\'phone\')">'+(lang==='ar'?'⬇ تحميل':'⬇ Download')+'</button><button class="btn g" style="padding:7px 10px" onclick="zeDlFileAction(\''+key+'\',\'manager\')">'+(lang==='ar'?'↗ تطبيق تحميل':'↗ Manager')+'</button>'+(f==='dp'?'<button class="btn g" style="padding:7px 10px" onclick="zeDlFileAction(\'dp\',\'ps4\')">🎮 PS4</button>':'')+'</div></div>'});box.innerHTML=h}
function zeDlFileAction(f,action){var o=ITEMS[ZE_DL.k],u=ZE_DL.links&&ZE_DL.links[f];if(!o||!dvReal(u)){toast(lang==='ar'?'هذا الملف غير متاح حالياً':'This file is not available');return}ZE_DL.f=f;ZE_DL.url=u;if(action==='phone'){if(!cdHit){cdHit=true;hit(o.n)}window.location.href=u;return}if(action==='manager'){zeDlOpenShare(u);return}if(action==='ps4'){zeDlClose();zePS4Open(ZE_DL.k)}}
function zeDlStart(k,kind){var o=ITEMS[k],f=zeDlField(o);if(!o||!f)return toast('لا يوجد رابط تحميل لهذه اللعبة');return zeDlChoose(k,f)}
function zePS4Open(k){ZE_DL.k=k;zeDlBuild();var o=ITEMS[k],p=document.getElementById('zePS4Panel');document.getElementById('zePS4Game').textContent=(lang==='ar'?o.a:o.n)+' — PS4 · PKG'+(o.s?' · '+o.s:'');try{document.getElementById('zePS4IP').value=localStorage.getItem('zip')||'';document.getElementById('zePS4GW').value=localStorage.getItem('zegw')||''}catch(e){}document.getElementById('zePS4Status').textContent='أدخل IP البلاي ثم اختبر الاتصال.';document.getElementById('zePSType').value='PS4';zePSTypeChange();p.classList.add('on')}
function zePSTypeChange(){var t=document.getElementById('zePSType').value,b=document.getElementById('zePS4Send');b.disabled=t==='PS5';b.style.opacity=t==='PS5'?'.5':'1';b.textContent=t==='PS5'?'دعم PS5 يحتاج مستقبل متوافق':'إرسال اللعبة إلى PS4';if(t==='PS5')document.getElementById('zePS4Status').textContent='لم نتحقق بعد من واجهة استقبال PS5 متوافقة مع موقع ZE ZERO؛ لن نعرض اتصالاً وهمياً.'}
function zePS4IPValue(){return (document.getElementById('zePS4IP').value||'').trim()}
function zePS4Scan(){document.getElementById('zePS4Status').textContent='المتصفح لا يسمح بمسح شبكة Wi‑Fi كاملة أو اكتشاف أجهزة LAN بشكل موثوق. افتح إعدادات PS4 ← الشبكة ← عرض حالة الاتصال، وانسخ عنوان IP إلى الحقل.'}
function zePS4Connect(){var ip=zePS4IPValue(),st=document.getElementById('zePS4Status'),o=ITEMS[ZE_DL.k];if(!/^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/.test(ip)){st.textContent='اكتب عنوان IP صحيح مثل 192.168.1.105';return}try{localStorage.setItem('zip',ip);localStorage.setItem('zegw',(document.getElementById('zePS4GW').value||'').trim())}catch(e){}st.textContent='جاري اختبار خدمة Remote Package Installer على '+ip+':12800 ...';fetch('http://'+ip+':12800/api/v2/system',{method:'GET',mode:'cors',cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(j){st.textContent='تم الاتصال بخدمة استقبال PS4: '+((j.data&&j.data.name)||'Remote Package Installer')+' ✅'}).catch(function(){var id=o&&o.cn;if(id&&/^(CUSA|PPSA)\d{5}$/i.test(id)){fetch('http://'+ip+':12800/api/is_exists',{method:'POST',mode:'cors',headers:{'Content-Type':'application/json'},body:JSON.stringify({title_id:id})}).then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(){st.textContent='استجاب مستقبل RPI القديم لطلب الاختبار ✅'}).catch(function(){st.textContent='لم نستطع تأكيد الاتصال. تأكد أن RPI مفتوح والمنفذ 12800 والجهازان على نفس Wi‑Fi. قد يمنع Safari طلب HTTP المحلي من صفحة HTTPS.'})}else st.textContent='لم نستطع تأكيد الاتصال من المتصفح. تأكد أن RPI مفتوح والمنفذ 12800 والجهازان على نفس Wi‑Fi. قد يمنع Safari طلب HTTP المحلي من صفحة HTTPS.'})}
function zePS4Send(){var k=ZE_DL.k,o=ITEMS[k],ip=zePS4IPValue(),st=document.getElementById('zePS4Status');if(!o||!o.dp)return;if(!/^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/.test(ip)){st.textContent='اكتب عنوان IP صحيح أولاً';return}try{localStorage.setItem('zip',ip)}catch(e){}if(!ZE_DL.url){st.textContent='انتهت صلاحية رابط التحميل. أغلق النافذة وابدأ من جديد.';return}st.textContent='جاري إرسال طلب التثبيت إلى PS4...';zePS4Submit(ip,ZE_DL.url,o)}
function zePS4Submit(ip,u,o){var st=document.getElementById('zePS4Status');st.textContent='جاري إرسال طلب التثبيت إلى PS4...';var body={type:'direct',packages:[u]};fetch('http://'+ip+':12800/api/install',{method:'POST',mode:'cors',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.text().then(function(t){if(!r.ok)throw new Error('HTTP '+r.status);return t})}).then(function(t){var j;try{j=JSON.parse(t)}catch(e){j={raw:t}};if(j.status==='fail')throw new Error(j.error||'رفض جهاز PS4 الطلب');var task=j.task_id||j.taskId||null;st.textContent='الجهاز استلم طلب اللعبة. جاري جلب حالة النقل الفعلية...';zePS4QueueAdd(o.n,'تم قبول الطلب من PS4',task);if(task)zePS4Watch(ip,task,o.n);else{var q=document.getElementById('zePS4Queue');q.innerHTML+='<div class="zdl-note">استلم الجهاز الطلب، لكن لم يرجع رقم مهمة لمتابعة النسبة والسرعة.</div>'}}).catch(function(){st.textContent='تعذّر إرسال الطلب مباشرة من هذا المتصفح (قد تكون قيود HTTPS/الشبكة المحلية). لم نعرض نجاحاً وهمياً. انسخ رابط PKG وافتحه من أداة استقبال متوافقة على نفس الشبكة، أو جرّب الموقع من متصفح/جهاز يسمح باتصال LAN.';ZE_DL.url=u;var q=document.getElementById('zePS4Queue');q.innerHTML='<div class="zdl-job"><b>'+esc(o.n)+'</b><small>بانتظار الإرسال — لم يتم تأكيد الاتصال</small><button onclick="zeDlOpenShare(ZE_DL.url)">مشاركة رابط PKG</button><button onclick="zePS4CopyUrl()">نسخ الرابط</button></div>'})}
function zeFmtBytes(n){n=Number(n)||0;if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';if(n<1073741824)return (n/1048576).toFixed(1)+' MB';return (n/1073741824).toFixed(2)+' GB'}
function zeFmtTime(n){n=Math.max(0,Number(n)||0);var h=Math.floor(n/3600),m=Math.floor(n%3600/60),z=Math.floor(n%60);return (h?h+':':'')+(h?String(m).padStart(2,'0'):m)+':'+String(z).padStart(2,'0')}
function zePS4Watch(ip,task,name){clearInterval(ZE_DL.poll);var prev=0,prevAt=Date.now();function poll(){fetch('http://'+ip+':12800/api/get_task_progress',{method:'POST',mode:'cors',headers:{'Content-Type':'application/json'},body:JSON.stringify({task_id:Number(task)})}).then(function(r){return r.text()}).then(function(t){var j;try{j=JSON.parse(t.replace(/:\s*(0x[0-9a-f]+)/ig,function(_,v){return ': '+parseInt(v,16)}))}catch(e){return}var d=j.data||j.progress||j;var done=Number(d.transferred_total!=null?d.transferred_total:d.transferred),total=Number(d.length_total!=null?d.length_total:d.length),pct=total>0?Math.max(0,Math.min(100,done/total*100)):null,now=Date.now(),speed=prev&&now>prevAt?Math.max(0,(done-prev)/((now-prevAt)/1000)):0;prev=done;prevAt=now;var rem=Number(d.rest_sec_total!=null?d.rest_sec_total:d.rest_sec)||0,phase='جارٍ التحميل';if(Number(d.preparing_percent)>0&&Number(d.preparing_percent)<100)phase='جاري تجهيز الحزمة';if(Number(d.local_copy_percent)>0)phase='جاري تثبيت الحزمة';var q=document.getElementById('zePS4Queue');if(!q)return;var p=pct==null?'بانتظار بيانات النسبة':pct.toFixed(1)+'%';q.innerHTML='<div class="zdl-job"><b>'+esc(name)+'</b><small>'+phase+' · المهمة #'+esc(String(task))+'</small>'+(pct==null?'':'<div style="height:9px;border-radius:9px;background:var(--bg);overflow:hidden;margin:10px 0"><div style="height:100%;width:'+pct+'%;background:var(--ac,#7c3aed)"></div></div>')+'<div class="zdl-status">التقدم: '+p+' · المنقول: '+(total>0?zeFmtBytes(done)+' / '+zeFmtBytes(total):zeFmtBytes(done))+'<br>السرعة: '+(speed?zeFmtBytes(speed)+'/s':'—')+' · المتبقي: '+(rem?zeFmtTime(rem):'—')+'</div><button onclick="zePS4TaskAction(\''+ip+'\','+task+',\'pause\')">إيقاف مؤقت</button><button onclick="zePS4TaskAction(\''+ip+'\','+task+',\'resume\')">استئناف</button><button onclick="zePS4TaskAction(\''+ip+'\','+task+',\'stop\')">إلغاء</button></div>';if(pct===100){clearInterval(ZE_DL.poll);q.querySelector('.zdl-status').innerHTML+=' <b>اكتمل النقل حسب بيانات PS4.</b>'}}).catch(function(){/* المتصفح قد يمنع طلب LAN أثناء استمرار النقل */})}poll();ZE_DL.poll=setInterval(poll,3000)}
function zePS4TaskAction(ip,task,action){var ep=action==='pause'?'pause_task':action==='resume'?'resume_task':'stop_task';fetch('http://'+ip+':12800/api/'+ep,{method:'POST',mode:'cors',headers:{'Content-Type':'application/json'},body:JSON.stringify({task_id:Number(task)})}).then(function(r){if(!r.ok)throw 0;toast(action==='pause'?'تم طلب الإيقاف المؤقت':action==='resume'?'تم طلب الاستئناف':'تم طلب الإلغاء')}).catch(function(){toast('تعذر تنفيذ الأمر من المتصفح؛ قد تمنع قيود الشبكة المحلية الطلب')})}
function zePS4CopyUrl(){var u=ZE_DL.url;if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(function(){toast('تم نسخ رابط PKG')},function(){window.prompt('انسخ رابط PKG',u)});else window.prompt('انسخ رابط PKG',u)}
function zePS4QueueAdd(name,status,task){var q=document.getElementById('zePS4Queue');q.innerHTML='<div class="zdl-job"><b>'+esc(name)+'</b><small>'+esc(status)+(task?' · Task #'+esc(String(task)):'')+'</small><div class="zdl-status">ننتظر بيانات التقدم الفعلية من جهاز PS4؛ لن نعرض نسبة أو سرعة تقديرية.</div></div>'}
var zeOldShowDet=showDet;showDet=function(k){zeOldShowDet(k);try{zeDlBuild();var box=document.getElementById('dbox'),o=ITEMS[k];if(!box||!o)return;var old=box.querySelector('#gpGo');if(old)old.style.display='none';var ip=box.querySelector('#ps4ip');if(ip&&ip.parentNode)ip.parentNode.style.display='none';var panel=document.createElement('section');panel.id='zeInlineChoices';panel.style.cssText='margin:12px 0;padding:14px;border:1px solid var(--bd);border-radius:16px;background:var(--card)';panel.innerHTML='<div style="font-weight:800;font-size:16px;margin-bottom:5px">تحميل اللعبة</div><div style="font-size:12px;color:var(--mu);margin-bottom:11px">'+esc((o.c||'')+' · '+(o.fm||'PKG')+' · '+(o.s||''))+'</div><button class="btn" style="width:100%" onclick="zeDlChoose('+k+',zeDlField(ITEMS['+k+']))">⬇️ اختيار طريقة التحميل</button>';var cover=box.querySelector('.dcv');if(cover&&cover.parentNode)cover.parentNode.insertBefore(panel,cover.nextSibling);else box.insertBefore(panel,box.firstChild)}catch(e){}};
var zeOldCd=cd;cd=function(k,f){return zeDlChoose(k,f)};
function zeCloseAll(){zeDlClose();zePS4Close();zeDlShareClose()}
document.addEventListener('keydown',function(e){if(e.key==='Escape')zeCloseAll()});
function dvHasSent(o){return /:"@"/.test(JSON.stringify(o||{}))}
function dvMerge(o,m){
 var p=JSON.parse(JSON.stringify(o));
 DVF.forEach(function(f){if(p[f]===DVSENT&&dvReal(m[f]))p[f]=m[f]});
 (p.links||[]).forEach(function(l,i){if(l&&l.u===DVSENT&&dvReal(m['L'+i]))l.u=m['L'+i]});
 (p.versions||[]).forEach(function(v,i){(v.links||[]).forEach(function(l,j){if(l&&l.u===DVSENT&&dvReal(m['V'+i+'_'+j]))l.u=m['V'+i+'_'+j]})});
 return p}
function dvSplit(o){
 var p=JSON.parse(JSON.stringify(o)),m={};
 DVF.forEach(function(f){if(dvReal(p[f])){m[f]=p[f];p[f]=DVSENT}});
 (p.links||[]).forEach(function(l,i){if(l&&dvReal(l.u)){m['L'+i]=l.u;l.u=DVSENT}});
 (p.versions||[]).forEach(function(v,i){(v.links||[]).forEach(function(l,j){if(l&&dvReal(l.u)){m['V'+i+'_'+j]=l.u;l.u=DVSENT}})});
 delete p._id;
 return {p:p,m:m}}
function dvStaffLinks(o){
 return sbTok().then(function(t){return fetch(SB_URL+'/rest/v1/game_links?select=links&item_id=eq.'+o._id,{headers:sbH(t)})}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(rows){return (rows&&rows[0]&&rows[0].links)||{}})}
function dvPersist(o,id,hp){
 if(!DV.protect)return fetch(SB_URL+'/rest/v1/items'+(id?'?id=eq.'+id:''),{method:id?'PATCH':'POST',headers:hp,body:JSON.stringify({data:o})});
 var s=dvSplit(o),h=Object.assign({},hp);delete h.Prefer;
 return fetch(SB_URL+'/rest/v1/rpc/save_game',{method:'POST',headers:h,body:JSON.stringify({p_id:id||null,p_data:s.p,p_links:Object.keys(s.m).length?s.m:null})}).then(function(r){
  if(!r.ok)return r;
  return r.json().then(function(n){return {ok:true,json:function(){return Promise.resolve(id?[]:[{id:n}])}}})})}
var _ei=editItem;
editItem=function(k){
 if(!isStaff())return toast(NOPERM);
 var o=ITEMS[k];
 if(!o)return;
 if((!dvHasSent(o)&&!o.pwh)||!SB_URL||!o._id){_ei(k);veLoad(o);return}
 VEL=1;toast('جاري تحميل الروابط المحمية...');
 Promise.all([dvHasSent(o)?dvStaffLinks(o):Promise.resolve(null),(o.pwh&&!o.pw)?zeLivePw(o):Promise.resolve(null)]).then(function(r){
  var mo=r[0]?dvMerge(o,r[0]):Object.assign({},o);
  if(r[1]){mo.pw=r[1];o.pw=r[1]}delete mo.pwh;
  if(dvHasSent(mo))throw 0;
  var keep=ITEMS[k];ITEMS[k]=mo;
  try{_ei(k)}finally{ITEMS[k]=keep}
  veLoad(mo);VEL=0}).catch(function(){VEL=0;toast('تعذر تحميل الروابط المحمية، لم يُفتح التعديل حتى لا تضيع الروابط')})};
var _ai=archiveItem;
archiveItem=function(k){
 var o=ITEMS[k];
 if(o&&o.pwh&&!o.pw&&SB_URL&&isAdmin()){zeLivePw(o).then(function(v){o.pw=v;_ai(k)}).catch(function(){toast('تعذر تحميل كلمة سر الأرشيف؛ لم يتغير شيء حتى لا تضيع')});return}
 return _ai(k)};
var _rf=resetForm;
resetForm=function(){_rf();VE={versions:[],sections:[]};VEL=0;veDraw()};
function veLoad(o){
 VE={versions:JSON.parse(JSON.stringify(o.versions||[])),sections:JSON.parse(JSON.stringify(o.sections||[]))};
 VE.versions.forEach(function(v){if(!v.links)v.links=[]});
 veDraw()}
function veI(h,id,ph,val,ev,dir){return '<input '+(id||'')+' placeholder="'+ph+'" value="'+esc(val||'')+'" oninput="'+ev+'"'+(dir?' dir="ltr"':'')+'>'}
function veB(t,fn,cls){return '<button class="btn '+(cls||'g')+'" type="button" style="padding:4px 10px;min-width:0" onclick="'+fn+'">'+t+'</button>'}
function veDraw(){
 var bx=$('vsBox');if(!bx)return;
 var h='<div style="font-weight:800;margin-top:6px">📦 النسخ (أي عدد) — لكل نسخة رقمها ومنطقتها وحجمها وروابطها</div>'
  +'<div style="font-size:12px;color:var(--mu)">كل نسخة مستقلة تماماً: رقمها ومنطقتها وإصدارها وحجمها وروابطها الخاصة. في صفحة الزائر تظهر كل نسخة داخل خانة قابلة للفتح والإغلاق، ولا تختلط روابط النسخ ببعضها.</div>';
 VE.versions.forEach(function(v,i){
  h+='<div class="ve-c" style="border:1px solid var(--bd);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px"><div class="r2" style="align-items:center"><b>📦 نسخة '+(i+1)+' · '+((v.links||[]).length)+' رابط</b><span style="display:flex;gap:4px">'+veB('↑','veMv('+i+',-1)')+veB('↓','veMv('+i+',1)')+'<button class="btn g" type="button" style="padding:4px 10px;min-width:0" onclick="arm(this,function(){veDel('+i+')})">حذف</button></span></div>'
  +veI(0,'','اسم النسخة (مثال: النسخة الأمريكية)',v.label,'veF('+i+',\'label\',this.value)')
  +'<div class="r2">'+veI(0,'','رقم النسخة CUSA / PPSA / Title ID',v.cn,'veF('+i+',\'cn\',this.value)',1)+veI(0,'','المنطقة',v.rg,'veF('+i+',\'rg\',this.value)')+'</div>'
  +'<div class="r2">'+veI(0,'','إصدار اللعبة v1.05',v.gv,'veF('+i+',\'gv\',this.value)',1)+veI(0,'','الحجم',v.s,'veF('+i+',\'s\',this.value)')+'</div>'
  +'<div class="r2">'+veI(0,'','الصيغة PKG / FPKG',v.fm,'veF('+i+',\'fm\',this.value)',1)+veI(0,'','اللغة',v.lang,'veF('+i+',\'lang\',this.value)')+'</div>'
  +veI(0,'','متطلبات التشغيل',v.rq,'veF('+i+',\'rq\',this.value)');
  (v.links||[]).forEach(function(l,j){
   h+='<div class="r2 ve-l" style="align-items:center">'+veI(0,'','اسم الرابط',l.t,'veLF('+i+','+j+',\'t\',this.value)')+veI(0,'','https://...',l.u,'veLF('+i+','+j+',\'u\',this.value)',1)+'<span style="display:flex;gap:4px">'+veB('↑','veLMv('+i+','+j+',-1)')+veB('↓','veLMv('+i+','+j+',1)')+veB('✕','veLDel('+i+','+j+')')+'</span></div>'});
  h+=veB('+ رابط لهذه النسخة','veAddL('+i+')')+'</div>'});
 h+='<div class="r2" style="flex-wrap:wrap">'+veB('+ نسخة جديدة','veAddV()','')+veB('تحويل بيانات النسخة الحالية إلى نسخة','veFromLegacy()')+'</div>';
 h+='<div style="font-weight:800;margin-top:8px">🧩 أقسام الصفحة (نصوص / صور / فيديو، أي عدد)</div>';
 VE.sections.forEach(function(s,i){
  var ty=s.type=='image'?'صورة':s.type=='video'?'فيديو':'نص';
  h+='<div class="ve-s" style="border:1px solid var(--bd);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px"><div class="r2" style="align-items:center"><b>'+ty+'</b><span style="display:flex;gap:4px">'+veB('↑','veSMv('+i+',-1)')+veB('↓','veSMv('+i+',1)')+'<button class="btn g" type="button" style="padding:4px 10px;min-width:0" onclick="arm(this,function(){veSDel('+i+')})">حذف</button></span></div>'
  +veI(0,'','عنوان القسم (اختياري)',s.title,'veSF('+i+',\'title\',this.value)')
  +(s.type=='text'?'<textarea rows="4" placeholder="النص" oninput="veSF('+i+',\'v\',this.value)">'+esc(s.v||'')+'</textarea>':veI(0,'',s.type=='image'?'رابط الصورة https://...':'رابط الفيديو (يوتيوب أو ملف) https://...',s.v,'veSF('+i+',\'v\',this.value)',1))+'</div>'});
 h+='<div class="r2" style="flex-wrap:wrap">'+veB('+ نص','veAddS(\'text\')')+veB('+ صورة','veAddS(\'image\')')+veB('+ فيديو','veAddS(\'video\')')+'</div>';
 bx.innerHTML=h}
function veMove(a,i,d){var j=i+d;if(j<0||j>=a.length)return false;var t=a[i];a[i]=a[j];a[j]=t;return true}
function veF(i,f,v){if(VE.versions[i])VE.versions[i][f]=v}
function veLF(i,j,f,v){var l=VE.versions[i]&&VE.versions[i].links[j];if(l)l[f]=v}
function veMv(i,d){if(veMove(VE.versions,i,d))veDraw()}
function veDel(i){VE.versions.splice(i,1);veDraw()}
function veAddV(){VE.versions.push({label:'',cn:'',rg:'',gv:'',s:'',fm:'',lang:'',rq:'',links:[]});veDraw()}
function veAddL(i){if(VE.versions[i]){VE.versions[i].links.push({t:'',u:''});veDraw()}}
function veLMv(i,j,d){if(veMove(VE.versions[i].links,j,d))veDraw()}
function veLDel(i,j){VE.versions[i].links.splice(j,1);veDraw()}
function veSF(i,f,v){if(VE.sections[i])VE.sections[i][f]=v}
function veSMv(i,d){if(veMove(VE.sections,i,d))veDraw()}
function veSDel(i){VE.sections.splice(i,1);veDraw()}
function veAddS(t){VE.sections.push({type:t,title:'',v:''});veDraw()}
function veFromLegacy(){
 var lks=getLinks();if(lks===null)return toast('كل رابط لازم يبدأ بـ https://');
 var u=$('fu').value.trim(),a=[];
 if(u)a.push({t:'',u:u});lks.forEach(function(l){a.push(l)});
 VE.versions.push({label:'',cn:$('fcn').value.trim(),rg:$('frg').value.trim(),gv:$('fgv').value.trim(),s:$('fs').value.trim(),fm:$('ffm').value.trim(),lang:'',rq:$('frq').value.trim(),links:a});
 veDraw();toast('تمت إضافة النسخة، عدّل عليها ما تريد')}
function veGet(){
 if(VEL){toast('انتظر تحميل الروابط ثم اضغط حفظ');return null}
 var vs=[],ss=[],bad=false;
 VE.versions.forEach(function(v){
  var ls=[];
  (v.links||[]).forEach(function(l){
   var t=(l.t||'').trim(),u=(l.u||'').trim();
   if(!t&&!u)return;
   if(!dvReal(u)){bad=true;return}
   ls.push({t:t,u:u})});
  var c={label:(v.label||'').trim(),cn:(v.cn||'').trim(),rg:(v.rg||'').trim(),gv:(v.gv||'').trim(),s:(v.s||'').trim(),fm:(v.fm||'').trim(),lang:(v.lang||'').trim(),rq:(v.rq||'').trim(),links:ls};
  if(c.label||c.cn||c.rg||c.gv||c.s||c.fm||c.lang||c.rq||ls.length)vs.push(c)});
 VE.sections.forEach(function(s){
  var t=(s.title||'').trim(),v=(s.v||'').trim();
  if(!v&&!t)return;
  if(s.type!='text'&&!dvReal(v)){if(v)bad=true;return}
  if(!v)return;
  ss.push({type:s.type,title:t,v:v})});
 if(bad){toast('كل رابط في النسخ والأقسام لازم يبدأ بـ https://');return null}
 return {versions:vs,sections:ss}}
veDraw();


var ZN_L={ar:['الرئيسية','الأقسام','المفضلة','الأكثر تحميلاً','اتصل بنا','بحث'],en:['Home','Categories','Favorites','Top downloads','Contact','Search']};
/* Is a platform enabled in site_categories? Used so the home never shows a section/button of a disabled category.
   Before the categories load (or if the request failed) only the platforms that are enabled by default are assumed. */
function zeCatOn(id){
 if(CAT_ROWS&&CAT_ROWS.length)return CAT_ROWS.some(function(x){return x&&x.slug===id&&x.is_active===true});
 return ['ps5','ps4','ps3','emu','app','theme'].indexOf(id)>-1}
function zeCatOf(i){var cat=TABS.filter(function(x){return x.id==i.c})[0]||CAT_ROWS.filter(function(x){return x.slug==i.c})[0]||{ar:i.c,en:i.c};return cat[lang]||cat.ar||cat.en}
/* Language badges — taken only from real item data: l=ar, l=en, and an existing translation link (tr). */
function zeLgList(i){var a=lang=='ar',r=[];
 if(i&&i.l==='ar')r.push(['ar',a?'معربة':'Arabized']);
 if(i&&i.l==='en')r.push(['en',a?'إنكليزية':'English']);
 if(i&&i.tr&&i.tr!=='#')r.push(['tr',a?'مترجمة':'Translated']);
 return r}
function zeLg(i,x){var l=zeLgList(i);
 return l.length?'<div class="lgb'+(x?' lgb-x':'')+'">'+l.map(function(b){return '<span class="lg lg-'+b[0]+'">'+b[1]+'</span>'}).join('')+'</div>':''}
/* Top platform strip: built ONLY from the site_categories rows loaded from Supabase (CAT_ROWS), active ones only,
   never from the static TABS list. Until the rows are loaded (or if loading fails) only "all" is shown. */
function zeStripItems(){
 var all=(TABS||[]).filter(function(x){return x.id=='all'})[0]||{id:'all',ar:'الكل',en:'All'};
 var rows=(CAT_ROWS||[]).filter(function(x){return x&&x.is_active===true&&x.slug&&['all','fav','new','recent','theme'].indexOf(x.slug)<0})
  .map(function(x){return {id:x.slug,ar:x.name_ar||x.slug,en:x.name_en||x.name_ar||x.slug}});
 return [all].concat(rows)}
/* Chips shown inside the home page (under the hero, like the reference): Arabic games + the ACTIVE platforms only. */
function zeChipsHtml(){var a=lang=='ar';
 var items=zeStripItems().filter(function(x){return x.id!='all'});
 return items.map(function(x){return '<button type="button" class="ze-chip" data-id="'+x.id+'" onclick="setTab(\''+x.id+'\')">'+esc(x[lang]||x.ar)+'</button>'}).join('')
  +'<button type="button" class="ze-chip ze-chip-ar" onclick="homeBrowse(\'def\',\'ar\')">'+(a?'المعربة':'Arabic')+'</button>'}
function zeCard(i,k,t){
 var c=COL[i.c]||['#17314b','#0b1728'],nm=esc(lang=='ar'?i.a:i.n);
 if(t==null)t=zeCatOf(i);
 var yr=i.yr?'<span class="yr"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v3M17 2v3M3 9h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'+esc(i.yr)+'</span>':'';
 var pg=plgImgs(i)||'<svg class="pgi" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12a4 4 0 0 1 4 4v2a3 3 0 0 1-5.500 1.600L15.500 14h-7l-1 1.600A3 3 0 0 1 2 14v-2a4 4 0 0 1 4-4z" fill="currentColor"/></svg>';
 var dl=+(counts[ckey(i.n)]||0),dlPill=dl>0?'<span class="dl-count">⬇ '+dl.toLocaleString(lang=='ar'?'ar':'en')+'</span>':'';
 var hasImg=typeof i.img==='string'&&i.img.trim()!=='';
 var thumbSrc=hasImg?zeThumbOf(i.img):'';
 var coverImg=hasImg?'<img class="cover-art" src="'+esc(thumbSrc||i.img)+'"'+(thumbSrc?' data-zt="'+esc(i.img)+'"':'')+' alt="'+nm+'" loading="'+(k<2?'eager':'lazy')+'" decoding="async"'+(k===0?' fetchpriority="high"':'')+' onerror="'+(thumbSrc?'zeThumbFail':'zeImgFail')+'(this)" onload="zeImgOk(this)">':'';
 return '<div class="card"><div class="cover'+(hasImg?'':' cover-no-image')+'" onclick="gpGo('+k+')" style="cursor:pointer;background:linear-gradient(135deg,'+c[0]+','+c[1]+')">'+coverImg+cnt(i)+zeLg(i)+'<span class="ze-cplat">'+esc(t)+'</span><button class="fav'+(favs[i.n]?' on':'')+'" onclick="event.stopPropagation();fav(\''+encodeURIComponent(i.n).replace(/'/g,'%27')+'\')">'+(favs[i.n]?'♥':'♡')+'</button><strong class="cover-fallback"'+(hasImg?' style="display:none"':'')+'>'+nm+'</strong></div><div class="info"><a class="nm" href="'+gpUrl(k)+'" onclick="return gpGo('+k+')">'+nm+'</a><div class="pills">'+yr+'<span class="pl">'+pg+esc(t)+'</span>'+dlPill+'</div></div></div>'}
function znScroll(id){var e=document.getElementById(id);if(e)e.scrollIntoView({behavior:'smooth',block:'start'})}
function znReset(){gpLeave();if(location.hash&&location.hash!='#')location.hash='';q='';var s=$('q');if(s)s.value='';sub='all';genreFilter='all'}
function znHome(){znReset();srt=SRT[0].id;HOME_VIEW=true;tab='all';render();window.scrollTo({top:0,behavior:'smooth'})}
function znCats(){znReset();HOME_VIEW=false;setTab('all');setTimeout(function(){znScroll('tabs')},60)}
function znFav(){znReset();setTab('fav');setTimeout(function(){znScroll('main')},60)}
function znTop(){znReset();HOME_VIEW=false;srt='dl';tab='all';render();setTimeout(function(){znScroll('main')},60)}
function znContact(){if(curPg()=='contact'){window.scrollTo({top:0,behavior:'smooth'});return}location.hash='contact'}
function znSearch(){var s=$('q');window.scrollTo({top:0,behavior:'smooth'});if(s){setTimeout(function(){s.focus()},120)}}
function znUI(){
 var L=ZN_L[lang]||ZN_L.ar,ids=['zn-home','zn-cats','zn-fav','zn-top','zn-contact','zn-search'];
 ids.forEach(function(id,n){var a=document.getElementById(id);if(a){var s=a.querySelector('.zl');if(s)s.textContent=L[n]}var m=document.getElementById('m'+id.slice(1));if(m){var t=m.querySelector('.zl');if(t)t.textContent=L[n]}});
 var pg=curPg(),on={home:!pg&&tab=='all'&&srt!='dl'&&!q&&!gpPathSlug(),fav:!pg&&tab=='fav',top:!pg&&srt=='dl'&&tab=='all',contact:pg=='contact'};
 Object.keys(on).forEach(function(k){['zn-','mn-'].forEach(function(p){var e=document.getElementById(p+k);if(e){e.classList.toggle('on',!!on[k]);if(on[k])e.setAttribute('aria-current','page');else e.removeAttribute('aria-current')}})})}
function zeTtl(){
 var t=$('ttl');if(!t)return;
 if(tab=='all'){t.textContent=srt=='dl'?(lang=='ar'?'الأكثر تحميلاً':'Top downloads'):(lang=='ar'?'أحدث الألعاب':'Latest games')}
 else if(tab=='fav'){t.textContent=lang=='ar'?'المفضلة':'Favorites'}
}
function zeTop(){
 var old=document.getElementById('topSec');if(old)old.remove();
 var home=HOME_VIEW&&tab=='all'&&!q&&genreFilter=='all'&&sub=='all'&&srt!='dl'&&!curPg();
 if(!home)return;
 var list=[];
 ITEMS.forEach(function(i,k){if(i&&!i.archived&&(counts[ckey(i.n)]||0)>0)list.push({i:i,k:k,n:counts[ckey(i.n)]||0})});
 list.sort(function(a,b){return b.n-a.n});list=list.slice(0,5);
 if(!list.length)return;
 var sec=document.createElement('section');sec.id='topSec';sec.className='home-sec';
 sec.innerHTML='<div class="sec-head"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#zi-flame"/></svg>'+(lang=='ar'?'الأكثر تحميلاً':'Top downloads')+'</h3><button type="button" class="va" onclick="znTop()">'+(lang=='ar'?'عرض الكل':'View all')+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div><div class="grid">'+list.map(function(x){return zeCard(x.i,x.k)}).join('')+'</div>';
 var pgr=$('pager');if(pgr&&pgr.parentNode)pgr.parentNode.insertBefore(sec,pgr.nextSibling)
}
var _rn2=render;
render=function(){var r=_rn2.apply(this,arguments);try{znUI();zeTtl();zeTop()}catch(e){console.error(e)}return r};
window.addEventListener('hashchange',function(){try{znUI()}catch(e){}});
try{znUI()}catch(e){}
function plgSrc(p){var u=p&&p.logo_url;if(!u)return '';return p.updated_at?u+(u.indexOf('?')<0?'?':'&')+'v='+encodeURIComponent(p.updated_at):u}
var PLG_T=0;
function plgRefresh(){if(!SB_URL)return;PLG_T=Date.now();try{plgLoad()}catch(e){}try{loadCategories()}catch(e){}}
setInterval(function(){if(!document.hidden)plgRefresh()},300000);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-PLG_T>60000)plgRefresh()});
function plvMsg(h){var o=$('plvOut');if(o)o.innerHTML=h}
function plgVisitorCheck(){
 if(!SB_URL)return plvMsg('يلزم ربط Supabase');
 plvMsg('جاري الفحص كزائر (بدون تسجيل دخول)...');
 fetch(SB_URL+'/rest/v1/platform_logos?select=slug,name,logo_url,is_active,updated_at&order=sort_order.asc',{headers:sbH(),cache:'no-store'}).then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(rows){
  rows=Array.isArray(rows)?rows:[];
  var mine=(PLG.rows||[]).filter(function(x){return plgUrl(x.logo_url)}),seen={};
  rows.forEach(function(x){seen[x.slug]=x});
  var jobs=rows.filter(function(x){return plgUrl(x.logo_url)}).map(function(x){
   return fetch(plgSrc(x),{cache:'no-store'}).then(function(r){return {x:x,ok:r.ok&&/^image\//.test(r.headers.get('content-type')||''),st:r.status}}).catch(function(){return {x:x,ok:false,st:0}})});
  Promise.all(jobs).then(function(res){
   var h='',bad=0;
   res.forEach(function(r){var nm=esc(r.x.name||r.x.slug);if(r.ok)h+='<div>✅ '+nm+': يظهر للزوار</div>';else{bad++;h+='<div style="color:#f87171">❌ '+nm+': الصورة غير متاحة للزوار (HTTP '+r.st+')</div>'}});
   mine.forEach(function(m){if(!seen[m.slug]){bad++;h+='<div style="color:#f59e0b">⚠️ '+esc(m.name||m.slug)+': تراه أنت فقط، الزائر لا يستلمه (الشعار مخفي أو سياسة الجدول)</div>'}});
   if(!h)h='لا توجد شعارات محفوظة بعد.';
   plvMsg(h+(bad?'':'<div style="margin-top:6px;color:#a78bfa">كل الشعارات تظهر للزوار بدون تسجيل دخول ✔</div>'))})
 }).catch(function(s){plvMsg('<span style="color:#f87171">'+(s==404||s==406?'جدول platform_logos غير موجود: شغّل platform_logos.sql':s==401||s==403?'الزائر ممنوع من قراءة الجدول (سياسة RLS): شغّل platform_logos.sql':'تعذر الفحص ('+esc(String(s))+')')+'</span>')})}

/* ===== حذف اللعبة (أدمن فقط) ===== */
function zeDel(k){
 if(!isAdmin())return toast(NOPERM);
 var o=ITEMS[k];if(!o)return;
 var nm=o.a||o.n||'';
 if(!confirm('🗑️ حذف اللعبة نهائياً؟\n\n«'+nm+'»\n\nستُحذف من قاعدة البيانات ومن الموقع والبحث والأقسام ولا يمكن التراجع.\nللإخفاء المؤقت استخدم «أرشفة» بدل الحذف.'))return;
 if(!SB_URL){ITEMS.splice(k,1);if(editing==k)resetForm();persist();toast('تم حذف اللعبة');return}
 var id=o._id;if(!id)return toast('تعذر تحديد اللعبة');
 var tk='';
 guard('admin').then(sbTok).then(function(tok){
  tk=tok;
  return fetch(SB_URL+'/rest/v1/rpc/delete_game',{method:'POST',headers:sbH(tok),body:JSON.stringify({p_id:id})}).then(function(r){
   if(r.ok)return 1;
   if(r.status==404)return zeDelLegacy(id,tok);
   return r.text().then(function(t){throw /perm/i.test(t)?'perm':'fail'})
  })
 }).then(function(){
  if(editing==k)resetForm();
  sbLoad();toast('تم حذف اللعبة')
 }).catch(function(e){
  if(e==='perm')return toast(NOPERM);
  if(e!=='no'&&e!=='exp')toast('فشل الحذف')
 })
}
function zeDelLegacy(id,tok){
 var h=sbH(tok);h.Prefer='return=representation';
 return fetch(SB_URL+'/rest/v1/items?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:h}).then(function(r){
  if(!r.ok)throw 'fail';return r.json()
 }).then(function(rows){
  if(!rows||!rows.length)throw 'perm';
  return fetch(SB_URL+'/rest/v1/game_links?item_id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:sbH(tok)}).catch(function(){}).then(function(){return 1})
 })
}

/* ===== تخصيص مظهر الموقع (يُحفظ في site_settings المفتاح site_theme) ===== */
var THM={cur:null,dirty:false,t:0};
var THM_KEYS=['bg','card','text','btn','cardBorder','frame','icon','glow'];
var THM_LBL={bg:'خلفية الموقع',card:'خلفية البطاقات',text:'النصوص والعناوين',btn:'الأزرار',cardBorder:'حدود البطاقات',frame:'إطارات الألعاب',icon:'ألوان الأيقونات',glow:'تأثيرات التوهج'};
function thmHex(v){return typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v)?v.toLowerCase():''}
function thmRgb(h){return [parseInt(h.substr(1,2),16),parseInt(h.substr(3,2),16),parseInt(h.substr(5,2),16)]}
function thmFromRgb(r,g,b){return '#'+[r,g,b].map(function(v){v=Math.max(0,Math.min(255,Math.round(v)));return (v<16?'0':'')+v.toString(16)}).join('')}
function thmA(h,a){var c=thmRgb(h);return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'}
function thmLum(h){var c=thmRgb(h).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*c[0]+.7152*c[1]+.0722*c[2]}
function thmCr(a,b){var x=thmLum(a),y=thmLum(b);if(x<y){var t=x;x=y;y=t}return (x+.05)/(y+.05)}
function thmOn(bg,pref){if(pref&&thmCr(pref,bg)>=4.5)return pref;return thmLum(bg)>.4?'#111111':'#ffffff'}
function thmToHsl(h){var c=thmRgb(h).map(function(v){return v/255}),mx=Math.max(c[0],c[1],c[2]),mn=Math.min(c[0],c[1],c[2]),l=(mx+mn)/2,d=mx-mn,s=0,hh=0;
 if(d){s=l>.5?d/(2-mx-mn):d/(mx+mn);hh=mx==c[0]?(c[1]-c[2])/d+(c[1]<c[2]?6:0):mx==c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4;hh*=60}
 return [hh,s*100,l*100]}
function thmHsl(h,s,l){h=((h%360)+360)%360;s=Math.max(0,Math.min(100,s))/100;l=Math.max(0,Math.min(100,l))/100;
 var a=s*Math.min(l,1-l),f=function(n){var k=(n+h/30)%12;return l-a*Math.max(-1,Math.min(k-3,9-k,1))};
 return thmFromRgb(f(0)*255,f(8)*255,f(4)*255)}
function thmDerive(p){var x=thmToHsl(p),H=x[0],S=Math.max(35,Math.min(x[1],90));
 return {bg:thmHsl(H,Math.min(S,60),5),card:thmHsl(H,Math.min(S,50),10),text:thmHsl(H,60,96),btn:thmHsl(H,S,Math.min(Math.max(x[2],38),52)),cardBorder:thmHsl(H,S*.8,38),frame:p,icon:thmHsl(H,S,Math.max(x[2],62)),glow:p}}
var THM_PRE={
 purple:{bg:'#090620',card:'#110b2e',text:'#f4f0ff',btn:'#7c3aed',cardBorder:'#5b3fc0',frame:'#a855f7',icon:'#a855f7',glow:'#a855f7'},
 black:{bg:'#000000',card:'#0c0c0c',text:'#ffffff',btn:'#e5e5e5',cardBorder:'#3a3a3a',frame:'#ffffff',icon:'#f5f5f5',glow:'#ffffff'},
 white:{bg:'#f6f6fb',card:'#ffffff',text:'#14141f',btn:'#2b2b3d',cardBorder:'#d4d4e2',frame:'#8b8ba7',icon:'#2b2b3d',glow:'#8b8ba7'}
};
function thmPreset(n){if(n=='red')return thmDerive('#ef4444');return Object.assign({},THM_PRE[n]||THM_PRE.purple)}
function thmClean(v){
 if(!v||typeof v!=='object'||v.reset||!v.c||typeof v.c!=='object')return null;
 var c={};for(var i=0;i<THM_KEYS.length;i++){var h=thmHex(v.c[THM_KEYS[i]]);if(!h)return null;c[THM_KEYS[i]]=h}
 return {p:/^(purple|red|black|white|custom|image)$/.test(v.p)?v.p:'custom',c:c,m:v.m=='static'?'static':'neon',g:v.g!==false,f:!!v.f}
}
function thmCss(t,w){
 var c=t.c,F=t.f?c.btn:c.frame,G=c.glow,on=t.g!==false,neon=on&&t.m!='static';
 var tb=thmOn(c.bg,c.text),tc=thmOn(c.card,c.text),ob=thmOn(c.btn,'#ffffff');
 var gl=function(a,px){return on?'0 0 '+px+'px '+thmA(G,a):'none'};
 var dsh=on?'drop-shadow(0 0 6px '+thmA(G,.65)+')':'none';
 var lt=thmLum(c.bg)>.4,pre=(lt?'html:root':'html:root:not([data-theme=light])')+(w||''),P=pre+' body ';
 var r=[
  pre+'{--bg:'+c.bg+';--bar:'+c.card+';--card:'+c.card+';--bd:'+c.cardBorder+';--tx:'+tb+';--mu:'+thmA(tb,.68)+';--ac:'+c.btn+'}',
  pre+','+P+'{background:'+c.bg+'!important;color:'+tb+'}',
  P+'#tg,'+P+'#toast{background:'+c.card+'!important;color:'+tc+'!important;border-color:'+c.cardBorder+'!important}',
  P+'.head h2:before{background:'+c.icon+'!important}',
  P+'.top{background:'+c.bg+'!important;border-bottom:1px solid '+thmA(c.cardBorder,.7)+'!important;box-shadow:0 6px 22px rgba(0,0,0,.3)!important}',
  P+'.zn a,'+P+'.zn button{color:'+tb+'!important}',
  P+'.zn a:hover,'+P+'.zn button:hover{background:'+thmA(c.btn,.2)+'!important;box-shadow:0 0 0 1px '+thmA(F,.5)+','+gl(.35,16)+'!important}',
  P+'.zn .on{background:'+thmA(c.btn,.24)+'!important;box-shadow:inset 0 -2px 0 '+c.btn+'!important;color:'+tb+'!important}',
  P+'.zn svg,'+P+'.sbox svg,'+P+'#mobileNav button svg,'+P+'#zn-top svg,'+P+'#mn-top svg,'+P+'#zn-fav svg,'+P+'#mn-fav svg{color:'+c.icon+'!important;filter:'+dsh+'!important}',
  P+'.sec-head h3 svg{color:'+c.icon+'!important;filter:'+dsh+'!important}',
  P+'#mobileNav{background:'+c.card+'!important;border-color:'+thmA(c.cardBorder,.8)+'!important;box-shadow:'+(on?'0 10px 30px '+thmA(G,.25):'0 8px 24px rgba(0,0,0,.4)')+'!important}',
  P+'#mobileNav button{color:'+tc+'!important}',
  P+'.top .search,'+P+'.top>.sbox>.search{background:'+c.card+'!important;border-color:'+c.cardBorder+'!important;color:'+tc+'!important}',
  P+'.top .search::placeholder{color:'+thmA(tc,.6)+'!important}',
  P+'.top .search:focus{border-color:'+F+'!important;box-shadow:'+(on?'0 0 0 3px '+thmA(G,.28):'none')+'!important}',
  P+'.top>.gear,'+P+'.top>#accb,'+P+'.top>#thm,'+P+'.top>#lang,'+P+'.top>#myc{background:'+c.card+'!important;border-color:'+c.cardBorder+'!important;color:'+tc+'!important}',
  P+'.top>.logo b{color:'+tb+'!important}',
  P+'.tab{background:'+c.card+'!important;border-color:'+c.cardBorder+'!important;color:'+tc+'!important}',
  P+'.tab.on{background:'+c.btn+'!important;color:'+ob+'!important;border-color:'+F+'!important;box-shadow:'+gl(.5,22)+'!important}',
  P+'.fl{background:'+c.card+'!important;border-color:'+c.cardBorder+'!important}',
  P+'.fl select{background:'+c.bg+'!important;color:'+tb+'!important;border-color:'+c.cardBorder+'!important}',
  P+'.head h2,'+P+'.head h2#ttl,'+P+'.sec-head h3{background:none!important;-webkit-text-fill-color:'+tb+'!important;color:'+tb+'!important}',
  P+'.sec-head .va,'+P+'.zero-hero .hero-cta,'+P+'.btn:not(.g):not(.d){background:'+c.btn+'!important;color:'+ob+'!important;border-color:'+F+'!important}',
  P+'.card{background:'+c.card+'!important;border:1.5px solid '+F+'!important;box-shadow:'+(neon?'0 0 0 1px '+thmA(F,.3)+',0 0 18px '+thmA(G,.45)+',0 10px 24px rgba(0,0,0,.4)':'0 8px 20px rgba(0,0,0,.35)')+'!important}',
  P+'.card:hover{border-color:'+F+'!important;box-shadow:'+(on?'0 0 0 1px '+thmA(F,.55)+',0 0 30px '+thmA(G,.75)+',0 16px 32px rgba(0,0,0,.5)':'0 14px 30px rgba(0,0,0,.45)')+'!important}',
  P+'.card .info{background:linear-gradient(180deg,transparent 0,'+thmA(c.card,.92)+' 48%,'+c.card+' 100%)!important}',
  P+'.card .info .nm{color:'+tc+'!important;text-shadow:none!important}',
  P+'.card .pills .pl,'+P+'.card .pills .yr{color:'+tc+'!important;background:'+thmA(F,.16)+'!important;border-color:'+thmA(F,.5)+'!important}',
  P+'.card .pills svg,'+P+'.card .pills img.plg{color:'+c.icon+'!important}',
  P+'#foot{border-top-color:'+thmA(c.cardBorder,.6)+'!important}'
 ];
 return r.join('\n');
}
function thmApply(t){
 var el=document.getElementById('zeThm');
 if(!t){if(el)el.remove();return}
 if(!el){el=document.createElement('style');el.id='zeThm'}
 el.textContent=thmCss(t);
 document.head.appendChild(el);
 var my=document.getElementById('zeMy');if(my)document.head.appendChild(my);
}
function thmLoad(force){
 if(!SB_URL)return;
 zePublic().then(function(j){return j?(j.theme==null?[]:[{value:j.theme}]):fetch(SB_URL+'/rest/v1/site_settings?select=value&key=eq.site_theme',{headers:sbH(),cache:'no-store'}).then(function(r){return r.ok?r.json():[]})}).then(function(rows){
  if(THM.dirty&&!force)return;
  var t=thmClean(rows&&rows[0]&&rows[0].value);
  THM.cur=t;THM.saved=t?JSON.stringify(t):'';
  thmApply(t);thmFill()
 }).catch(function(){})
}
function thmMsg(t,bad){var m=$('thmMsg');if(!m)return;m.style.display=t?'block':'none';m.textContent=t||'';m.style.color=bad?'#ff6b6b':'var(--g,#a855f7)'}
function thmFill(){
 if(!$('thmBox'))return;
 var t=THM.cur||{p:'purple',c:thmPreset('purple'),m:'neon',g:true,f:false};
 THM_KEYS.forEach(function(k){var e=$('thm_'+k);if(e)e.value=t.c[k]});
 $('thmMode').value=t.m;$('thmGlow').checked=t.g!==false;$('thmFollow').checked=!!t.f;
 $('thmBase').value=thmHex(t.c.frame)||'#a855f7'
}
function thmEnsure(){if(!THM.cur)THM.cur={p:'purple',c:thmPreset('purple'),m:'neon',g:true,f:false};return THM.cur}
function thmChanged(){THM.dirty=true;thmApply(THM.cur);thmMsg('معاينة مباشرة — لم تُحفظ بعد. اضغط «حفظ التغييرات» لتظهر للزوار.')}
function thmPick(n){
 if(!isAdmin())return toast(NOPERM);
 var t=thmEnsure();t.p=n;t.c=thmPreset(n);t.f=false;thmFill();thmChanged()
}
function thmBase(v){
 if(!isAdmin())return toast(NOPERM);
 v=thmHex(v);if(!v)return;
 var t=thmEnsure();t.p='custom';t.c=thmDerive(v);thmFill();thmChanged()
}
function thmField(k,v){ if(!isAdmin())return toast(NOPERM);
 v=thmHex(v);if(!v)return;
 var t=thmEnsure();t.c[k]=v;t.p='custom';thmChanged()
}
function thmOpt(){
 if(!isAdmin())return toast(NOPERM);
 var t=thmEnsure();t.m=$('thmMode').value=='static'?'static':'neon';t.g=$('thmGlow').checked;t.f=$('thmFollow').checked;thmChanged()
}
function thmErr(e){
 if(e.status==401||e.status==403)return 'ممنوع بسبب سياسة RLS على جدول site_settings (403): شغّل ملف site_settings.sql ثم أعد المحاولة';
 if(e.status==404||/42P01|does not exist|schema cache/i.test(e.detail||''))return 'جدول الإعدادات غير موجود: شغّل ملف site_settings.sql أولاً';
 return 'تعذر الحفظ ('+e.status+')'
}
function thmSave(){
 if(!isAdmin())return toast(NOPERM);
 var t=thmClean(THM.cur);if(!t)return thmMsg('اختر ألواناً أولاً',1);
 thmMsg('جاري الحفظ...');
 guard('admin').then(function(){return sbTok()}).then(function(tok){
  var h=sbH(tok);h.Prefer='resolution=merge-duplicates,return=minimal';
  return fetch(SB_URL+'/rest/v1/site_settings?on_conflict=key',{method:'POST',headers:h,body:JSON.stringify({key:'site_theme',value:t,updated_at:new Date().toISOString()})})
 }).then(function(r){
  if(!r.ok)return r.text().then(function(x){throw {status:r.status,detail:x}});
  THM.dirty=false;THM.saved=JSON.stringify(t);thmMsg('تم حفظ المظهر ✅ سيظهر لكل الزوار والأجهزة.');toast('تم الحفظ ✅')
 }).catch(function(e){
  if(e&&e.status)thmMsg(thmErr(e),1);
  else if(e!=='perm')thmMsg('تعذر الحفظ',1)
 })
}
function thmReset(){
 if(!isAdmin())return toast(NOPERM);
 if(!confirm('استعادة التصميم الافتراضي لكل الزوار؟'))return;
 thmMsg('جاري الاستعادة...');
 guard('admin').then(function(){return sbTok()}).then(function(tok){
  var h=sbH(tok);h.Prefer='resolution=merge-duplicates,return=minimal';
  return fetch(SB_URL+'/rest/v1/site_settings?on_conflict=key',{method:'POST',headers:h,body:JSON.stringify({key:'site_theme',value:{reset:true},updated_at:new Date().toISOString()})})
 }).then(function(r){
  if(!r.ok)return r.text().then(function(x){throw {status:r.status,detail:x}});
  THM.cur=null;THM.dirty=false;THM.saved='';thmApply(null);thmFill();thmMsg('تمت استعادة التصميم الافتراضي ✅');toast('تمت الاستعادة ✅')
 }).catch(function(e){
  if(e&&e.status)thmMsg(thmErr(e),1);else if(e!=='perm')thmMsg('تعذر الحفظ',1)
 })
}
function thmExtract(px){
 var bins={},i,n=0,lsum=0;
 for(i=0;i<px.length;i+=4){
  if(px[i+3]<200)continue;
  var h=thmFromRgb(px[i],px[i+1],px[i+2]),x=thmToHsl(h);n++;lsum+=x[2];
  var w=(x[1]/100)*(1-Math.abs(x[2]/50-1));
  if(w<.08)continue;
  var b=Math.floor(x[0]/20)%18;
  if(!bins[b])bins[b]={w:0,r:0,g:0,b:0,c:0};
  var q=bins[b];q.w+=w;q.r+=px[i]*w;q.g+=px[i+1]*w;q.b+=px[i+2]*w;q.c+=w
 }
 var arr=Object.keys(bins).map(function(k){var q=bins[k];return {k:+k,w:q.w,h:thmFromRgb(q.r/q.c,q.g/q.c,q.b/q.c)}}).sort(function(a,b){return b.w-a.w});
 if(!arr.length)return null;
 var fix=function(h){var x=thmToHsl(h);return thmHsl(x[0],Math.max(x[1],60),Math.min(Math.max(x[2],50),62))};
 var p=fix(arr[0].h),sec=p;
 for(i=1;i<arr.length;i++){var d=Math.abs(arr[i].k-arr[0].k);d=Math.min(d,18-d);if(d>=2&&arr[i].w>arr[0].w*.25){sec=fix(arr[i].h);break}}
 return {primary:p,second:sec}
}
function thmImage(inp){
 if(!isAdmin())return toast(NOPERM);
 var f=inp.files&&inp.files[0];inp.value='';
 if(!f)return;
 if(!/^image\//.test(f.type))return thmMsg('اختر ملف صورة',1);
 if(f.size>12000000)return thmMsg('الصورة كبيرة جداً',1);
 var u=URL.createObjectURL(f),im=new Image();
 im.onload=function(){
  try{
   var w=48,h=Math.max(1,Math.round(48*im.naturalHeight/Math.max(1,im.naturalWidth))),cv=document.createElement('canvas');cv.width=w;cv.height=h;
   var cx=cv.getContext('2d');cx.drawImage(im,0,0,w,h);
   var r=thmExtract(cx.getImageData(0,0,w,h).data);
   if(!r)return thmMsg('لم أجد ألواناً واضحة في الصورة',1);
   var t=thmEnsure();t.p='image';t.c=thmDerive(r.primary);t.c.frame=r.second;t.f=false;thmFill();thmChanged();
   thmMsg('استُخرجت الألوان: الأساسي '+r.primary+' والإطار '+r.second+' — معاينة مباشرة، لم تُحفظ بعد.')
  }catch(e){thmMsg('تعذر قراءة الصورة',1)}
  URL.revokeObjectURL(u)
 };
 im.onerror=function(){URL.revokeObjectURL(u);thmMsg('تعذر قراءة الصورة',1)};
 im.src=u
}
setTimeout(function(){thmLoad(false)},0);
setInterval(function(){if(!document.hidden)thmLoad(false)},300000);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-THM.t>60000){THM.t=Date.now();thmLoad(false)}});

/* ===== ألواني: تخصيص ألوان لكل زائر (localStorage فقط، لا كتابة على الخادم) ===== */
var MYC={k:'ze_my_theme',cur:null};
function myRead(){try{var v=localStorage.getItem(MYC.k);return v?thmClean(JSON.parse(v)):null}catch(e){return null}}
function myWrite(){try{if(MYC.cur)localStorage.setItem(MYC.k,JSON.stringify(MYC.cur));else localStorage.removeItem(MYC.k)}catch(e){}}
function myApply(){
 var el=document.getElementById('zeMy');
 if(!MYC.cur){if(el)el.remove();return}
 if(!el){el=document.createElement('style');el.id='zeMy'}
 el.textContent=thmCss(MYC.cur);
 document.head.appendChild(el);
}
function myBase(){
 if(MYC.cur)return MYC.cur;
 var b=THM.cur?JSON.parse(JSON.stringify(THM.cur)):{p:'purple',c:thmPreset('purple'),m:'neon',g:true,f:false};
 return b;
}
function myEnsure(){if(!MYC.cur)MYC.cur=myBase();return MYC.cur}
function myLbl(){}
function myMsg(t){var m=document.getElementById('myMsg');if(m)m.textContent=t||''}
function myFill(){
 var t=myBase();
 THM_KEYS.forEach(function(k){var e=document.getElementById('my_'+k);if(e)e.value=t.c[k]});
 var a=document.getElementById('myMode');if(a)a.value=t.m;
 a=document.getElementById('myGlow');if(a)a.checked=t.g!==false;
 a=document.getElementById('myFollow');if(a)a.checked=!!t.f;
 a=document.getElementById('myBase');if(a)a.value=thmHex(t.c.frame)||'#a855f7';
}
function myChanged(){myApply();myWrite();myMsg('تم الحفظ على جهازك فقط ✅')}
function myPick(n){var t=myEnsure();t.p=n;t.c=thmPreset(n);t.f=false;myFill();myChanged()}
function myBaseSet(v){v=thmHex(v);if(!v)return;var t=myEnsure();t.p='custom';t.c=thmDerive(v);myFill();myChanged()}
function myField(k,v){v=thmHex(v);if(!v||THM_KEYS.indexOf(k)<0)return;var t=myEnsure();t.c[k]=v;t.p='custom';myChanged()}
function myOpt(){
 var t=myEnsure();
 t.m=document.getElementById('myMode').value=='static'?'static':'neon';
 t.g=document.getElementById('myGlow').checked;
 t.f=document.getElementById('myFollow').checked;
 myChanged();
}
function myReset(){MYC.cur=null;myWrite();myApply();myFill();myMsg('تمت استعادة الألوان الافتراضية ✅')}
function myBuild(){
 if(document.getElementById('myPanel'))return;
 var st=document.createElement('style');st.id='myCss';
 st.textContent='#myPanel{display:none;position:fixed;z-index:400;left:50%;transform:translateX(-50%);bottom:0;width:min(460px,100vw);max-height:82vh;overflow:auto;box-sizing:border-box;background:#14103a;color:#f4f0ff;border:1px solid rgba(139,92,246,.65);border-radius:18px 18px 0 0;padding:14px 14px 18px;box-shadow:0 -10px 40px rgba(0,0,0,.55);direction:rtl;font-family:inherit}'
 +'#myPanel.on{display:block}'
 +'#myLaunch{position:fixed;z-index:390;inset-inline-start:16px;bottom:22px;border:1px solid rgba(139,92,246,.75);border-radius:999px;background:linear-gradient(135deg,#7c3aed,#4f46e5);color:#fff;padding:11px 16px;font:800 13px inherit;box-shadow:0 6px 24px rgba(79,70,229,.4);cursor:pointer}'
 +'#myLaunch:focus-visible{outline:3px solid #fff;outline-offset:3px}'
 +'@media(max-width:699px){#myLaunch{bottom:86px;inset-inline-start:12px;padding:10px 13px;font-size:12px}}'
 +'#myPanel .myh{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:17px;font-weight:800;margin-bottom:6px}'
 +'#myPanel .mys{font-size:12px;color:#b9aee6;margin-bottom:10px}'
 +'#myPanel .myp{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}'
 +'#myPanel .myr{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;margin:6px 0}'
 +'#myPanel button{font:inherit;cursor:pointer;border-radius:12px;border:1px solid rgba(139,92,246,.5);background:#1d1650;color:#f4f0ff;padding:8px 12px}'
 +'#myPanel button.myx{background:#7c3aed;border-color:#a855f7}'
 +'#myPanel button.myd{background:#7f1d1d;border-color:#ef4444;width:100%;margin-top:10px}'
 +'#myPanel input[type=color]{width:48px;height:32px;padding:0;border:0;background:none}'
 +'#myPanel select{width:100%;padding:8px;border-radius:10px;background:#0d0a28;color:#f4f0ff;border:1px solid rgba(139,92,246,.5);margin:6px 0}'
 +'#myMsg{font-size:12px;color:#c4b5fd;min-height:16px;margin-top:6px}'
 +'@media(min-width:700px){#myPanel{bottom:auto;top:92px;left:auto;right:24px;transform:none;border-radius:18px;max-height:calc(100vh - 120px)}}';
 document.head.appendChild(st);
 var rows=THM_KEYS.map(function(k){return '<label class="myr"><span>'+THM_LBL[k]+'</span><input type="color" id="my_'+k+'" oninput="myField(\''+k+'\',this.value)"></label>'}).join('');
 var pre=[['red','🔴 الأحمر'],['white','⚪ الأبيض'],['black','⚫ الأسود'],['purple','🟣 البنفسجي']].map(function(a){return '<button type="button" onclick="myPick(\''+a[0]+'\')">'+a[1]+'</button>'}).join('');
 var d=document.createElement('div');d.id='myPanel';d.setAttribute('role','dialog');d.setAttribute('aria-label','ألواني');
 d.innerHTML='<div class="myh"><span>🎨 ألواني</span><button type="button" onclick="myClose()" aria-label="إغلاق">✕</button></div>'
 +'<div class="mys">تتغير الألوان فوراً وتُحفظ على جهازك فقط، ولا تؤثر على بقية الزوار.</div>'
 +'<div class="myp">'+pre+'</div>'
 +'<label class="myr"><span>لون أساسي آخر (يبني بقية الألوان)</span><input type="color" id="myBase" onchange="myBaseSet(this.value)"></label>'
 +rows
 +'<select id="myMode" onchange="myOpt()"><option value="neon">إطارات نيون متوهجة</option><option value="static">إطارات فسفورية ثابتة (بدون وهج)</option></select>'
 +'<label class="myr"><span>تفعيل التوهج</span><input type="checkbox" id="myGlow" checked onchange="myOpt()"></label>'
 +'<label class="myr"><span>لون الإطار = لون الأزرار</span><input type="checkbox" id="myFollow" onchange="myOpt()"></label>'
 +'<button type="button" class="myd" onclick="myReset()">استعادة الألوان الافتراضية</button>'
 +'<div id="myMsg"></div>';
 document.body.appendChild(d);
}
function myOpen(){myBuild();myFill();myMsg('');document.getElementById('myPanel').classList.add('on')}
function myClose(){var p=document.getElementById('myPanel');if(p)p.classList.remove('on')}
document.addEventListener('keydown',function(e){if(e.key==='Escape')myClose()});
document.addEventListener('click',function(e){var p=document.getElementById('myPanel');if(!p||!p.classList.contains('on'))return;if(p.contains(e.target)||(e.target.closest&&e.target.closest('#myLaunch')))return;myClose()});
MYC.cur=myRead();myApply();
function zeEnsureColorButton(){
 myBuild();
 if(document.getElementById('myLaunch'))return;
 var b=document.createElement('button');b.type='button';b.id='myLaunch';b.textContent='🎨 ألواني';b.setAttribute('aria-label','تخصيص ألوان الموقع');b.title='اختر ألوان الموقع الخاصة بك';b.addEventListener('click',myOpen);document.body.appendChild(b);
}
document.addEventListener('DOMContentLoaded',zeEnsureColorButton);setTimeout(zeEnsureColorButton,0);
var _rmy=render;render=function(){var r=_rmy.apply(this,arguments);try{myLbl()}catch(e){}return r};
myLbl();

function footUI(){$('fnav').innerHTML=['home','about','privacy','contact','terms'].map(function(k){return k=='home'?'<a href="#home">'+PG[k][lang]+'</a>':'<a href="/'+k+'/" onclick="if(event.ctrlKey||event.metaKey||event.shiftKey)return true;location.hash=\''+k+'\';return false">'+PG[k][lang]+'</a>'}).join('')}
window.addEventListener('hashchange',function(){render();window.scrollTo(0,0);openFromHash()});
/* ===== Dynamic categories ===== */
function catHeaders(tok){var h={apikey:SB_KEY,'Content-Type':'application/json','Prefer':'return=representation'};if(tok)h.Authorization='Bearer '+tok;return h}
/* Public catalogue copy served by the CDN (data/public.json, built by scripts/build-public-data.mjs). Visitors read it instead of
   querying the database on every visit; staff sessions and ANY problem (missing, malformed, older than 48 h) fall back to the live queries. */
var ZP={p:null,t:0,MAX:48*3600*1000};
function zePublic(){
 if(!SB_URL||sess())return Promise.resolve(null);
 if(ZP.p&&Date.now()-ZP.t<45000)return ZP.p;
 ZP.t=Date.now();
 ZP.p=fetch('/data/public.json',{cache:'default'}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){
  var at=j&&Date.parse(j.at);
  if(!j||j.v!==1||!Array.isArray(j.items)||!j.items.length||!Array.isArray(j.categories)||!j.categories.length||!isFinite(at)||Date.now()-at>ZP.MAX)return null;
  if(Array.isArray(j.thumbs))zeThumbSet(j.thumbs);
  return j}).catch(function(){return null});
 return ZP.p}
function loadCategories(){if(!SB_URL)return;zePublic().then(function(j){return j&&j.categories||fetch(SB_URL+'/rest/v1/site_categories?select=slug,name_ar,name_en,color,sort_order,is_active&order=sort_order.asc',{headers:sbH(),cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json()})}).then(function(rows){CAT_ROWS=rows||[];TABS=BASE_TABS.concat(CAT_ROWS.filter(function(x){return x.is_active}).map(function(x){return {id:x.slug,ar:x.name_ar,en:x.name_en}}));if(!CAT_ROWS.some(function(x){return /^xbox/i.test(x.slug)})){var _xi=TABS.map(function(x){return x.id}).indexOf('x360');TABS.splice(_xi>-1?_xi:TABS.length,0,{id:'xbox',ar:'Xbox',en:'Xbox'})}CAT_ROWS.forEach(function(x){if(x.color)COL[x.slug]=[x.color,'#17112b']});refreshCategorySelect();render();if(isAdmin())drawCategoryList()}).catch(function(){/* Keep built-in tabs if category table has not been installed yet. */})}
function drawCategoryList(){var el=$('catList');if(!el||!isAdmin())return;el.innerHTML=CAT_ROWS.map(function(c){return '<div class="li"><span>'+esc(c.name_ar)+' · '+esc(c.slug)+(c.is_active?'':' · مؤرشف')+'</span><button class="btn g" onclick="editCategory(\''+esc(c.slug)+'\')">تعديل</button><button class="btn '+(c.is_active?'d':'g')+'" onclick="toggleCategory(\''+esc(c.slug)+'\','+(!c.is_active)+')">'+(c.is_active?'أرشفة':'استرجاع')+'</button></div>'}).join('')||'<small style="color:var(--mu)">شغّل كود إعداد الأقسام في Supabase أولاً</small>'}
function editCategory(id){if(!isAdmin())return toast(NOPERM);var c=CAT_ROWS.filter(function(x){return x.slug===id})[0];if(!c)return;$('catId').value=c.slug;$('catAr').value=c.name_ar;$('catEn').value=c.name_en;$('catOrder').value=c.sort_order||50}
function saveCategory(){if(!isAdmin())return toast(NOPERM);var id=$('catId').value.trim().toLowerCase(),ar=$('catAr').value.trim(),en=$('catEn').value.trim(),ord=parseInt($('catOrder').value,10)||50;if(!/^[a-z0-9_-]{2,32}$/.test(id)||['all','fav','new','top','recent'].indexOf(id)>-1||!ar||!en)return toast('اكتب معرّفاً صالحاً واسم القسم باللغتين');if(!SB_URL)return toast('يلزم ربط قاعدة البيانات');guard('admin').then(sbTok).then(function(tok){return fetch(SB_URL+'/rest/v1/site_categories?on_conflict=slug',{method:'POST',headers:Object.assign(catHeaders(tok),{'Prefer':'resolution=merge-duplicates,return=representation'}),body:JSON.stringify({slug:id,name_ar:ar,name_en:en,sort_order:ord,is_active:true})})}).then(function(r){if(!r.ok)return r.text().then(function(t){throw t});var _lg=catLgTake();$('catId').value=$('catAr').value=$('catEn').value='';catLgPvDraw();loadCategories();toast('تم حفظ القسم');catLgApply(id,ar,en,_lg)}).catch(function(e){if(e==='perm')return;toast('فشل حفظ القسم: '+String(e).slice(0,100))})}
function toggleCategory(id,active){if(!isAdmin())return toast(NOPERM);var c=CAT_ROWS.filter(function(x){return x.slug===id})[0];if(!c)return;guard('admin').then(sbTok).then(function(tok){return fetch(SB_URL+'/rest/v1/site_categories?slug=eq.'+encodeURIComponent(id),{method:'PATCH',headers:catHeaders(tok),body:JSON.stringify({is_active:active})})}).then(function(r){if(!r.ok)throw 0;loadCategories();toast(active?'تم استرجاع القسم':'تمت أرشفة القسم')}).catch(function(e){if(e!=='perm')toast('فشل تحديث القسم')})}
/* ===== Supabase ===== */
function d2b(u){var p=u.split(','),m=p[0].match(/:(.*?);/)[1],b=atob(p[1]),n=b.length,a=new Uint8Array(n);while(n--)a[n]=b.charCodeAt(n);return new Blob([a],{type:m})}
function sess(){try{var s=JSON.parse(localStorage.getItem('zsb')||'null');return s&&s.r?s:null}catch(e){return null}}
function setSess(d){try{if(d)localStorage.setItem('zsb',JSON.stringify({a:d.access_token,r:d.refresh_token,e:Date.now()+(d.expires_in||3600)*1000}));else{localStorage.removeItem('zsb');ROLE=''}}catch(e){}}
function sbH(t){var h={apikey:SB_KEY,'Content-Type':'application/json'};if(t)h.Authorization='Bearer '+t;return h}
function sbTok(){var s=sess();if(!s)return Promise.reject('no');if(s.e-Date.now()>60000)return Promise.resolve(s.a);return fetch(SB_URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:sbH(),body:JSON.stringify({refresh_token:s.r})}).then(function(r){if(!r.ok)throw 'exp';return r.json()}).then(function(d){setSess(d);return d.access_token}).catch(function(e){if(e==='exp'){setSess(null);try{applyAdm()}catch(x){}}throw e})}
var SB_ITEMS_CACHE='ze_items_cache_v1',SB_LOAD_SEQ=0;
function sbLoad(){
 if(!SB_URL)return;
 var seq=++SB_LOAD_SEQ;
 /* Show the last successful library snapshot immediately while Supabase refreshes. */
 try{
  var early=JSON.parse(localStorage.getItem(SB_ITEMS_CACHE)||'null');
  if(Array.isArray(early)&&early.length){
   var ready=early.filter(function(x){return x&&typeof x==='object'&&x.n});
   if(ready.length){ITEMS=ready;LOADING=false;render();if(isAdm())drawList();openFromHash()}
  }
 }catch(e){}
 function showCached(){
  if(seq!==SB_LOAD_SEQ)return;
  var cached=null;
  try{cached=JSON.parse(localStorage.getItem(SB_ITEMS_CACHE)||'null')}catch(e){}
  if(Array.isArray(cached)&&cached.length){
   ITEMS=cached.filter(function(x){return x&&typeof x==='object'&&x.n}).map(function(x){return x});
   LOADING=false;render();if(isAdm())drawList();openFromHash();
  }else{
   LOADING=false;render();
  }
  toast('تعذر الاتصال بقاعدة البيانات؛ '+(ITEMS.length?'تم عرض آخر نسخة محفوظة':'أعد المحاولة عند عودة الاتصال'));
 }
 function attempt(n){
  if(seq!==SB_LOAD_SEQ)return;
  var ctl=typeof AbortController!=='undefined'?new AbortController():null;
  var timer=ctl?setTimeout(function(){ctl.abort()},18000):null;
  (n===0?zePublic().then(function(j){return j&&j.items}):Promise.resolve(null)).then(function(snap){return snap||fetch(SB_URL+'/rest/v1/items?select=id,data&order=id.desc',{headers:sbH(),cache:'no-store',signal:ctl?ctl.signal:undefined}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})})
   .then(function(rows){
    if(seq!==SB_LOAD_SEQ)return;
    if(!Array.isArray(rows)||!rows.length)throw new Error('empty items response');
    var next=rows.map(function(x){var o=x&&x.data&&typeof x.data==='object'?x.data:{};o._id=x.id;return o}).filter(function(o){return o&&o.n});
    if(!next.length)throw new Error('invalid items response');
    ITEMS=next;
    try{localStorage.setItem(SB_ITEMS_CACHE,JSON.stringify(next))}catch(e){}
    LOADING=false;render();if(isAdm())drawList();openFromHash();
   })
   .catch(function(){
    if(timer)clearTimeout(timer);
    if(seq!==SB_LOAD_SEQ)return;
    if(n<2){setTimeout(function(){attempt(n+1)},n===0?900:1800);return}
    showCached();
   })
   .then(function(){if(timer)clearTimeout(timer)});
 }
 attempt(0);
}
function sbLogin(){var e=$('lem').value.trim(),p=$('pw').value;fetch(SB_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:sbH(),body:JSON.stringify({email:e,password:p})}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){setSess(d);return loadRole().then(function(r){if(!r){setSess(null);applyAdm();$('pw').value='';toast('هذا الحساب ليس أدمن ولا مشرفاً');return}$('pw').value='';applyAdm();openAdm()})}).catch(function(){toast('البريد أو كلمة السر غلط')})}
function sbErrText(t){try{var j=JSON.parse(t);return j.message||j.error_description||j.error||j.msg||t}catch(e){return t||'لا توجد تفاصيل من الخادم'}}
/* The CDN snapshot (data/public.json) does not carry archive passwords: an item with a password has pwh:1 and no pw.
   The password is fetched live, only for the game that is opened (visitor modal) or edited/archived (staff), so nothing is lost on save. */
function zeLivePw(o){
 if(!SB_URL||!o||!o._id)return Promise.reject(0);
 return fetch(SB_URL+'/rest/v1/items?select=data&id=eq.'+encodeURIComponent(o._id),{headers:sbH(),cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(rows){var v=rows&&rows[0]&&rows[0].data&&rows[0].data.pw;if(typeof v!=='string'||!v)throw 0;return v})}
function zeLoadPw(k){var o=ITEMS[k];if(!o)return;zeLivePw(o).then(function(v){o.pw=v;var i=document.getElementById('zePwIn');if(i&&curK===k)i.value=v}).catch(function(){var i=document.getElementById('zePwIn');if(i&&curK===k&&!i.value)i.closest('.r2').previousElementSibling.style.display='none',i.closest('.r2').style.display='none'})}
function sbSave(o,id){
 if(o&&o.pwh){if(!o.pw){toast('تعذر تحميل كلمة سر الأرشيف؛ لم يُحفظ شيء حتى لا تضيع. حدّث الصفحة وأعد المحاولة');return}delete o.pwh}
 var nm='';
 if(img&&!imgBlob)return toast('الصورة بعدها قيد التجهيز، انتظر لحظة ثم اضغط حفظ مرة ثانية');
 return guard('staff').then(function(r){
  if(r!=='admin'){var cur=ITEMS.filter(function(x){return id&&x._id===id})[0];if(!!o.archived!==!!(cur&&cur.archived)){toast(NOPERM);return Promise.reject('perm')}}
  return sbTok()}).then(function(tok){
  var p=Promise.resolve();
  function uploadExtra(blob,field){
   if(!blob)return Promise.resolve();
   var ct=blob.type||'image/png',ex=ct==='image/jpeg'?'.jpg':ct==='image/webp'?'.webp':'.png';
   var name='variants/'+Date.now()+'-'+Math.random().toString(36).slice(2,9)+ex,hx=sbH(tok);hx['Content-Type']=ct;hx['x-upsert']='false';
   return fetch(SB_URL+'/storage/v1/object/covers/'+name,{method:'POST',headers:hx,body:blob}).then(function(r){if(!r.ok)return r.text().then(function(t){throw {kind:'img',status:r.status,detail:sbErrText(t)}});o[field]=SB_URL+'/storage/v1/object/public/covers/'+name});
  }
  if(imgBlob){
   var ct=imgBlob.type||'image/jpeg',ex=ct==='image/png'?'.png':ct==='image/webp'?'.webp':'.jpg';
   nm=Date.now()+'-'+Math.random().toString(36).slice(2,8)+ex;
   var h=sbH(tok);h['Content-Type']=ct;h['x-upsert']='false';
   p=fetch(SB_URL+'/storage/v1/object/covers/'+nm,{method:'POST',headers:h,body:imgBlob}).then(function(r){
    if(!r.ok)return r.text().then(function(t){throw {kind:'img',status:r.status,detail:sbErrText(t)}});
    o.img=SB_URL+'/storage/v1/object/public/covers/'+nm;
   });
  }
  if(GFV.arabicBlob&&GFV.bilingualBlob&&GFV.originalBlob){
   p=p.then(function(){return uploadExtra(GFV.originalBlob,'img_original')})
    .then(function(){return uploadExtra(GFV.arabicBlob,'img_ar')})
    .then(function(){return uploadExtra(GFV.bilingualBlob,'img_bi')});
  }
  return p.then(function(){var hp=sbH(tok);if(!id)hp.Prefer='return=representation';return dvPersist(o,id,hp)})
   .then(function(r){if(!r.ok)return r.text().then(function(t){throw {kind:'db',status:r.status,detail:sbErrText(t)}});return id?[]:r.json().catch(function(){return []})})
   .then(function(rows){gfVReset();resetForm();sbLoad();toast('تم الحفظ في قاعدة البيانات ✅');lcAfterSave(id);if(!id&&!o.archived&&rows&&rows[0]&&rows[0].id)tgNotify(rows[0].id,o)});

 }).catch(function(e){
  if(e==='perm')return;
  if(e&&e.kind){var msg=(e.kind==='img'?'فشل رفع الصورة':'فشل حفظ بيانات اللعبة')+' ('+e.status+'): '+e.detail;toast(msg);console.error('ZERO Supabase save error:',e);return}
  toast(e==='exp'||e==='no'?'انتهت الجلسة أو لم يتم تسجيل الدخول؛ سجّل دخول الأدمن من جديد':'تعذر الاتصال بـ Supabase: '+String(e&&e.message||e||'خطأ غير معروف'));
  console.error('ZERO Supabase save error:',e);
  if(e==='exp'||e==='no'){setSess(null);applyAdm()}
 });
}
function tgNotify(id,o){
 try{
  var t=TABS.filter(function(x){return x.id==o.c})[0];
  sbTok().then(function(tok){
   var h=sbH(tok);
   return fetch(SB_URL+'/functions/v1/telegram-post',{method:'POST',headers:h,body:JSON.stringify({id:id,cat:t?t.ar:''})})
  }).then(function(r){return r.json().catch(function(){return {}})}).then(function(j){
   if(j&&j.status==='sent')toast('تم نشر اللعبة في Telegram ✅');
   else if(j&&j.status==='failed')toast('تم حفظ اللعبة لكن تعذر نشرها في Telegram');
  }).catch(function(){})
 }catch(e){}
}
function sbDel(id){if(!isAdmin())return toast(NOPERM);guard('admin').then(sbTok).then(function(tok){return fetch(SB_URL+'/rest/v1/items?id=eq.'+id,{method:'DELETE',headers:sbH(tok)})}).then(function(r){if(!r.ok)throw 0;resetForm();sbLoad();toast('تم الحذف')}).catch(function(e){if(e!=='perm')toast('فشل الحذف')})}
function sbMigrate(){if(!isAdmin())return toast(NOPERM);var seed=JSON.parse(ORIG).filter(function(o){return o&&o.n});if(!seed.length)return toast('لا توجد ملفات للنقل');guard('admin').then(sbTok).then(function(tok){var rows=[],ch=Promise.resolve();seed.forEach(function(o,i){ch=ch.then(function(){if(o.img&&o.img.indexOf('data:')==0){var nm=Date.now()+'-'+i+'.jpg',h=sbH(tok);h['Content-Type']='image/jpeg';return fetch(SB_URL+'/storage/v1/object/covers/'+nm,{method:'POST',headers:h,body:d2b(o.img)}).then(function(r){if(r.ok)o.img=SB_URL+'/storage/v1/object/public/covers/'+nm;else delete o.img})}}).then(function(){delete o._id;rows.push({data:o})})});return ch.then(function(){return fetch(SB_URL+'/rest/v1/items',{method:'POST',headers:sbH(tok),body:JSON.stringify(rows.reverse())})})}).then(function(r){if(!r.ok)throw 0;sbLoad();toast('تم نقل '+seed.length+' ملف ✅')}).catch(function(e){if(e!=='perm')toast('فشل النقل')})}
LOADING=!!SB_URL;if(SB_URL){ITEMS=[];sbLoad();loadCategories()}
function subUI(){var b=$('subbox'),a=lang=='ar';b.classList.toggle('on',!!FB_URL);$('subt').textContent=a?'اشترك ليوصلك كل جديد من الملفات':'Subscribe to get new files';$('sbtn').textContent=a?'اشترك':'Subscribe';$('sem').placeholder=a?'بريدك الإلكتروني':'Your email'}
function subscribe(){var e=$('sem').value.trim().toLowerCase(),a=lang=='ar';
 if(!FB_URL||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)||e.length>120)return toast(a?'اكتب بريد صحيح':'Enter a valid email');
 var k=e.replace(/[.$#\[\]\/]/g,',');
 fetch(FB_URL+'/subs/'+encodeURIComponent(k)+'.json',{method:'PUT',body:JSON.stringify({e:e,t:Date.now()})}).then(function(r){
  if(r.ok){fetch(FB_URL+'/subCount.json',{method:'PUT',body:JSON.stringify({'.sv':{increment:1}})}).catch(function(){});$('sem').value='';toast(a?'تم الاشتراك ✅':'Subscribed ✅')}
  else if(r.status==401||r.status==403)toast(a?'هذا البريد مشترك مسبقاً':'Already subscribed');
  else toast(a?'صار خطأ، حاول مرة ثانية':'Error, try again')}).catch(function(){toast(a?'صار خطأ، حاول مرة ثانية':'Error, try again')})}
function loadSubs(){var el=$('subn');if(!FB_URL){el.textContent='اربط Firebase أولاً';return}fetch(FB_URL+'/subCount.json').then(function(r){return r.json()}).then(function(n){el.textContent='👥 المشتركون: '+(n||0)}).catch(function(){el.textContent='تعذر الجلب'})}
loadCounts();loadStats();if(usSess())loadProf();
var STATS={},MY={},CMT=[],curK=-1,lastCm=0;
try{MY=JSON.parse(localStorage.getItem('zv')||'{}');Object.keys(MY).forEach(function(k){if(MY[k])delete MY[k].s})}catch(e){}
function saveMY(){try{localStorage.setItem('zv',JSON.stringify(MY))}catch(e){}}
function uid(){var u='';try{u=localStorage.getItem('zu')||''}catch(e){}if(!u){u=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():(Date.now()+'-'+Math.random().toString(36).slice(2,12));try{localStorage.setItem('zu',u)}catch(e){}}return u}
function cmName(){try{return localStorage.getItem('zcn')||''}catch(e){return ''}}
function rpc(fn,body,tk){return (tk?Promise.resolve(tk):utk()).then(function(tok){return fetch(SB_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:sbH(tok),body:JSON.stringify(body)})}).then(function(r){if(r.ok)return;return r.text().then(function(t){throw t||'err'})})}
function statsDone(cb){render();drawAdminStats();if(typeof curK!=='undefined'&&curK>=0&&$('soc'))socUI(curK);if(cb)cb()}
/* Like/dislike totals and download counters come from the CDN snapshot (data/public.json, refreshed every ~10 min); after the visitor's own vote the live table is asked once so the result is exact. */
function loadStats(cb,live){if(!SB_URL)return;if(!live){zePublic().then(function(j){var m=j&&j.stats,okS=!!m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).every(function(g){var a=m[g];return Array.isArray(a)&&a.length===2&&isFinite(a[0])&&isFinite(a[1])&&a[0]>=0&&a[1]>=0});if(okS){STATS={};Object.keys(m).forEach(function(g){STATS[g]={l:+m[g][0],d:+m[g][1]}});statsDone(cb)}else loadStatsLive(cb)});return}loadStatsLive(cb)}
function loadStatsLive(cb){if(!SB_URL)return;fetch(SB_URL+'/rest/v1/game_stats?select=game,likes,dislikes',{headers:sbH()}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(rows){STATS={};rows.forEach(function(x){STATS[x.game]={l:+x.likes,d:+x.dislikes}});render();drawAdminStats();if(typeof curK!=='undefined'&&curK>=0&&$('soc'))socUI(curK);if(cb)cb()}).catch(function(){})}
function react(k,v){var o=ITEMS[k],a=lang=='ar',m=MY[o.n]=MY[o.n]||{};if(m.r==v)v=0;rpc('rate_game',{p_game:o.n,p_uid:uid(),p_stars:null,p_reaction:v}).then(function(){m.r=v;saveMY();loadStats(function(){socUI(k)},true);socUI(k)}).catch(function(){toast(a?'تعذر الحفظ':'Could not save')})}
var cmRequest=0,cmLoading=false,cmError='';
function loadComments(k){
 var o=ITEMS[k],request=++cmRequest;if(!o)return;CMT=[];cmLoading=true;cmError='';drawCm();
 fetch(SB_URL+'/rest/v1/comments?select=id,name,body,avatar,created_at&game=eq.'+encodeURIComponent(o.n)+'&order=id.desc&limit=50',{headers:sbH()})
 .then(function(r){if(!r.ok)return r.text().then(function(t){throw new Error('HTTP '+r.status+': '+sbErrText(t))});return r.json()})
 .then(function(rows){if(request!==cmRequest||k!==curK)return;CMT=Array.isArray(rows)?rows:[];cmLoading=false;drawCm()})
 .catch(function(e){if(request!==cmRequest||k!==curK)return;cmLoading=false;cmError=String(e&&e.message||e||'تعذر جلب التعليقات');console.error('ZERO comments load error:',e);drawCm()});
}
function drawCm(){
 var el=$('cml');if(!el)return;var a=lang=='ar';
 if(cmLoading){el.innerHTML='<div style="color:var(--mu);font-size:13px">'+(a?'جاري تحميل التعليقات…':'Loading comments…')+'</div>';return}
 if(cmError){el.innerHTML='<div style="color:#f87171;font-size:13px">'+(a?'تعذر تحميل التعليقات. تأكد من صلاحيات قراءة جدول comments.':'Could not load comments. Check SELECT permissions on comments.')+'</div><button class="btn g" type="button" onclick="loadComments(curK)">'+(a?'إعادة المحاولة':'Retry')+'</button>';return}
 el.innerHTML=CMT.length?CMT.map(function(c){return '<div class="cm"><div style="display:flex;justify-content:space-between;gap:8px">'+(c.avatar?'<img class="av" src="'+esc(c.avatar)+'" loading="lazy"> ':'')+'<b>'+esc(c.name)+'</b><span style="color:var(--mu);font-size:11px">'+esc(String(c.created_at||'').slice(0,10))+'</span></div><p>'+esc(c.body)+'</p>'+(isAdmin()?'<button class="btn d" style="padding:3px 10px;font-size:12px" onclick="arm(this,function(){delCm('+c.id+')})">'+(a?'حذف':'Delete')+'</button>':'')+'</div>'}).join(''):'<div style="color:var(--mu);font-size:13px">'+(a?'كن أول من يعلّق':'Be the first to comment')+'</div>';
}
function postCm(k){
 var o=ITEMS[k],a=lang=='ar',n=$('cmn').value.trim(),b=$('cmb').value.trim(),t=Date.now(),btn=$('soc').querySelector('button[onclick="postCm('+k+')"]');
 if(!n)return toast(a?'اكتب اسمك':'Enter your name');if(!b)return toast(a?'اكتب تعليقك':'Write a comment');
 if(n.length>30||b.length>500)return toast(a?'الاسم أو التعليق أطول من المسموح':'Name or comment is too long');
 if(t-lastCm<20000)return toast(a?'انتظر شوية قبل التعليق الجاي':'Please wait a bit');
 if(btn)btn.disabled=true;try{localStorage.setItem('zcn',n)}catch(e){}
 rpc('add_comment',{p_game:o.n,p_name:n,p_body:b}).then(function(){lastCm=t;$('cmb').value='';toast(a?'تم نشر تعليقك ✅':'Posted ✅');loadComments(k)}).catch(function(e){console.error('ZERO comment post error:',e);var m=String(e&&e.message||e||'');toast(/reserved/i.test(m)?(a?'هذا الاسم محجوز لمستخدم مسجّل':'That name belongs to a registered user'):(a?'تعذر النشر: تحقق من دالة add_comment وصلاحياتها':'Could not post: check add_comment RPC and permissions'))}).finally(function(){if(btn&&btn.isConnected)btn.disabled=false});
}
function delCm(id){if(!isAdmin())return toast(NOPERM);guard('admin').then(sbTok).then(function(tok){return fetch(SB_URL+'/rest/v1/comments?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:sbH(tok)}).then(function(r){if(!r.ok)return r.text().then(function(t){throw new Error('HTTP '+r.status+': '+sbErrText(t))})})}).then(function(){loadComments(curK);toast('تم الحذف')}).catch(function(e){if(e==='perm')return;console.error('ZERO comment delete error:',e);toast('فشل الحذف: '+String(e&&e.message||e||'خطأ'))})}
function shareGame(k){var o=ITEMS[k],u=location.origin+gpUrl(k),a=lang=='ar';
 if(navigator.share){navigator.share({title:(a?o.a:o.n)+' | ZERO',url:u}).catch(function(){});return}
 try{navigator.clipboard.writeText(u).then(function(){toast(a?'تم نسخ رابط اللعبة ✅':'Link copied ✅')},function(){toast(u)})}catch(e){toast(u)}}
function openFromHash(){var m=/^#g=(.+)$/.exec(location.hash||'');if(!m)return;var n;try{n=decodeURIComponent(m[1])}catch(e){return}for(var i=0;i<ITEMS.length;i++)if(ITEMS[i].n==n){history.replaceState(null,'',location.pathname+location.search);showDet(i);return}}
function socUI(k){var el=$('soc');if(!el||k!=curK)return;var o=ITEMS[k],a=lang=='ar',st=STATS[o.n]||{l:0,d:0},my=MY[o.n]||{},h='',tb=$('cmb'),tv=tb?tb.value:'',nb=$('cmn'),nv=nb?nb.value:cmName();
 h+='<div style="border-top:1px solid var(--bd);padding-top:10px;display:flex;flex-direction:column;gap:10px">';
 h+='<div class="r2" style="justify-content:space-between"><div dir="ltr">';
 h+='<div class="r2"><button class="btn g'+(my.r==1?' sel':'')+'" onclick="react('+k+',1)">👍 '+st.l+'</button><button class="btn g'+(my.r==-1?' sel':'')+'" onclick="react('+k+',-1)">👎 '+st.d+'</button><button class="btn g" style="margin-inline-start:auto" onclick="shareGame('+k+')">'+(a?'مشاركة':'Share')+' 🔗</button></div>';
 h+='<div style="font-weight:800;font-size:15px">'+(a?'المراجعات والتعليقات':'Reviews & comments')+'</div>';
 h+='<input id="cmn" maxlength="30" placeholder="'+(a?'اسمك':'Your name')+'">';
 h+='<textarea id="cmb" rows="3" maxlength="500" placeholder="'+(a?'اكتب رأيك أو مراجعتك عن اللعبة...':'Write your review or comment...')+'"></textarea>';
 h+='<button class="btn" onclick="postCm('+k+')">'+(a?'نشر':'Post')+'</button>';
 h+='<div id="cml" style="display:flex;flex-direction:column;gap:8px"></div></div>';
 el.innerHTML=h;$('cmn').value=PROF?PROF.username:nv;if(PROF)$('cmn').readOnly=true;$('cmb').value=tv;drawCm()}
var QI_CARD='2196167940',SUB_PRICE='10,000',SUB_DAYS=30,TG_USER='zerop3';
var PROF=null,PEND=false,amode='in';
function usSess(){try{var x=JSON.parse(localStorage.getItem('zus')||'null');return x&&x.r?x:null}catch(e){return null}}
function setUS(d){try{if(d)localStorage.setItem('zus',JSON.stringify({a:d.access_token,r:d.refresh_token,e:Date.now()+(d.expires_in||3600)*1000}));else localStorage.removeItem('zus')}catch(e){}}
function usTok(){var x=usSess();if(!x)return Promise.reject('no');if(x.e-Date.now()>60000)return Promise.resolve(x.a);return fetch(SB_URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:sbH(),body:JSON.stringify({refresh_token:x.r})}).then(function(r){if(!r.ok)throw 'exp';return r.json()}).then(function(d){setUS(d);return d.access_token})}
function utk(){return usSess()?usTok().catch(function(e){if(e=='exp'){setUS(null);PROF=null;accUI()}return null}):Promise.resolve(null)}
function jwtSub(t){try{return JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub}catch(e){return ''}}
function isPrem(){return !!(PROF&&PROF.premium_until&&new Date(PROF.premium_until)>new Date())}
function accUI(){var b=$('accb');if(!b)return;b.innerHTML=(isPrem()&&PROF.avatar?'<img class="av" src="'+esc(PROF.avatar)+'">':'👤')+(isPrem()?' ⭐':'')}
function loadProf(cb){utk().then(function(tok){if(!tok){PROF=null;render();if(cb)cb();return}var id=jwtSub(tok);return fetch(SB_URL+'/rest/v1/profiles?select=username,avatar,premium_until&user_id=eq.'+id,{headers:sbH(tok)}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(rows){PROF=rows[0]||null;return fetch(SB_URL+'/rest/v1/sub_requests?select=id&done=eq.false&user_id=eq.'+id,{headers:sbH(tok)}).then(function(r){return r.ok?r.json():[]}).then(function(q){PEND=q.length>0})}).then(function(){render();if(cb)cb()})}).catch(function(){})}
function openAcc(){if(!SB_URL)return toast('الحسابات غير مفعّلة');$('acc').classList.add('on');accDraw();if(usSess()&&!PROF)loadProf(accDraw)}
function closeAcc(){$('acc').classList.remove('on')}
function accMode(m){amode=m;accDraw()}
function copyCard(){var a=lang=='ar';try{navigator.clipboard.writeText(QI_CARD).then(function(){toast(a?'تم نسخ الرقم ✅':'Copied ✅')},function(){toast(QI_CARD)})}catch(e){toast(QI_CARD)}}
function accDraw(){var b=$('abox'),a=lang=='ar',h;if(!b)return;
 h='<h3><span>'+(a?'حسابي':'My account')+'</span><button class="btn g" onclick="closeAcc()">✕</button></h3>';
 if(!usSess()){
  h+='<div class="r2"><button class="btn'+(amode=='in'?'':' g')+'" style="flex:1" onclick="accMode(\'in\')">'+(a?'دخول':'Login')+'</button><button class="btn'+(amode=='up'?'':' g')+'" style="flex:1" onclick="accMode(\'up\')">'+(a?'حساب جديد':'Sign up')+'</button></div>';
  if(amode=='up')h+='<input id="aun2" maxlength="20" placeholder="'+(a?'اسم المستخدم (3-20 حرف أو رقم)':'Username (3-20 chars)')+'">';
  h+='<input id="aem" type="email" dir="ltr" placeholder="'+(a?'البريد الإلكتروني':'Email')+'"><input id="apw" type="password" placeholder="'+(a?'كلمة السر (6 أحرف على الأقل)':'Password (min 6)')+'"><button class="btn" onclick="'+(amode=='up'?'doReg()':'doLogin()')+'">'+(amode=='up'?(a?'إنشاء الحساب':'Create account'):(a?'دخول':'Login'))+'</button><div style="font-size:12px;color:var(--mu)">'+(a?'الحساب اختياري: تكدر تتصفح وتحمّل بدونه.':'An account is optional: you can browse and download without one.')+'</div>';
 }else if(!PROF){
  h+='<div style="color:var(--mu)">…</div><button class="btn g" onclick="doLogout()">'+(a?'تسجيل خروج':'Log out')+'</button>';
 }else{
  var pr=isPrem();
  h+='<div class="r2"><span style="flex:none">'+(pr&&PROF.avatar?'<img class="av big" src="'+esc(PROF.avatar)+'">':'<div class="av big" style="display:flex;align-items:center;justify-content:center;background:var(--card);border:1px solid var(--bd);font-size:36px">👤</div>')+'</span><div><b style="font-size:16px">'+esc(PROF.username)+'</b><div style="font-size:13px;color:var(--mu)">'+(pr?'⭐ '+(a?'مشترك حتى ':'Subscribed until ')+esc(String(PROF.premium_until).slice(0,10)):(a?'حساب مجاني':'Free account'))+'</div></div></div>';
  if(pr)h+='<input id="avf" type="file" accept="image/*" style="display:none"><button class="btn g" onclick="$(\'avf\').click()">'+(a?'تغيير الصورة الشخصية':'Change profile picture')+'</button>';
  h+='<div style="background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px"><b>'+(pr?(a?'تجديد الاشتراك':'Renew'):(a?'اشتراك ZERO':'ZERO subscription'))+'</b><div style="font-size:13px;color:var(--mu)">'+(a?'بدون إعلانات + صورة شخصية لحسابك':'No ads + a profile picture')+'</div><div style="font-size:22px;font-weight:800">'+SUB_PRICE+' '+(a?'دينار عراقي':'IQD')+' <span style="font-size:13px;color:var(--mu)">/ '+SUB_DAYS+' '+(a?'يوم':'days')+'</span></div><div style="font-size:13px">'+(a?'1) حوّل المبلغ عبر كي كارد إلى الرقم:':'1) Send the amount via Qi Card to:')+'</div><div class="r2"><input readonly dir="ltr" value="'+QI_CARD+'"><button class="btn g" onclick="copyCard()">'+(a?'نسخ':'Copy')+'</button></div><div style="font-size:13px">'+(a?'2) صوّر الوصل وأرسله على التلغرام مع اسم مستخدمك:':'2) Send the receipt on Telegram with your username:')+'</div><a class="btn g" target="_blank" rel="noopener" href="https://t.me/'+TG_USER+'" style="text-align:center;text-decoration:none">Telegram @'+TG_USER+'</a><div style="font-size:13px">'+(a?'3) اضغط الزر وننتظر تفعيل اشتراكك:':'3) Tap below so we can activate it:')+'</div>'+(PEND?'<div style="color:#22c55e;font-size:13px">'+(a?'طلبك قيد المراجعة ✅':'Your request is pending ✅')+'</div>':'<input id="anote" maxlength="200" placeholder="'+(a?'ملاحظة (اختياري)':'Note (optional)')+'"><button class="btn" onclick="reqSub()">'+(a?'دفعت، فعّلوا اشتراكي':'I paid, activate me')+'</button>')+'</div>';
  h+='<button class="btn g" onclick="doLogout()">'+(a?'تسجيل خروج':'Log out')+'</button>';
 }
 b.innerHTML=h;if($('avf'))$('avf').onchange=avPick}
function doLogin(){var e=$('aem').value.trim(),p=$('apw').value,a=lang=='ar';if(!e||!p)return toast(a?'اكتب البريد وكلمة السر':'Enter email and password');
 fetch(SB_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:sbH(),body:JSON.stringify({email:e,password:p})}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){setUS(d);toast(a?'تم الدخول ✅':'Logged in ✅');loadProf(accDraw);accDraw()}).catch(function(){toast(a?'البريد أو كلمة السر غلط':'Wrong email or password')})}
function doReg(){var u=$('aun2').value.trim(),e=$('aem').value.trim(),p=$('apw').value,a=lang=='ar';
 if(!/^[A-Za-z0-9_ء-ي]{3,20}$/.test(u))return toast(a?'اسم المستخدم: 3-20 حرف أو رقم أو _':'Username: 3-20 letters, digits or _');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))return toast(a?'اكتب بريد صحيح':'Enter a valid email');
 if(p.length<6)return toast(a?'كلمة السر 6 أحرف على الأقل':'Password: at least 6 characters');
 fetch(SB_URL+'/auth/v1/signup',{method:'POST',headers:sbH(),body:JSON.stringify({email:e,password:p,data:{username:u}})}).then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}})}).then(function(x){
  if(!x.ok){var m=String(x.j.msg||x.j.message||x.j.error_description||'');return toast(/already|registered/i.test(m)?(a?'هذا البريد مسجّل من قبل':'Email already registered'):/database/i.test(m)?(a?'اسم المستخدم مأخوذ':'Username already taken'):(a?'تعذر إنشاء الحساب':'Could not sign up'))}
  if(x.j.access_token){setUS(x.j);toast(a?'تم إنشاء الحساب ✅':'Account created ✅');loadProf(accDraw);accDraw()}else toast(a?'تحقق من بريدك لتأكيد الحساب':'Check your email to confirm')}).catch(function(){toast(a?'تعذر إنشاء الحساب':'Could not sign up')})}
function doLogout(){setUS(null);PROF=null;PEND=false;render();accDraw()}
function reqSub(){var a=lang=='ar',n=$('anote')?$('anote').value.trim():'';rpc('request_sub',{p_note:n}).then(function(){toast(a?'وصل طلبك ✅ ننتظر التفعيل':'Request sent ✅');loadProf(accDraw)}).catch(function(e){toast(/pending/.test(String(e))?(a?'عندك طلب قيد المراجعة':'You already have a pending request'):(a?'تعذر إرسال الطلب':'Could not send'))})}
function avPick(){var f=this.files[0];if(!f)return;var r=new FileReader();r.onload=function(){var m=new Image();m.onload=function(){var z=Math.min(m.width,m.height),c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(m,(m.width-z)/2,(m.height-z)/2,z,z,0,0,256,256);c.toBlob(upAv,'image/jpeg',.85)};m.src=r.result};r.readAsDataURL(f)}
function upAv(blob){var a=lang=='ar';utk().then(function(tok){if(!tok)throw 'no';var nm=jwtSub(tok)+'/'+Date.now()+'.jpg',h=sbH(tok);h['Content-Type']='image/jpeg';return fetch(SB_URL+'/storage/v1/object/avatars/'+nm,{method:'POST',headers:h,body:blob}).then(function(r){if(!r.ok)throw 'up';return rpc('set_avatar',{p_url:SB_URL+'/storage/v1/object/public/avatars/'+nm},tok)})}).then(function(){toast(a?'تم تحديث الصورة ✅':'Updated ✅');loadProf(accDraw)}).catch(function(){toast(a?'تعذر رفع الصورة (للمشتركين فقط)':'Upload failed (subscribers only)')})}
function loadReqs(){var el=$('reqs');if(!el||!isAdmin())return;sbTok().then(function(tok){return fetch(SB_URL+'/rest/v1/sub_requests?select=id,username,note,created_at&done=eq.false&order=id.asc',{headers:sbH(tok)})}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(rows){el.innerHTML=rows.length?rows.map(function(x){return '<div class="li"><span>'+esc(x.username)+(x.note?' · '+esc(x.note):'')+'</span><button class="btn" onclick="activate(\''+esc(x.username)+'\')">تفعيل '+SUB_DAYS+' يوم</button></div>'}).join(''):'<div style="font-size:13px;color:var(--mu)">لا توجد طلبات اشتراك</div>'}).catch(function(){el.textContent='تعذر جلب الطلبات (شغّل ملف SQL الخاص بالمرحلة 5)'})}
function activate(u){if(!isAdmin())return toast(NOPERM);u=(u||$('aun').value).trim();var d=u&&arguments.length&&arguments[0]?SUB_DAYS:(parseInt($('adays').value)||SUB_DAYS);if(!u)return toast('اكتب اسم المستخدم');guard('admin').then(sbTok).then(function(tok){return rpc('admin_activate',{p_username:u,p_days:d},tok)}).then(function(){toast('تم التفعيل ✅');$('aun').value='';loadReqs()})  .catch(function(e){if(e==='perm')return;toast(/no user/.test(String(e))?'ما لقيت هذا المستخدم':'فشل التفعيل')})}
function addLink(t,u){var d=document.createElement('div');d.className='lkr';d.style.cssText='display:flex;flex-direction:column;gap:6px;border:1px solid var(--bd);border-radius:10px;padding:8px';d.innerHTML='<div class="r2"><input class="lkt" maxlength="40" placeholder="اسم الرابط (مثال: Rootz، Mediafire، سيرفر 1)"><button class="btn d" type="button" style="padding:6px 12px" onclick="this.closest(\'.lkr\').remove()">✕</button></div><input class="lku" dir="ltr" placeholder="https://...">';d.querySelector('.lkt').value=t||'';d.querySelector('.lku').value=u||'';$('flinks').appendChild(d)}
function getLinks(){var out=[],bad=false;document.querySelectorAll('#flinks .lkr').forEach(function(r){var t=r.querySelector('.lkt').value.trim(),u=r.querySelector('.lku').value.trim();if(!u&&!t)return;if(!/^https?:\/\//i.test(u)){bad=true;return}out.push({t:t,u:u})});return bad?null:out}
function setLinks(a){$('flinks').innerHTML='';(a||[]).forEach(function(l){addLink(l.t,l.u)})}
function itemLinks(o){var a=[];if(o.u&&o.u!='#')a.push({t:'',u:o.u,f:'u'});(o.links||[]).forEach(function(l,i){if(l&&l.u)a.push({t:l.t||'',u:l.u,f:'L'+i})});return a}
function dlClick(k){var o=ITEMS[k],a=itemLinks(o);if(a.length==1)return cd(k,a[0].f);showDet(k);return false}
function ps4ip(){try{return localStorage.getItem('zip')||''}catch(e){return ''}}
function sendPs4(k){var o=ITEMS[k],ip=($('ps4ip').value||'').trim(),a=lang=='ar';
 if(!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip))return toast(a?'اكتب IP البلايستيشن بشكل صحيح':'Enter a valid PS4 IP');
 if(!o||!/^https?:\/\//i.test(o.dp||''))return toast(a?'لا يوجد رابط مباشر':'No direct link');
 try{localStorage.setItem('zip',ip)}catch(e){}
 fetch('http://'+ip+':12800/api/install',{method:'POST',mode:'no-cors',body:JSON.stringify({type:'direct',packages:[o.dp]})}).then(function(){toast(a?'أُرسل الطلب من المتصفح؛ تأكد من البلايستيشن لاستلامه':'Request sent by browser; check your PS4 to confirm receipt')}).catch(function(){
  try{navigator.clipboard.writeText(o.dp).then(function(){toast(a?'المتصفح منع الإرسال المباشر، نسخت لك الرابط':'Browser blocked direct send, link copied')},function(){toast(o.dp)})}catch(e){toast(o.dp)}})}
function copyPw(k){var pv=ITEMS[k].pw||(document.getElementById('zePwIn')||{}).value||'';if(!pv)return;try{navigator.clipboard.writeText(pv).then(function(){toast('✅')},function(){toast(pv)})}catch(e){toast(pv)}}

/* ===== اقتراحات الهيرو: صور ألعاب خلف كلمة ZERO (عرض فقط، تقرأ من ITEMS الحالية ولا تغيّر قاعدة البيانات) ===== */
try{(function(){
 var HS={list:[],i:0,sig:'',timer:0,bgs:[],hold:0};
 function dlOf(o){return +(counts&&counts[ckey(o.n)])||0}
 function pick(){
  var ok=(ITEMS||[]).filter(function(o){return o&&!o.archived&&o.n&&typeof o.img=='string'&&o.img.length>8});
  var out=[],seen={},why={};
  function add(arr,n,tag){var c=0;for(var x=0;x<arr.length&&c<n;x++){var o=arr[x];if(seen[o.n])continue;seen[o.n]=1;why[o.n]=tag;out.push(o);c++}}
  add(ok.filter(function(o){return o.new}),4,'new');
  add(ok.slice().sort(function(a,b){return dlOf(b)-dlOf(a)}).filter(function(o){return dlOf(o)>0}),3,'dl');
  add(ok,8-out.length>0?8-out.length:0,'sug');
  return out.slice(0,10).map(function(o){return {o:o,w:why[o.n]}});
 }
 function badge(w,o){var a=lang=='ar';return w=='new'?(a?'جديد':'New'):w=='dl'?(a?'الأكثر تحميلاً':'Popular'):(a?'مقترح':'Suggested')}
 function box(){return document.getElementById('heroSuggest')}
 function build(){
  var el=box(),hero=document.querySelector('.zero-hero');if(!el||!hero)return;
  var keep=HS.list[HS.i]&&HS.list[HS.i].o.n;
  HS.list=pick();
  if(!HS.list.length){el.hidden=true;el.innerHTML='';hero.classList.remove('has-hs');HS.bgs=[];stop();return}
  var idx=0;if(keep)for(var k=0;k<HS.list.length;k++)if(HS.list[k].o.n===keep)idx=k;
  HS.i=idx;el.hidden=false;hero.classList.add('has-hs');el.innerHTML='';
  HS.bgs=[0,1].map(function(){var d=document.createElement('div');d.className='hs-bg';el.appendChild(d);return d});
  var ar=lang=='ar',p=document.createElement('div');p.className='hs-panel';
  p.innerHTML='<span class="hs-lbl"></span><button type="button" class="hs-card" id="hsCard"><span class="hs-badge"></span><img alt="" decoding="async"><span class="hs-name"></span></button><div class="hs-nav"><button type="button" class="hs-arrow" data-d="L" aria-label="prev">‹</button><div class="hs-dots"></div><button type="button" class="hs-arrow" data-d="R" aria-label="next">›</button></div>';
  el.appendChild(p);
  var dots=p.querySelector('.hs-dots');
  HS.list.forEach(function(_,n){var b=document.createElement('button');b.type='button';b.className='hs-dot';b.setAttribute('aria-label',String(n+1));b.onclick=function(){go(n,true)};dots.appendChild(b)});
  // أسهم: الاتجاه حسب لغة الواجهة (يمين=سابق في العربي)
  p.querySelectorAll('.hs-arrow').forEach(function(b){b.onclick=function(){var left=b.getAttribute('data-d')=='L';var next=ar?left:!left;go(HS.i+(next?1:-1),true)}});
  p.querySelector('#hsCard').onclick=function(){var cur=HS.list[HS.i];if(!cur)return;var k=ITEMS.indexOf(cur.o);if(k>-1)showDet(k)};
  show(HS.i,true);start();try{gmPrefetch(HS.list.map(function(x){return x.o}))}catch(e){}
 }
 var layer=0;
 function show(n,first){
  var it=HS.list[n];if(!it)return;var o=it.o,ar=lang=='ar',el=box();if(!el)return;
  var nb=HS.bgs[layer=1-layer],ob=HS.bgs[1-layer];
  nb.style.backgroundImage='url("'+String(zeThumbOf(o.img)||o.img).replace(/"/g,'%22')+'")';
  nb.classList.remove('on');void nb.offsetWidth;nb.classList.add('on');if(!first&&ob)ob.classList.remove('on');
  var card=el.querySelector('#hsCard'),im=card.querySelector('img');
  var nn=im.cloneNode(false);var tsrc=zeThumbOf(o.img);delete nn.dataset.zt;nn.onerror=null;if(tsrc){nn.dataset.zt=o.img;nn.onerror=function(){var u=nn.dataset.zt;if(u){delete nn.dataset.zt;nn.src=u}}}nn.src=tsrc||o.img;nn.alt=ar?(o.a||o.n):o.n;card.replaceChild(nn,im);
  card.querySelector('.hs-badge').textContent=badge(it.w,o);
  card.querySelector('.hs-name').textContent=ar?(o.a||o.n):o.n;
  el.querySelector('.hs-lbl').textContent=ar?'✦ مقترح لك':'✦ Suggested';if(gmAuto())try{gmedHero(o,el,function(ms){HS.hold=Math.max(HS.hold,Date.now()+ms)})}catch(e){}
  el.querySelectorAll('.hs-dot').forEach(function(d,k){d.classList.toggle('on',k==n)});
 }
 function go(n,user){var L=HS.list.length;if(!L)return;HS.i=((n%L)+L)%L;show(HS.i);if(user){HS.hold=Date.now()+9000}}
 function stop(){clearInterval(HS.timer);HS.timer=0}
 function start(){
  stop();
  var rm=false;try{rm=window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  if(rm||HS.list.length<2)return;
  HS.timer=setInterval(function(){var hero=document.querySelector('.zero-hero');if(document.hidden||!hero||hero.offsetParent===null||Date.now()<HS.hold)return;go(HS.i+1)},5000);
 }
 // سحب بالإصبع على الهيرو لتصفح الصور
 (function(){var hero=document.querySelector('.zero-hero');if(!hero)return;var x0=null,y0=0;
  hero.addEventListener('touchstart',function(e){if(e.target.closest('.hero-cta'))return;var t=e.touches[0];x0=t.clientX;y0=t.clientY},{passive:true});
  hero.addEventListener('touchend',function(e){if(x0===null)return;var t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;x0=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)go(HS.i+(dx<0?1:-1),true)},{passive:true});
 })();
 window.heroUI=function(){
  var l=pick(),sg=lang+'|'+l.map(function(x){return x.o.n+':'+x.w+':'+(x.o.img||'').length}).join('|');
  if(sg===HS.sig&&HS.list.length)return;HS.sig=sg;build();
 };
 var _r=render;render=function(){var r=_r.apply(this,arguments);try{heroUI()}catch(e){console.error('hero suggest:',e)}return r};
})()}catch(e){console.error('hero suggest init:',e)}
/* ===== جلب معلومات اللعبة تلقائياً (للأدمن والمشرف) =====
   يستدعي Edge Function باسم hyper-endpoint على Supabase (المتغير GF_FN). لا توجد أي مفاتيح API هنا؛
   المفاتيح محفوظة كأسرار في Supabase، والدالة نفسها تتحقق أن المستخدم أدمن/مشرف.
   لا يحفظ شيئاً: يملأ حقول النموذج فقط، والحفظ يتم بزر «إضافة/حفظ التعديل» وبنفس صلاحياته. */
var GF_FN='hyper-endpoint';/* اسم Edge Function كما هو منشور في Supabase */
var GF={busy:false,seq:0,ids:[],autoSize:''};
var GFV={busy:false,sourceUrl:'',originalBlob:null,arabicBlob:null,bilingualBlob:null,originalData:'',originalUrl:'',arabicUrl:'',bilingualUrl:'',choice:'original'};
function gfVBlob(data){
 var m=String(data||'').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
 if(!m)return null;
 try{var bin=atob(m[2]),u8=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);return new Blob([u8],{type:m[1]})}catch(e){return null}
}
function gfVData(blob){
 return new Promise(function(resolve,reject){var r=new FileReader();r.onload=function(){resolve(String(r.result||''))};r.onerror=function(){reject(new Error('تعذر قراءة الغلاف'))};r.readAsDataURL(blob)})
}
function gfVReset(){
 GFV.busy=false;GFV.sourceUrl='';GFV.originalBlob=null;GFV.arabicBlob=null;GFV.bilingualBlob=null;GFV.originalData='';GFV.originalUrl='';GFV.arabicUrl='';GFV.bilingualUrl='';GFV.choice='original';
 var box=$('gfCoverVariants'),msg=$('gfCoverVariantsMsg'),btn=$('gfCoverVariantsBtn');
 if(box){box.style.display='none';box.innerHTML=''}if(msg)msg.textContent='';if(btn){btn.disabled=false;btn.textContent='✨ إنشاء غلاف عربي وثنائي'}
}
function gfVCard(title,data,choice,selected){
 var wrap=document.createElement('div');wrap.style.cssText='border:1px solid var(--bd);border-radius:10px;padding:7px;background:var(--card);display:flex;flex-direction:column;gap:6px;min-width:0';
 var im=document.createElement('img');im.src=data;im.alt=title;im.style.cssText='width:100%;aspect-ratio:2/3;object-fit:contain;background:#111;border-radius:7px';
 var tx=document.createElement('b');tx.textContent=title;tx.style.cssText='font-size:12px;text-align:center';
 var b=document.createElement('button');b.type='button';b.className='btn '+(selected?'':'g');b.textContent=selected?'✓ المختار':'اختيار هذا الغلاف';
 b.onclick=function(){gfVChoose(choice);};
 wrap.appendChild(im);wrap.appendChild(tx);wrap.appendChild(b);return wrap;
}
function gfVRender(){
 var box=$('gfCoverVariants');if(!box)return;
 box.innerHTML='';box.style.display='grid';
 box.appendChild(gfVCard('العربي فقط',GFV.arabicData,'arabic',GFV.choice==='arabic'));
 box.appendChild(gfVCard('عربي + إنجليزي',GFV.bilingualData,'bilingual',GFV.choice==='bilingual'));
 var original=gfVCard('الغلاف الأصلي',GFV.originalData,'original',GFV.choice==='original');
 original.style.gridColumn='1 / -1';original.style.maxWidth='50%';original.style.justifySelf='center';box.appendChild(original);
}
function gfVChoose(which){
 var data=which==='arabic'?GFV.arabicData:which==='bilingual'?GFV.bilingualData:GFV.originalData;
 var blob=which==='arabic'?GFV.arabicBlob:which==='bilingual'?GFV.bilingualBlob:GFV.originalBlob;
 if(!data||!blob)return toast('هذه النسخة غير جاهزة');
 GFV.choice=which;img=data;imgBlob=blob;gfPrevSync();gfVRender();
 var msg=$('gfCoverVariantsMsg');if(msg)msg.textContent='تم اختيار '+(which==='arabic'?'الغلاف العربي':which==='bilingual'?'الغلاف الثنائي':'الغلاف الأصلي')+'؛ سيُعتمد عند حفظ اللعبة.';
}
function gfGenerateCoverVariants(){
 if(!isStaff())return toast(NOPERM);
 if(GFV.busy)return;
 var en=$('fnE').value.trim()||$('fnA').value.trim(),ar=$('fnA').value.trim();
 if(en.length<2||ar.length<2)return toast('اكتب اسم اللعبة بالإنجليزي والعربي أولاً.');
 var btn=$('gfCoverVariantsBtn'),msg=$('gfCoverVariantsMsg');
 var original=img&&/^data:image\//.test(img)?img:'';
 var sourceUrl=(GFV.sourceUrl||((editing>-1&&ITEMS[editing])?(ITEMS[editing].img_original||ITEMS[editing].img):''));
 if(!original&&sourceUrl){
  GFV.sourceUrl=sourceUrl;
  if(msg)msg.textContent='جاري تجهيز الغلاف الأصلي...';
  btn.disabled=true;
  fetch(sourceUrl,{mode:'cors',cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('تعذر قراءة الغلاف الحالي');return r.blob()}).then(gfVData).then(function(d){gfVRun(d,en,ar)}).catch(function(e){btn.disabled=false;if(msg)msg.textContent=e.message||'تعذر قراءة الغلاف الحالي.'});
  return;
 }
 if(!original&&GFV.originalData)original=GFV.originalData;
 if(!original)return toast('أضف صورة الغلاف أولاً أو اجلب الغلاف من IGDB.');
 gfVRun(original,en,ar);
}
function gfVRun(original,en,ar){
 var btn=$('gfCoverVariantsBtn'),msg=$('gfCoverVariantsMsg'),ob=gfVBlob(original);
 if(!ob){if(btn)btn.disabled=false;if(msg)msg.textContent='صيغة الغلاف غير مدعومة.';return}
 GFV.busy=true;if(btn){btn.disabled=true;btn.textContent='⏳ جاري إنشاء النسختين...'}if(msg)msg.textContent='جاري إنشاء النسخة العربية والنسخة الثنائية. قد يستغرق الأمر بعض الوقت.';
 guard('staff').then(sbTok).then(function(tok){
  return fetch(SB_URL+'/functions/v1/generate-cover-variants',{method:'POST',headers:sbH(tok),body:JSON.stringify({image:original,title_en:en,title_ar:ar})});
 }).then(function(r){return r.text().then(function(t){var j=null;try{j=JSON.parse(t)}catch(e){}if(!r.ok)throw new Error((j&&j.detail)||('HTTP '+r.status));return j})})
 .then(function(d){
  if(!d||d.status!=='ok'||!d.arabic||!d.bilingual)throw new Error('لم ترجع خدمة الصور النسختين المطلوبتين.');
  GFV.originalData=original;GFV.originalBlob=ob;GFV.arabicData=d.arabic;GFV.bilingualData=d.bilingual;
  GFV.arabicBlob=gfVBlob(d.arabic);GFV.bilingualBlob=gfVBlob(d.bilingual);
  if(!GFV.arabicBlob||!GFV.bilingualBlob)throw new Error('تعذر تجهيز ملفات الصور.');
  GFV.choice='original';gfVChoose('original');gfVRender();
  if(msg)msg.textContent='اكتملت النسختان. اختر الغلاف الذي تريد نشره؛ الأصلي محفوظ أيضاً.';
 }).catch(function(e){if(msg)msg.textContent='تعذر إنشاء الأغلفة: '+String(e.message||e).slice(0,240)})
 .then(function(){GFV.busy=false;if(btn){btn.disabled=false;btn.textContent='↻ إعادة إنشاء النسختين'}});
}

function gfSize(v){var m=String(v||'').match(/^(\d{1,4}(?:\.\d{1,2})?)\s?(MB|GB|TB)$/i);return m?m[1]+' '+m[2].toUpperCase():''}
function gfHasImg(){return !!img||(editing>-1&&!!(ITEMS[editing]&&ITEMS[editing].img))}
function gfCover(url,valid,done){
 var m=new Image();
 m.onload=function(){
  var w=m.naturalWidth,h=m.naturalHeight;
  if(!(h>w)){done('landscape');return}
  var mt=String(url).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if(!mt){done('fail');return}
  var b;
  try{var bin=atob(mt[2]),u8=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);b=new Blob([u8],{type:mt[1]})}catch(e){done('fail');return}
  if(!valid()){done('stale');return}
  if(gfHasImg()){done('kept');return}
  img=url;imgBlob=b;GFV.originalData=url;GFV.originalBlob=b;GFV.originalUrl='';gfPrevSync();done('ok',w,h)
 };
 m.onerror=function(){done('fail')};
 m.src=url;
}
function gfPrevSync(){
 var b=document.getElementById('gfPrev');if(!b)return;
 if(!img){b.style.display='none';b.innerHTML='';return}
 b.style.display='flex';b.innerHTML='';
 var im=document.createElement('img');im.src=img;im.alt='';
 im.style.cssText='max-width:120px;max-height:160px;border-radius:10px;object-fit:contain;background:#000';
 var t=document.createElement('div');t.style.cssText='font-size:12px;color:var(--mu);display:flex;flex-direction:column;gap:6px';
 var s=document.createElement('span');s.textContent='معاينة صورة الغلاف الجديدة. لن تُحفظ إلا عند الضغط على حفظ.';
 var x=document.createElement('button');x.type='button';x.className='btn g';x.textContent='إزالة الصورة';
 x.onclick=function(){img='';imgBlob=null;gfPrevSync()};
 t.appendChild(s);t.appendChild(x);b.appendChild(im);b.appendChild(t)
}
var GM={mem:{},v:'',muted:true};
function gmImg(id,sz){return 'https://images.igdb.com/igdb/image/upload/'+sz+'/'+id+'.jpg'}
function gmYt(id){return 'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg'}
function gmClean(j){
 var m={shots:[],videos:[]};
 if(!j||j.status!=='ok')return m;
 (Array.isArray(j.shots)?j.shots:[]).forEach(function(s){if(typeof s==='string'&&/^[a-z0-9]{8,40}$/i.test(s)&&m.shots.length<10)m.shots.push(s)});
 (Array.isArray(j.videos)?j.videos:[]).forEach(function(v){if(v&&typeof v.id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v.id)&&m.videos.length<3)m.videos.push({id:v.id,title:String(v.title||'').slice(0,60)})});
 return m;
}
function gmGet(o,cb){
 if(!SB_URL||!o||!o.n){cb(null);return}
 var k=o.n,c=GM.mem[k],storeKey='ze_gm_media_v1:'+k;
 if(c&&c.q){c.q.push(cb);return}
 if(c){cb(c);return}
 /* Reuse previously fetched game media across page visits; tolerate blocked storage. */
 try{
  var saved=JSON.parse(localStorage.getItem(storeKey)||'null');
  if(saved&&saved.m&&Array.isArray(saved.m.shots)&&Array.isArray(saved.m.videos)){
   var ttl=(saved.m.shots.length||saved.m.videos.length)?14*86400000:2*86400000;
   if(Date.now()-saved.t<ttl){GM.mem[k]=saved.m;cb(saved.m);return}
   localStorage.removeItem(storeKey);
  }
 }catch(e){}
 var rec={q:[cb]};GM.mem[k]=rec;
 var fin=function(v,keep){
  if(keep){
   GM.mem[k]=v;
   try{localStorage.setItem(storeKey,JSON.stringify({t:Date.now(),m:v}))}catch(e){}
  }else delete GM.mem[k];
  rec.q.forEach(function(f){try{f(v)}catch(e){}});
 };
 try{
  fetch(SB_URL+'/functions/v1/game-media',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({name:o.n,year:o.yr||''})})
   .then(function(r){return r.ok?r.json():null},function(){return null})
   .then(function(j){var m=gmClean(j);fin(m,!!j&&j.status!==undefined&&j.status!=='unavailable')},function(){fin(gmClean(null),false)})
 }catch(e){fin(gmClean(null),false)}
}
function gmBtn(cls,src,label,fn){
 var b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);
 var im=document.createElement('img');im.src=src;im.alt='';im.loading='lazy';im.referrerPolicy='no-referrer';b.appendChild(im);b.onclick=fn;return b;
}
function gmLightbox(src){
 var l=document.getElementById('gmLb');
 if(!l){l=document.createElement('div');l.id='gmLb';l.onclick=function(){l.className='';l.innerHTML=''};document.body.appendChild(l);
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){var x=document.getElementById('gmLb');if(x){x.className='';x.innerHTML=''}}})}
 l.innerHTML='';var im=document.createElement('img');im.src=src;im.alt='';im.referrerPolicy='no-referrer';l.appendChild(im);l.className='on';
}
var GH={ifr:null,st:0,t:0,d:0,muted:true,hold:null,vis:true,cur:null,io:null};
function gmAuto(){
 /* Play the recommendation background video on phones, tablets and desktops. */
 try{if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return false}catch(e){}
 try{var c=navigator.connection;if(c&&(c.saveData||/(^|-)2g$/.test(c.effectiveType||'')))return false}catch(e){}
 return true;
}
function gmPost(f,obj){try{f.contentWindow.postMessage(JSON.stringify(obj),'https://www.youtube-nocookie.com')}catch(e){}}
function gmHeroStop(){
 clearTimeout(GH.t);clearTimeout(GH.d);
 if(GH.ifr&&GH.ifr.parentNode)GH.ifr.parentNode.removeChild(GH.ifr);
 GH.ifr=null;GH.st=0;GH.muted=true;
 var w=document.querySelector('.hs-vid');
 if(w){w.classList.remove('pl');w.classList.remove('ld');var sb=w.querySelector('.hs-snd');if(sb){sb.textContent='🔇';sb.setAttribute('aria-label',lang=='ar'?'تشغيل الصوت':'Unmute')}}
}
function gmFit(w){
 var f=w&&w.querySelector('iframe');if(!f)return;
 var W=w.clientWidth,H=w.clientHeight;if(!W||!H)return;
 var x=Math.max(W,H*16/9)*1.06;
 f.style.width=x+'px';f.style.height=(x*9/16)+'px';
}
window.addEventListener('resize',function(){if(GH.cur)gmFit(GH.cur.w)});
function gmHeroPlay(w,id,user){
 gmHeroStop();
 w.classList.remove('np');w.classList.add('ld');
 var f=document.createElement('iframe');
 f.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=1&origin='+encodeURIComponent(location.origin);
 f.allow='autoplay; encrypted-media; picture-in-picture';f.title='';f.tabIndex=-1;f.setAttribute('aria-hidden','true');f.referrerPolicy='strict-origin-when-cross-origin';
 f.onload=function(){[0,400,1200,2500].forEach(function(ms){setTimeout(function(){if(GH.ifr===f)gmPost(f,{event:'listening',id:1,channel:'widget'})},ms)})};
 w.insertBefore(f,w.firstChild);GH.ifr=f;GH.st=0;gmFit(w);
 GH.t=setTimeout(function(){if(GH.ifr===f&&GH.st!==1){w.classList.remove('ld');w.classList.add('np')}},user?6000:3500);
}
window.addEventListener('message',function(e){
 if(!GH.ifr||e.source!==GH.ifr.contentWindow)return;
 var d=e.data;if(typeof d==='string'){try{d=JSON.parse(d)}catch(x){return}}
 if(!d)return;
 var s=null;
 if(d.event==='onStateChange'&&typeof d.info==='number')s=d.info;
 else if(d.event==='infoDelivery'&&d.info&&typeof d.info.playerState==='number')s=d.info.playerState;
 if(s===null)return;
 GH.st=s;var w=GH.ifr.parentNode;if(!w)return;
 if(s===1){clearTimeout(GH.t);w.classList.remove('ld');w.classList.remove('np');w.classList.add('pl');if(GH.hold)GH.hold(20000)}
 else if(s===0){w.classList.remove('pl');w.classList.add('np')}
});
function gmHeroSchedule(){
 clearTimeout(GH.d);
 var c=GH.cur;if(!c||!c.w.parentNode)return;
 if(!GH.vis||document.hidden)return;
 if(!gmAuto()){c.w.classList.add('np');return}
 GH.d=setTimeout(function(){if(GH.cur===c&&GH.vis&&!document.hidden)gmHeroPlay(c.w,c.id,false)},700);
}
document.addEventListener('visibilitychange',function(){if(document.hidden){gmHeroStop();if(GH.cur&&GH.cur.w)GH.cur.w.classList.add('np')}else gmHeroSchedule()});
window.gmedHero=function(o,el,hold){
 var p=el.querySelector('.hs-panel');if(!p)return;
 var card=p.querySelector('#hsCard'),hero=document.querySelector('.zero-hero');
 if(!card)return;
 /* Keep the current background stream while recommendation cards rotate. */
 if(GH.ifr&&GH.st===1&&GH.cur&&GH.cur.w&&GH.cur.w.isConnected){GH.hold=hold||GH.hold;if(hold)hold(10000);return;}
 gmHeroStop();GH.cur=null;GH.hold=hold||null;
 var old=el.querySelector('.hs-vid');if(old)old.parentNode.removeChild(old);
 if(!GH.io&&hero&&'IntersectionObserver' in window){
  GH.io=new IntersectionObserver(function(es){
   var v=es[es.length-1].isIntersecting;
   if(v===GH.vis)return;
   GH.vis=v;
   if(!v){gmHeroStop();if(GH.cur&&GH.cur.w)GH.cur.w.classList.add('np')}else gmHeroSchedule();
  },{threshold:0.35});
  GH.io.observe(hero);
 }
 var mc=GM.mem[o.n];
 if(hold){if(mc&&mc.q)hold(4500);else if(mc&&mc.videos&&mc.videos.length)hold(14000)}
 gmGet(o,function(m){
  if(!m||!m.videos.length)return;
  if(!card.isConnected||p.querySelector('#hsCard')!==card)return;
  var cn=card.querySelector('.hs-name'),nm=cn?cn.textContent:'';
  var shown=lang=='ar'?(o.a||o.n):o.n;
  if(nm!==shown)return;
  var L=lang=='ar',v=m.videos[0];
  var w=document.createElement('div');w.className='hs-vid';w.dataset.n=o.n;
  var pb=document.createElement('button');pb.type='button';pb.className='hs-play';pb.setAttribute('aria-label',L?'تشغيل الفيديو':'Play video');pb.textContent='\u25B6';
  pb.onclick=function(e){e.stopPropagation();gmHeroPlay(w,v.id,true)};w.appendChild(pb);
  var sb=document.createElement('button');sb.type='button';sb.className='hs-snd';sb.textContent='🔇';sb.setAttribute('aria-label',L?'تشغيل الصوت':'Unmute');
  sb.onclick=function(e){
   e.stopPropagation();if(!GH.ifr)return;
   GH.muted=!GH.muted;
   if(GH.muted)gmPost(GH.ifr,{event:'command',func:'mute',args:[]});
   else{gmPost(GH.ifr,{event:'command',func:'unMute',args:[]});gmPost(GH.ifr,{event:'command',func:'setVolume',args:[100]});if(GH.hold)GH.hold(90000)}
   sb.textContent=GH.muted?'🔇':'🔊';sb.setAttribute('aria-label',GH.muted?(L?'تشغيل الصوت':'Unmute'):(L?'كتم الصوت':'Mute'));
  };w.appendChild(sb);
  el.insertBefore(w,p);
  if(hold)hold(14000);
  GH.cur={w:w,id:v.id};
  gmHeroSchedule();
 });
};
window.gmedDet=function(o){
 var box=document.getElementById('gmed');if(!box)return;
 box.innerHTML='';box.dataset.n=o.n;
 (window.ZCIN_GET||gmGet)(o,function(m){
  var zu=[];try{zu=(m&&window.ZCIN_USED)?window.ZCIN_USED(m,o):[]}catch(e){}var vs=m?m.videos.filter(function(v){return zu.indexOf(v.id)<0}):[];if(!m||box.dataset.n!==o.n||(!m.shots.length&&!vs.length))return;
  var L=lang=='ar';
  box.innerHTML='';
  var t=document.createElement('div');t.style.cssText='font-weight:800;font-size:14px';t.textContent=L?'لقطات ومقاطع من اللعبة':'Screenshots and videos';box.appendChild(t);
  var slot=document.createElement('div');box.appendChild(slot);
  var strip=document.createElement('div');strip.className='gm-strip';box.appendChild(strip);
  var play=function(v){
   GM.muted=true;slot.innerHTML='';
   var w=document.createElement('div');w.className='gm-vid';
   var f=document.createElement('iframe');
   f.src='https://www.youtube-nocookie.com/embed/'+v.id+'?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin='+encodeURIComponent(location.origin);
   f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;f.title=v.title||'video';f.referrerPolicy='strict-origin-when-cross-origin';
   w.appendChild(f);slot.appendChild(w);
   var sb=document.createElement('button');sb.type='button';sb.className='btn g';sb.style.marginTop='6px';sb.textContent=L?'🔇 تشغيل الصوت':'🔇 Unmute';
   sb.onclick=function(){GM.muted=!GM.muted;try{f.contentWindow.postMessage(JSON.stringify({event:'command',func:GM.muted?'mute':'unMute',args:[]}),'*')}catch(e){}sb.textContent=GM.muted?(L?'🔇 تشغيل الصوت':'🔇 Unmute'):(L?'🔊 كتم الصوت':'🔊 Mute')};
   slot.appendChild(sb);
  };
  vs.forEach(function(v){strip.appendChild(gmBtn('gm-it v',gmYt(v.id),L?'تشغيل المقطع':'Play video',function(){play(v)}))});
  m.shots.forEach(function(id){strip.appendChild(gmBtn('gm-it',gmImg(id,'t_screenshot_med'),L?'عرض اللقطة':'View screenshot',function(){gmLightbox(gmImg(id,'t_1080p'))}))});
 });
};
function gmPrefetch(list){
 try{
  var c=navigator.connection;
  if((c&&c.saveData)||window.matchMedia('(pointer: coarse)').matches||window.matchMedia('(max-width: 820px)').matches)return;
 }catch(e){}
 var q=list.slice(0,3);
 var run=function(){var o=q.shift();if(!o)return;gmGet(o,function(){setTimeout(run,900)})};
 setTimeout(run,2500);
}
var PLG={rows:[],by:{},ok:false,sel:[],sig:'',busy:false};
function plgUrl(u){return typeof u==='string'&&/^https:\/\/[^\s"'<>]+$/.test(u)}
function plgName(p){var t=(typeof TABS!=='undefined'?TABS:[]).filter(function(x){return x.id===p.slug})[0];if(t)return t[lang]||t.ar||p.name;return lang=='ar'?(p.name||p.name_en||''):(p.name_en||p.name||'')}
function plgFor(o,needLogo){
 if(!PLG.ok||!o)return [];
 var out=[],seen={},list=Array.isArray(o.plats)&&o.plats.length?o.plats:[o.c];
 list.forEach(function(s){var p=PLG.by[s];if(p&&p.is_active&&!seen[s]&&(!needLogo||plgUrl(p.logo_url))){seen[s]=1;out.push(p)}});
 return out;
}
function plgImgs(o){
 return plgFor(o,true).slice(0,2).map(function(p){return '<img class="plg" src="'+esc(plgSrc(p))+'" alt="'+esc(plgName(p))+'" title="'+esc(plgName(p))+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">'}).join('');
}
function plgDet(o){
 var a=plgFor(o,false);if(!a.length)return '';
 return '<div class="plgrow"><span style="font-size:13px;color:var(--mu)">'+(lang=='ar'?'المنصة':'Platform')+':</span>'+a.map(function(p){return '<span class="plgb">'+(plgUrl(p.logo_url)?'<img class="plg" src="'+esc(plgSrc(p))+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'')+'<span>'+esc(plgName(p))+'</span></span>'}).join('')+'</div>';
}
function plgLoad(cb){
 if(!SB_URL)return;
 var go=function(tok){return fetch(SB_URL+'/rest/v1/platform_logos?select=id,slug,name,name_en,logo_url,logo_path,logo_mime,is_active,sort_order,updated_at&order=sort_order.asc,id.asc',{headers:sbH(tok),cache:'no-store'})};
 var p=zePublic().then(function(j){return j&&Array.isArray(j.logos)?{ok:true,json:function(){return Promise.resolve(j.logos)}}:(sess()?sbTok().then(go,function(){return go()}):go())});
 p.then(function(r){if(!r.ok)throw r.status;return r.json()}).then(function(rows){
  PLG.rows=Array.isArray(rows)?rows:[];PLG.by={};
  PLG.rows.forEach(function(x){if(x&&typeof x.slug==='string')PLG.by[x.slug]=x});
  PLG.ok=true;PLG.err=false;
  var sg=JSON.stringify(PLG.rows.map(function(x){return [x.slug,x.logo_url,x.is_active,x.name,x.name_en,x.updated_at]}));
  var ch=sg!==PLG.sig;PLG.sig=sg;
  plgDrawChips();plgDraw();
  if(ch){try{render()}catch(e){}}
  if(cb)cb(true);
 }).catch(function(){PLG.ok=false;PLG.err=true;plgDrawChips();plgDraw();if(cb)cb(false)});
}
function plgSet(arr){PLG.sel=Array.isArray(arr)?arr.filter(function(x){return typeof x==='string'}):[];plgDrawChips()}
function plgGet(){return PLG.ok?PLG.sel.filter(function(s){return PLG.by[s]}):null}
function plgDrawChips(){
 var box=document.getElementById('fplgBox'),el=document.getElementById('fplg');if(!box||!el)return;
 var act=PLG.ok?PLG.rows.filter(function(x){return x.is_active}):[];
 if(!act.length){box.style.display='none';el.innerHTML='';return}
 box.style.display='flex';el.innerHTML='';
 act.forEach(function(p){
  var b=document.createElement('button');b.type='button';b.className='plgc'+(PLG.sel.indexOf(p.slug)>-1?' on':'');b.dataset.s=p.slug;
  if(plgUrl(p.logo_url)){var im=document.createElement('img');im.src=plgSrc(p);im.alt='';im.referrerPolicy='no-referrer';b.appendChild(im)}
  var t=document.createElement('span');t.textContent=plgName(p);b.appendChild(t);
  b.onclick=function(){var i=PLG.sel.indexOf(p.slug);if(i>-1)PLG.sel.splice(i,1);else PLG.sel.push(p.slug);b.classList.toggle('on',i<0)};
  el.appendChild(b);
 });
}
function plgMsg(t,k){var m=document.getElementById('plgMsg');if(!m)return;m.style.display=t?'block':'none';m.textContent=t||'';m.style.color=k==='ok'?'#a855f7':k==='err'?'#ff7b7b':'var(--mu)'}
function plgErr(status,txt){
 var t=String(txt||'');
 if(status===401||status===403||/row-level security|permission denied/i.test(t))return 'ليست لديك صلاحية: الخادم رفض هذا الإجراء (للأدمن الرئيسي فقط).';
 if(status===404&&/platform_logos|relation|Bucket/i.test(t+'x'))return 'الجدول أو مخزن الشعارات غير موجود. نفّذ ملف platform_logos.sql في Supabase أولاً.';
 if(status===409||/duplicate/i.test(t))return 'اسم المنصة أو معرّفها مستخدم مسبقاً.';
 if(status===413||/exceeded|too large/i.test(t))return 'حجم الصورة أكبر من المسموح (1 ميغابايت).';
 if(status===415||/mime/i.test(t))return 'نوع الصورة غير مسموح (PNG أو WEBP أو GIF أو JPEG فقط).';
 try{return sbErrText(t)}catch(e){return 'تعذر تنفيذ العملية.'}
}
function plgCheckFile(f){
 return new Promise(function(res,rej){
  if(!f)return rej('اختر ملف صورة أولاً.');
  if(f.size>1048576)return rej('حجم الصورة أكبر من 1 ميغابايت.');
  var rd=new FileReader();
  rd.onerror=function(){rej('تعذر قراءة الملف.')};
  rd.onload=function(){
   var b=new Uint8Array(rd.result),mime='',ext='';
   if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47){mime='image/png';ext='png'}
   else if(b[0]===0x47&&b[1]===0x49&&b[2]===0x46&&b[3]===0x38){mime='image/gif';ext='gif'}
   else if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF){mime='image/jpeg';ext='jpg'}
   else if(b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50){mime='image/webp';ext='webp'}
   if(!mime)return rej('الملف ليس صورة PNG أو WEBP أو GIF أو JPEG.');
   res({blob:new Blob([b],{type:mime}),mime:mime,ext:ext});
  };
  rd.readAsArrayBuffer(f.slice(0,Math.min(f.size,1048576)));
 });
}
function plgUpload(slug,fi,tok){
 var path='logos/'+slug+'-'+Date.now().toString(36)+'.'+fi.ext;
 return fetch(SB_URL+'/storage/v1/object/platform-logos/'+path,{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+tok,'Content-Type':fi.mime,'x-upsert':'false','cache-control':'max-age=31536000'},body:fi.blob}).then(function(r){
  return r.text().then(function(t){if(!r.ok)throw {s:r.status,t:t};return {path:path,url:SB_URL+'/storage/v1/object/public/platform-logos/'+path,mime:fi.mime}});
 });
}
function plgRmObj(path,tok){
 if(!path||typeof path!=='string')return Promise.resolve();
 return fetch(SB_URL+'/storage/v1/object/platform-logos/'+path,{method:'DELETE',headers:{apikey:SB_KEY,Authorization:'Bearer '+tok}}).catch(function(){});
}
function plgRest(method,q,body,tok,pref){
 var h=catHeaders(tok);if(pref)h.Prefer=pref;
 return fetch(SB_URL+'/rest/v1/platform_logos'+q,{method:method,headers:h,body:body?JSON.stringify(body):undefined}).then(function(r){
  return r.text().then(function(t){if(!r.ok)throw {s:r.status,t:t};return t?JSON.parse(t):[]});
 });
}
function plgFail(e){PLG.busy=false;plgMsg(e&&e.s!==undefined?plgErr(e.s,e.t):(typeof e==='string'&&e!=='perm'?e:'تعذر تنفيذ العملية.'),'err')}

function plgTabImg(id){var p=PLG.ok?PLG.by[id]:null;return p&&p.is_active&&plgUrl(p.logo_url)?'<img class="plg" src="'+esc(plgSrc(p))+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">':''}
function plgPathFree(path,exceptId){return !PLG.rows.some(function(r){return r.id!==exceptId&&r.logo_path===path})}
function plgUsed(p){return ITEMS.filter(function(o){return Array.isArray(o.plats)&&o.plats.length?o.plats.indexOf(p.slug)>-1:o.c===p.slug}).length}
function plgPatch(p,body,okMsg){
 if(!isAdmin())return toast(NOPERM);
 if(PLG.busy)return;PLG.busy=true;plgMsg('جاري الحفظ...');
 guard('admin').then(sbTok).then(function(tok){return plgRest('PATCH','?id=eq.'+p.id,body,tok)}).then(function(){PLG.busy=false;plgMsg(okMsg,'ok');plgLoad()}).catch(plgFail);
}
function plgRemove(p){
 if(!isAdmin())return toast(NOPERM);
 if(PLG.busy)return;PLG.busy=true;plgMsg('جاري حذف الشعار...');
 guard('admin').then(sbTok).then(function(tok){return plgRest('DELETE','?id=eq.'+p.id,null,tok).then(function(){return p.logo_path&&plgPathFree(p.logo_path,p.id)?plgRmObj(p.logo_path,tok):0})}).then(function(){PLG.busy=false;plgMsg('تم حذف الشعار ✅ (القسم كما هو)','ok');plgLoad()}).catch(plgFail);
}
var CATLG={file:null,pick:null,url:null};
function catLgSlug(){var e=document.getElementById('catId');return e?e.value.trim().toLowerCase():''}
function catLgPvDraw(){
 var pv=document.getElementById('catLgPv'),tx=document.getElementById('catLgTx');if(!pv||!tx)return;
 var src=null,txt='بدون شعار';
 if(CATLG.url){src=CATLG.url;txt='شعار جديد (يُحفظ مع القسم)'}
 else if(CATLG.pick&&plgUrl(CATLG.pick.logo_url)){src=CATLG.pick.logo_url;txt='شعار مختار (يُحفظ مع القسم)'}
 else{var p=PLG.ok?PLG.by[catLgSlug()]:null;if(p&&plgUrl(p.logo_url)){src=p.logo_url;txt=p.is_active?'الشعار الحالي':'الشعار الحالي (مخفي)'}}
 if(src){pv.src=src;pv.style.display='block'}else{pv.removeAttribute('src');pv.style.display='none'}
 tx.textContent=txt;
}
function catLgClearPending(){
 if(CATLG.url){try{URL.revokeObjectURL(CATLG.url)}catch(e){}}
 CATLG.file=null;CATLG.pick=null;CATLG.url=null;
 var f=document.getElementById('catLgF');if(f)f.value='';
 catLgPvDraw();
}
function catLgTake(){var r={file:CATLG.file,pick:CATLG.pick};CATLG.file=null;CATLG.pick=null;if(CATLG.url){try{URL.revokeObjectURL(CATLG.url)}catch(e){}CATLG.url=null}var f=document.getElementById('catLgF');if(f)f.value='';return r}
function catLgFileChosen(){
 var f=document.getElementById('catLgF').files[0];if(!f)return;
 plgCheckFile(f).then(function(fi){catLgClearPending();CATLG.file=fi;CATLG.url=URL.createObjectURL(fi.blob);catLgPvDraw();plgMsg('')},function(m){document.getElementById('catLgF').value='';plgMsg(m,'err')});
}
function plgPicker(box,onPick){
 if(box.style.display==='flex'){box.style.display='none';return}
 box.innerHTML='';
 var seen={},n=0;
 PLG.rows.forEach(function(p){
  if(!plgUrl(p.logo_url)||seen[p.logo_url])return;seen[p.logo_url]=1;n++;
  var b=document.createElement('button');b.type='button';b.className='plgc';b.title=plgName(p);
  var im=document.createElement('img');im.src=plgSrc(p);im.alt='';im.referrerPolicy='no-referrer';b.appendChild(im);
  var t=document.createElement('span');t.textContent=plgName(p);b.appendChild(t);
  b.onclick=function(){box.style.display='none';onPick(p)};box.appendChild(b);
 });
 if(!n)box.textContent='لا توجد شعارات في المكتبة بعد. ارفع أول شعار.';
 box.style.display='flex';
}
function catLgPickOpen(){plgPicker(document.getElementById('catLgPick'),function(p){catLgClearPending();CATLG.pick=p;catLgPvDraw()})}
function catLgApply(slug,ar,en,lg,okMsg){
 if(!isAdmin())return;
 var old=PLG.ok?PLG.by[slug]:null;
 if(!lg||(!lg.file&&!lg.pick)){
  if(old&&(old.name!==ar||(old.name_en||'')!==en)){
   guard('admin').then(sbTok).then(function(tok){return plgRest('PATCH','?id=eq.'+old.id,{name:ar,name_en:en||null},tok)}).then(function(){plgLoad()}).catch(function(){});
  }
  return;
 }
 if(PLG.busy)return;PLG.busy=true;plgMsg('جاري حفظ الشعار...');
 var up=null;
 guard('admin').then(sbTok).then(function(tok){
  var step=lg.file?plgUpload(slug,lg.file,tok).then(function(u){up=u;return u}):Promise.resolve({url:lg.pick.logo_url,path:lg.pick.logo_path,mime:lg.pick.logo_mime});
  return step.then(function(u){
   return plgRest('POST','?on_conflict=slug',{slug:slug,name:ar,name_en:en||null,logo_url:u.url,logo_path:u.path||null,logo_mime:u.mime||null},tok,'resolution=merge-duplicates,return=representation').catch(function(e){if(up)plgRmObj(up.path,tok);throw e}).then(function(){
    if(old&&old.logo_path&&old.logo_path!==u.path&&plgPathFree(old.logo_path,old.id))return plgRmObj(old.logo_path,tok);
   });
  });
 }).then(function(){PLG.busy=false;plgMsg(okMsg||'تم حفظ الشعار ✅','ok');plgLoad()}).catch(plgFail);
}
function catLgControls(w,slug,ar,en){
 var p=PLG.ok?PLG.by[slug]:null;
 var row=document.createElement('div');row.className='plgr';row.dataset.s=slug;
 if(p&&plgUrl(p.logo_url)){var im=document.createElement('img');im.src=plgSrc(p);im.alt='';im.referrerPolicy='no-referrer';row.appendChild(im)}
 else{var nb=document.createElement('span');nb.textContent='بدون شعار';nb.style.cssText='font-size:11px;color:var(--mu)';row.appendChild(nb)}
 if(p&&plgUrl(p.logo_url)&&!p.is_active){var hb=document.createElement('span');hb.textContent='الشعار مخفي';hb.style.cssText='font-size:11px;color:#f59e0b';row.appendChild(hb)}
 var n=PLG.ok?ITEMS.filter(function(o){return o.c===slug}).length:0;
 var meta=document.createElement('span');meta.style.cssText='font-size:11px;color:var(--mu)';meta.textContent=n+' لعبة';row.appendChild(meta);
 var fi=document.createElement('input');fi.type='file';fi.accept='image/png,image/webp,image/gif,image/jpeg';fi.style.display='none';
 fi.onchange=function(){var f=fi.files[0];fi.value='';if(!f)return;plgCheckFile(f).then(function(c){catLgApply(slug,ar,en,{file:c},p?'تم تغيير الشعار ✅':'تم رفع الشعار ✅')},function(m){plgMsg(m,'err')})};
 row.appendChild(fi);
 var b1=document.createElement('button');b1.type='button';b1.className='btn g';b1.textContent=p&&plgUrl(p.logo_url)?'تغيير الشعار':'رفع شعار';b1.onclick=function(){fi.click()};row.appendChild(b1);
 var box=document.createElement('div');box.style.cssText='display:none;flex-wrap:wrap;gap:6px';
 var b2=document.createElement('button');b2.type='button';b2.className='btn g';b2.textContent='اختيار موجود';b2.onclick=function(){plgPicker(box,function(q){catLgApply(slug,ar,en,{pick:q},'تم تعيين الشعار ✅')})};row.appendChild(b2);
 if(p&&plgUrl(p.logo_url)){
  var b3=document.createElement('button');b3.type='button';b3.className='btn g';b3.textContent=p.is_active?'إخفاء الشعار':'إظهار الشعار';b3.onclick=function(){plgPatch(p,{is_active:!p.is_active},p.is_active?'تم إخفاء الشعار':'تم إظهار الشعار')};row.appendChild(b3);
 }
 if(p){var b4=document.createElement('button');b4.type='button';b4.className='btn d';b4.textContent='حذف الشعار';b4.onclick=function(){arm(b4,function(){plgRemove(p)})};row.appendChild(b4)}
 w.appendChild(row);w.appendChild(box);
}
function catLgDecorate(){
 var el=document.getElementById('catList');if(!el||!isAdmin())return;
 var lis=[].slice.call(el.children).filter(function(c){return c.className==='li'});
 lis.forEach(function(li,i){var c=CAT_ROWS[i];if(!c)return;var w=document.createElement('div');w.className='catw';el.replaceChild(w,li);w.appendChild(li);catLgControls(w,c.slug,c.name_ar,c.name_en)});
 if(PLG.err){var n=document.createElement('div');n.id='plgErrNote';n.style.cssText='font-size:12px;color:#ff7b7b';n.textContent='تعذر تحميل مكتبة الشعارات. نفّذ ملف platform_logos.sql في Supabase.';el.insertBefore(n,el.firstChild)}
}
var _plgDCL=drawCategoryList;drawCategoryList=function(){var r=_plgDCL.apply(this,arguments);try{catLgDecorate()}catch(e){}return r};
var _plgEC=editCategory;editCategory=function(){var r=_plgEC.apply(this,arguments);try{catLgClearPending()}catch(e){}return r};
document.addEventListener('input',function(e){if(e.target&&e.target.id==='catId')catLgPvDraw()});
function plgDraw(){try{if(isAdmin())drawCategoryList();catLgPvDraw()}catch(e){}}
var _plgOA=openAdm;openAdm=function(){var r=_plgOA.apply(this,arguments);try{if(isAdmin())plgLoad()}catch(e){}return r};
var GF_PLAT={ps5:1,ps4:1,ps3:1,ps2:1,ps1:1,psp:1,pc:1,x360:1};
var GF_GENRE_AR={'Point-and-click':'اضغط وانقر','Fighting':'قتال','Shooter':'تصويب','Music':'موسيقى','Platform':'منصات','Puzzle':'ألغاز','Racing':'سباقات','Real Time Strategy (RTS)':'استراتيجية آنية','Role-playing (RPG)':'لعب أدوار','Simulator':'محاكاة','Sport':'رياضة','Strategy':'استراتيجية','Turn-based strategy (TBS)':'استراتيجية بالأدوار','Tactical':'تكتيكية',"Hack and slash/Beat 'em up":'قتال بالسيوف / ضرب','Quiz/Trivia':'أسئلة ومعلومات','Pinball':'بينبول','Adventure':'مغامرات','Indie':'مستقلة','Arcade':'أركيد','Visual Novel':'رواية بصرية','Card & Board Game':'ورق ولوحية','MOBA':'MOBA'};
function gfName(){return $('fnE').value.trim()||$('fnA').value.trim()}
function gfShow(m,k){var e=$('gfMsg');if(!e)return;if(!m){e.style.display='none';e.textContent='';return}e.style.display='block';e.textContent=m;e.style.color=k==='ok'?'#22c55e':k==='err'?'#f87171':k==='warn'?'#f59e0b':'var(--mu)'}
function gfCands(list){var e=$('gfCands');if(!e)return;e.innerHTML='';GF.ids=list||[];if(!list||!list.length){e.style.display='none';return}e.style.display='flex';var t=document.createElement('div');t.style.cssText='flex-basis:100%;font-size:12px;color:var(--mu)';t.textContent='وُجدت عدة نسخ مؤكدة، اختر النسخة والمنطقة الصحيحة:';e.appendChild(t);list.forEach(function(x,i){var b=document.createElement('button');b.type='button';b.className='btn g';b.style.cssText='padding:6px 10px;font-size:13px';b.dir='ltr';b.textContent=(x.region?x.region+' · ':'')+x.cusa+(x.size?' · '+x.size:'');b.onclick=function(){gfPick(i,b)};e.appendChild(b)})}
function gfPick(i,btn){var x=GF.ids[i];if(!x||!isStaff())return;$('fcn').value=x.cusa;if(x.region)$('frg').value=x.region;if(x.size){var fz=$('fs');if(!fz.value.trim()||fz.value===GF.autoSize){fz.value=x.size;GF.autoSize=x.size}}var bs=$('gfCands').querySelectorAll('button');for(var k=0;k<bs.length;k++)bs[k].classList.remove('sel');if(btn)btn.classList.add('sel');toast('تم اختيار '+x.cusa)}
function gfUI(){var b=$('gfBox');if(!b)return;var show=isStaff()&&gfName().length>1;b.style.display=show?'flex':'none';if(!show){gfShow('');gfCands(null)}}
function gfClean(d){
 var yr=String(d.year||''),now=new Date().getFullYear();if(!/^\d{4}$/.test(yr)||+yr<1970||+yr>now+2)yr='';
 var gs=(Array.isArray(d.genres)?d.genres:[]).filter(function(x){return typeof x==='string'&&x.length&&x.length<=60}).slice(0,6).map(function(x){return GF_GENRE_AR[x]||x});
 var mode=['single','multi','both'].indexOf(d.mode)>-1?d.mode:'';
 var ids=(Array.isArray(d.ids)?d.ids:[]).filter(function(x){return x&&/^(CUSA|PPSA)-\d{5}$/.test(x.cusa)&&['','USA','EUR','ASIA','JPN'].indexOf(x.region||'')>-1}).slice(0,8).map(function(x){return {cusa:x.cusa,region:x.region||'',size:gfSize(x.size)}});
 var ver=/^[0-9A-Za-z.\-_ ]{1,20}$/.test(String(d.version||''))?String(d.version):'';
 var fmt=/^[0-9A-Za-z.\-_ ]{1,20}$/.test(String(d.format||''))?String(d.format):'';
 var ds=typeof d.desc_ar==='string'?d.desc_ar.trim().slice(0,1500):'';
 if((ds.match(/[؀-ۿ]/g)||[]).length<20)ds='';
 var cv=d.cover&&typeof d.cover.data_url==='string'&&d.cover.data_url.length<3000000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(d.cover.data_url)?d.cover.data_url:'';
 var dg=typeof d.diag==='string'?d.diag.replace(/[^\x20-\x7e]/g,'').slice(0,700):'';
 return {yr:yr,gs:gs,mode:mode,ids:ids,ver:ver,fmt:fmt,size:gfSize(d.size),desc:ds,cover:cv,dg:dg};
}
function gfApply(d){
 var st=d&&d.status;
 if(st==='ambiguous'){gfShow('وُجدت أكثر من لعبة بنفس الاسم، لذلك لم تُملأ أي حقول. اكتب الاسم الكامل كما في المتجر ثم أعد المحاولة.','warn');return}
 if(st!=='ok'){gfShow('لم يتم العثور على معلومات مؤكدة لهذه اللعبة. جرّب الاسم الإنجليزي الرسمي كما في المتجر، أو أكمل الحقول يدوياً.','warn');return}
 var c=gfClean(d),filled=[],kept=[],none=[],multi=c.ids.length>1;
 function put(id,v,label){var el=$(id);if(!v){none.push(label);return}var cur=el.value.trim();if(cur){if(cur!==String(v))kept.push(label);return}el.value=v;filled.push(label)}
 put('fgenres',c.gs.join('، '),'نوع اللعبة');
 put('fmode',c.mode,'تصنيف اللعب (فردي/جماعي)');
 put('fyr',c.yr,'سنة الإصدار');
 put('fgv',c.ver,'رقم النسخة (إصدار اللعبة)');
 put('ffm',c.fmt,'صيغة اللعبة');
 if(c.ids.length===1){put('fcn',c.ids[0].cusa,'عنوان اللعبة (CUSA)');put('frg',c.ids[0].region,'المنطقة')}
 else if(multi){gfCands(c.ids)}
 else{none.push('المنطقة','عنوان اللعبة (CUSA)')}
 var szv=c.size||(c.ids.length===1?c.ids[0].size:''),SZL='الحجم (حجم التحميل حسب المتجر)';
 put('fs',szv,SZL);
 if(filled.indexOf(SZL)>-1)GF.autoSize=szv;
 put('fd',c.desc,'الوصف العربي');
 var coverTodo=false;
 if(c.cover){if(gfHasImg())kept.push('صورة الغلاف');else coverTodo=true}
 else if(d.cover_note==='not_portrait')none.push('صورة الغلاف (المتوفر ليس عمودياً)');
 else none.push(d.cover_note==='fetch_failed'?'صورة الغلاف (تعذر تنزيلها من IGDB)':'صورة الغلاف (لم يُرجع IGDB غلافاً لهذه اللعبة؛ هذا لا يعني أنه غير موجود)');
 var parts=[];
 if(filled.length)parts.push('✅ تم جلب المعلومات وملء: '+filled.join('، ')+'.\nراجعها وعدّلها قبل الحفظ.');
 else if(!multi)parts.push('لم تُملأ حقول جديدة.');
 if(multi)parts.push('اختر النسخة/المنطقة من الأزرار أدناه.');
 if(filled.indexOf('الوصف العربي')>-1)parts.push('مصدر الوصف: '+(d.desc_source==='mt'?'ترجمة آلية لملخص IGDB الإنجليزي، راجع الصياغة وصحّحها قبل الحفظ':d.desc_source==='steam'?'متجر Steam (عربي)':'متجر PlayStation (عربي)')+'.');
 if(c.cover&&d.cover_note==='steam')parts.push('مصدر الغلاف: Steam (لم يتوفر غلاف عمودي في IGDB لهذه اللعبة).');
 if(none.length)parts.push('لم تتوفر معلومة مؤكدة (تُركت فارغة): '+none.join('، ')+'.');
 if(none.length&&c.dg)parts.push('تشخيص (للمطوّر): '+c.dg);
 if(kept.length)parts.push('لم تُستبدل لأنها مملوءة ومختلفة: '+kept.join('، ')+'.');
 var msg=parts.join('\n'),kk=(filled.length||multi||coverTodo)?'ok':'warn',n0=gfName(),ed0=editing,seq=GF.seq;
 gfShow(msg+(coverTodo?'\n⏳ جاري تجهيز صورة الغلاف...':''),kk);
 if(coverTodo)gfCover(c.cover,function(){return seq===GF.seq&&gfName()===n0&&editing===ed0&&isStaff()},function(res,w,h){
  if(res==='stale')return;
  var t=res==='ok'?'✅ تم تجهيز صورة الغلاف ('+w+'×'+h+') وستُرفع عند الحفظ.':res==='kept'?'صورة الغلاف: لم تُستبدل لأنها مملوءة.':res==='landscape'?'صورة الغلاف: غير عمودية فلم تُستخدم.':'تعذر تجهيز صورة الغلاف.';
  gfShow(msg+'\n'+t,(res==='ok'||filled.length||multi)?'ok':'warn');
  if(res==='ok')toast('تم تجهيز الغلاف ✅')
 });
}
function gfFetch(){
 if(!isStaff())return toast(NOPERM);
 if(GF.busy)return;
 var n=gfName(),cat=$('fc').value;
 if(n.length<2)return toast('اكتب اسم اللعبة أولاً');
 if(!GF_PLAT[cat]){gfShow('جلب المعلومات متاح لأقسام الألعاب فقط.','warn');return}
 if(!SB_URL){gfShow('يلزم ربط قاعدة البيانات (Supabase) لتفعيل جلب المعلومات.','warn');return}
 GF.busy=true;GF.seq++;$('gfBtn').disabled=true;gfCands(null);
 gfShow('⏳ جاري البحث عن معلومات اللعبة...','');
 guard('staff').then(sbTok).then(function(tok){
  return fetch(SB_URL+'/functions/v1/'+GF_FN,{method:'POST',headers:sbH(tok),body:JSON.stringify({name:n,platform:cat})});
 }).then(function(r){
  return r.text().then(function(t){var j=null;try{j=JSON.parse(t)}catch(e){}if(!r.ok)throw {http:r.status,j:j};return j});
 }).then(function(d){
  if(gfName()!==n||$('fc').value!==cat){gfShow('تغيّر الاسم أو القسم أثناء البحث؛ اضغط «جلب المعلومات» مرة أخرى.','warn');return}
  gfApply(d);
 }).catch(function(e){
  if(e==='perm'){gfShow('');return}
  if(e==='exp'||e==='no'){gfShow('انتهت الجلسة؛ سجّل دخولك من جديد ثم أعد المحاولة.','err');return}
  if(e&&e.http){
   var code=e.j&&e.j.error;
   if(e.http===401||e.http===403)gfShow('ليست لديك صلاحية لاستخدام جلب المعلومات.','err');
   else if(e.http===404)gfShow('دالة جلب المعلومات غير منشورة بعد على Supabase ('+GF_FN+').','err');
   else if(code==='not_configured')gfShow('لم يتم إعداد مفاتيح البحث على الخادم بعد (IGDB). راجع خطوات الإعداد.','err');
   else if(code==='igdb_auth_failed')gfShow('مفاتيح IGDB موجودة لكن Twitch رفضها'+(e.j&&e.j.detail?' ('+e.j.detail+')':'')+'. تحقق من Client ID وClient Secret في Supabase.','err');
   else if(e.http===429)gfShow('محاولات كثيرة خلال وقت قصير؛ انتظر قليلاً ثم أعد المحاولة.','warn');
   else gfShow('تعذر جلب المعلومات حالياً (رمز '+e.http+'). يمكنك إكمال الحقول يدوياً.','err');
   return;
  }
  console.error('ZERO '+GF_FN+' error:',e);
  gfShow('تعذر الاتصال بخدمة جلب المعلومات. تحقق من الإنترنت أو أكمل الحقول يدوياً.\nإن استمر الخطأ: تأكد أن الدالة '+GF_FN+' منشورة بكودها الكامل (يحتوي Deno.serve)، وأن ALLOWED_ORIGIN هو https://zero3p.github.io بدون / في النهاية.','err');
 }).then(function(){GF.busy=false;var b=$('gfBtn');if(b)b.disabled=false});
}
(function(){
 ['fnE','fnA'].forEach(function(id){var el=$(id);if(el)el.addEventListener('input',gfUI)});
 var fc=$('fc');if(fc)fc.addEventListener('change',function(){gfShow('');gfCands(null)});
 /* نغلّف الدالتين دون تغيير سلوكهما: تحديث ظهور الزر بعد التعديل/المسح */
 var _re=resetForm;resetForm=function(){var r=_re.apply(this,arguments);try{gfShow('');gfCands(null);gfUI();gfPrevSync();gfVReset();plgSet([])}catch(e){}return r};
 var _ed=editItem;editItem=function(){var r=_ed.apply(this,arguments);try{gfShow('');gfCands(null);gfUI()}catch(e){}return r};
})();
/* ===== مراقبة الموقع (للمالك) + فحص الروابط (للأدمن والمشرف) ===== */
var ZMX={rows:[],n:0,busy:false};
var LC={rows:{},busy:false};
var ZM_KIND={supabase:'اتصال Supabase',edge_function:'Edge Function',upload:'رفع ملف',save:'حفظ بيانات',load:'تحميل بيانات',image:'تحميل صورة',js_error:'خطأ JavaScript',promise:'خطأ غير معالج',broken_link:'رابط معطل',other:'أخرى'};
var ZM_HINT={
 supabase_unreachable:'تعذر الوصول إلى Supabase: تحقق أن المشروع غير متوقف (Paused) وأن الخدمة تعمل.',
 supabase_server_error:'Supabase يرجع خطأ خادم: راجع حالة المشروع وسجلات قاعدة البيانات.',
 supabase_other:'طلب إلى Supabase فشل: راجع السجلات.',
 edge_not_found:'الدالة غير منشورة أو اسمها في الموقع لا يطابق اسمها في Supabase.',
 edge_unauthorized:'رُفض الطلب: انتهت الجلسة أو خيار Verify JWT يحتاج ضبطاً.',
 edge_server_error:'الدالة أرجعت خطأ داخلياً: راجع Logs الخاصة بها في Supabase.',
 edge_unreachable:'تعذر الوصول إلى الدالة: تحقق من نشرها ومن CORS.',
 edge_other:'فشل استدعاء الدالة: راجع Logs الخاصة بها.',
 upload_failed:'فشل رفع ملف: راجع سياسات bucket وحجم الملف.',
 save_denied:'رُفض الحفظ: سياسات RLS أو انتهت الجلسة.',
 save_invalid:'بيانات الحفظ مرفوضة: عمود ناقص أو قيمة غير صالحة.',
 save_failed:'فشل حفظ البيانات: راجع سجلات قاعدة البيانات.',
 load_failed:'فشل تحميل البيانات: راجع اتصال Supabase وسياسات القراءة.',
 image_failed:'صورة لا تُحمَّل: الرابط محذوف أو الملف غير عام.',
 js_error:'خطأ برمجي في الواجهة: راجع الموقع المذكور وسطر الكود.',
 promise_rejection:'خطأ غير معالج في الواجهة: راجع التفاصيل.',
 broken_link:'رابط لا يعمل (اللعبة أو التحديث أو التعريب): افتح قسم فحص الروابط وصحّح الرابط يدوياً.',
 other:'غير معروف: راجع التفاصيل.'
};
var LC_FIELD={main:'رابط اللعبة',arabic_patch:'رابط التعريب',direct_pkg:'رابط PKG المباشر',update:'رابط التحديث',addon:'الإضافة',addon2:'الإضافة الثانية',save:'ملف الحفظ',license:'ملف الترخيص'};
var LC_REASON={
 file_ok:'ملف مباشر يعمل',
 page_ok:'صفحة الاستضافة تعمل (لم يُتأكد من الملف نفسه)',
 http_404:'الرابط غير موجود (404)',
 http_410:'الملف محذوف نهائياً (410)',
 http_401:'يتطلب تسجيل دخول (401) — قد يعمل عند المستخدم',
 http_403:'الموقع منع الفحص الآلي أو يتطلب صلاحية (403) — قد يعمل عند المستخدم',
 http_5xx:'خطأ في خادم الاستضافة (5xx) — قد يكون مؤقتاً، أعد الفحص لاحقاً',
 http_other:'رد غير متوقع من الخادم',
 file_removed:'صفحة الاستضافة تقول إن الملف محذوف',
 page_may_say_removed:'الصفحة قد تشير إلى حذف الملف — راجعه يدوياً',
 not_a_file:'المتوقع ملف مباشر لكن الرابط يفتح صفحة',
 size_mismatch:'حجم الملف يختلف كثيراً عن الحجم المعلن — راجعه يدوياً',
 redirected_to_home:'الرابط يحوّل إلى الصفحة الرئيسية (غالباً محذوف) — راجعه يدوياً',
 domain_not_found:'الدومين غير موجود',
 invalid_url:'صيغة الرابط غير صحيحة',
 blocked_host:'عنوان غير مسموح بفحصه',
 blocked_port:'منفذ غير مسموح بفحصه',
 timeout:'انتهت مهلة الاتصال — أعد الفحص لاحقاً',
 dns_error:'تعذر تحليل اسم الدومين — أعد الفحص لاحقاً',
 tls_error:'مشكلة في شهادة الأمان (SSL) للموقع',
 network_error:'تعذر الاتصال بالموقع',
 too_many_redirects:'تحويلات كثيرة جداً',
 budget_exceeded:'لم يُفحص بسبب ضيق الوقت — أعد الفحص'
};
var LC_ST={ok:'✅ يعمل',broken:'❌ لا يعمل',unverified:'⚠️ تعذر التأكد'};
function zmTime(s){try{return new Date(s).toLocaleString('ar-IQ')}catch(e){return String(s||'')}}
function fnCall(name,body,level){
 return guard(level).then(sbTok).then(function(tok){
  return fetch(SB_URL+'/functions/v1/'+name,{method:'POST',headers:sbH(tok),body:JSON.stringify(body)})
 }).then(function(r){
  return r.text().then(function(t){var j=null;try{j=JSON.parse(t)}catch(e){}if(!r.ok)throw {http:r.status,j:j};return j})
 })
}
function boxMsg(id,m,k){var e=$(id);if(!e)return;if(!m){e.style.display='none';e.textContent='';return}e.style.display='block';e.textContent=m;e.style.color=k==='ok'?'#22c55e':k==='err'?'#f87171':k==='warn'?'#f59e0b':'var(--mu)'}
function fnErr(e,name){
 if(e==='perm')return '';
 if(e==='exp'||e==='no')return 'انتهت الجلسة؛ سجّل دخولك من جديد.';
 if(e&&e.http===404)return 'الدالة '+name+' غير منشورة بعد على Supabase.';
 if(e&&(e.http===401||e.http===403))return 'ليست لديك صلاحية لهذا الإجراء.';
 if(e&&e.http===429)return 'محاولات كثيرة؛ انتظر قليلاً ثم أعد المحاولة.';
 if(e&&e.http)return 'تعذر تنفيذ الطلب (رمز '+e.http+(e.j&&e.j.error?': '+e.j.error:'')+').';
 return 'تعذر الوصول إلى الدالة '+name+'. الأرجح أن المتصفح رفض الطلب بسبب CORS: تأكد أن ALLOWED_ORIGIN في Supabase هو https://zero3p.github.io بدون شرطة / في النهاية، وأن الدالة محدّثة بآخر نسخة، ثم أعد المحاولة. وإن لم يكن ذلك فتحقق من الإنترنت.'
}
/* ---- مراقبة الأخطاء (المالك فقط) ---- */
function zmMsg(m,k){boxMsg('zmMsg',m,k)}
function zmLoad(silent){
 if(!SB_URL||!isAdmin()||!$('zmBox'))return;
 var f=$('zmFilter');
 fnCall('report-error',{action:'list',status:f&&f.value==='all'?'all':'new'},'admin').then(function(d){
  ZMX.rows=d.rows||[];ZMX.n=+d.new_count||0;zmMsg('');zmDraw();
  var prev=0;try{prev=+localStorage.getItem('zmSeen')||0}catch(e){}
  if(silent&&ZMX.n>prev)toast('⚠️ أخطاء جديدة في الموقع: '+ZMX.n);
  try{localStorage.setItem('zmSeen',String(ZMX.n))}catch(e){}
 }).catch(function(e){
  var t=fnErr(e,'report-error');if(t)zmMsg(t+' وتأكد من تشغيل ملف SQL.','err')
 })
}
function zmDraw(){
 var b=$('zmBadge');if(b){b.textContent=ZMX.n?(ZMX.n+' جديد'):'';b.style.display=ZMX.n?'inline-block':'none'}
 var l=$('zmList');if(!l)return;
 if(!ZMX.rows.length){l.innerHTML='<div style="font-size:13px;color:var(--mu)">لا توجد أخطاء مسجلة 🎉</div>';return}
 l.innerHTML=ZMX.rows.map(function(r){
  var done=r.status==='resolved',kd=ZM_KIND[r.kind]||r.kind;
  var hint=ZM_HINT[r.hint]||'';
  var det=[r.detail?esc(r.detail):'',r.ua?'UA: '+esc(r.ua):'','أول ظهور: '+esc(zmTime(r.first_seen)),done&&r.resolved_at?'عولج: '+esc(zmTime(r.resolved_at)):''].filter(Boolean).join('\n');
  return '<div style="border:1px solid var(--bd);border-radius:10px;padding:8px 10px;background:var(--card);display:flex;flex-direction:column;gap:5px">'
   +'<div style="display:flex;gap:6px;align-items:center;justify-content:space-between"><b style="font-size:13px">'+esc(kd)+(r.severity==='important'?' ⚠️':'')+'</b><span style="font-size:11px;padding:2px 8px;border-radius:99px;border:1px solid var(--bd);color:'+(done?'#22c55e':'#f59e0b')+'">'+(done?'تمت المعالجة':'جديد')+'</span></div>'
   +'<div style="font-size:12px;color:var(--mu)">'+esc(zmTime(r.last_seen))+' · '+esc(r.location||'-')+' · ×'+esc(r.count)+'</div>'
   +'<div dir="auto" style="font-size:13px;word-break:break-word">'+esc(r.message)+'</div>'
   +'<details><summary style="cursor:pointer;font-size:12px">التفاصيل والسبب المحتمل</summary>'
   +(hint?'<div style="font-size:12px;margin:6px 0;color:var(--mu)">السبب المحتمل: '+esc(hint)+'</div>':'')
   +'<pre dir="ltr" style="white-space:pre-wrap;word-break:break-word;font-size:11px;margin:6px 0 0;color:var(--mu)">'+det+'</pre></details>'
   +'<div class="r2"><button class="btn g" type="button" style="padding:5px 12px;font-size:12px" onclick="zmResolve('+(+r.id)+','+(done?'false':'true')+')">'+(done?'إعادة فتح':'تمت المعالجة')+'</button></div></div>'
 }).join('')
}
function zmResolve(id,done){
 fnCall('report-error',{action:'resolve',id:String(id),resolved:!!done},'admin').then(function(){zmLoad()}).catch(function(e){var t=fnErr(e,'report-error');if(t)zmMsg(t,'err')})}
/* ---- فحص الروابط (الأدمن والمشرف) ---- */
function lcMsg(m,k){boxMsg('lcMsg',m,k)}
function lcKey(r){return r.item_id+'|'+r.field+'|'+r.url}
function lcMerge(rows){
 var ids={};rows.forEach(function(r){ids[String(r.item_id)]=1});
 Object.keys(LC.rows).forEach(function(k){if(ids[LC.rows[k].item_id])delete LC.rows[k]});
 rows.forEach(function(r){
  var x={item_id:String(r.item_id),game:r.game||'',field:r.field,label:r.label||'',url:r.url,status:r.status,http:r.http!=null?r.http:(r.http_status||0),reason:r.reason||'',kind:r.kind||'',at:r.checked_at||new Date().toISOString()};
  LC.rows[lcKey(x)]=x
 })
}
function lcSummary(rows){
 var c={ok:0,broken:0,unverified:0};rows.forEach(function(r){c[r.status]=(c[r.status]||0)+1});
 return 'يعمل: '+c.ok+' · لا يعمل: '+c.broken+' · تعذر التأكد: '+c.unverified
}
function lcDraw(){
 var l=$('lcList');if(!l)return;
 var f=$('lcFilter'),bad=!f||f.value!=='all';
 var rows=Object.keys(LC.rows).map(function(k){return LC.rows[k]});
 var rank={broken:0,unverified:1,ok:2};
 var show=rows.filter(function(r){return !bad||r.status!=='ok'}).sort(function(a,b){return (rank[a.status]-rank[b.status])||String(a.game).localeCompare(String(b.game))});
 if(!rows.length){l.innerHTML='<div style="font-size:13px;color:var(--mu)">لا توجد نتائج محفوظة بعد. اضغط «فحص كل الألعاب» أو زر 🔗 بجانب لعبة.</div>';return}
 if(!show.length){l.innerHTML='<div style="font-size:13px;color:#22c55e">لا توجد مشاكل في الروابط المفحوصة ✅</div>';return}
 l.innerHTML=show.slice(0,200).map(function(r){
  var lab=LC_FIELD[r.field]||r.label||r.field,col=r.status==='ok'?'#22c55e':r.status==='broken'?'#f87171':'#f59e0b';
  var u=/^https?:\/\//i.test(r.url)?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer" style="color:inherit">'+esc(r.url)+'</a>':esc(r.url);
  return '<div style="border:1px solid var(--bd);border-radius:10px;padding:8px 10px;background:var(--card);display:flex;flex-direction:column;gap:3px;font-size:13px">'
   +'<div style="display:flex;justify-content:space-between;gap:8px"><b>'+esc(r.game)+'</b><span style="color:'+col+';white-space:nowrap">'+LC_ST[r.status]+'</span></div>'
   +'<div style="color:var(--mu);font-size:12px">'+esc(lab)+(r.http?' · HTTP '+esc(r.http):'')+' · '+esc(zmTime(r.at))+'</div>'
   +'<div dir="ltr" style="font-size:12px;word-break:break-all;color:var(--mu)">'+u+'</div>'
   +'<div>'+esc(LC_REASON[r.reason]||r.reason)+'</div>'+(r.status!=='ok'&&isStaff()?'<div style="display:flex;justify-content:flex-end;margin-top:4px"><button class="btn g" type="button" style="padding:4px 12px;min-width:0" onclick="lcEdit(\''+esc(String(r.item_id))+'\')">✏️ تعديل اللعبة</button></div>':'')+'</div>'
 }).join('')+(show.length>200?'<div style="font-size:12px;color:var(--mu)">يُعرض أول 200 نتيجة فقط.</div>':'')
}
function lcLoad(silent){
 if(!SB_URL||!isStaff()||!$('lcBox'))return;
 fnCall('check-links',{action:'list'},'staff').then(function(d){
  LC.rows={};lcMerge(d.rows||[]);lcDraw()
 }).catch(function(e){
  if(silent)return;var t=fnErr(e,'check-links');if(t)lcMsg(t+' وتأكد من تشغيل ملف SQL.','err')
 })
}
function lcIdx(id){for(var i=0;i<ITEMS.length;i++){if(ITEMS[i]&&ITEMS[i]._id!=null&&String(ITEMS[i]._id)===String(id))return i}return -1}
function lcEdit(id){
 if(!isStaff())return toast(NOPERM);
 if(!/^\d{1,15}$/.test(String(id)))return;
 var k=lcIdx(id);
 if(k<0)return toast('اللعبة غير موجودة أو تم حذفها، حدّث الصفحة');
 LC.editId=String(id);
 editItem(k);
 toast('تم فتح اللعبة للتعديل. بعد الحفظ يُعاد فحصها تلقائياً')
}
function lcAfterSave(id){
 if(id==null||LC.editId==null||String(id)!==String(LC.editId))return;
 LC.editId=null;
 setTimeout(function(){var k=lcIdx(id);if(k>-1)lcOne(k)},700)
}
function lcOne(k){
 var o=ITEMS[k];
 if(!isStaff())return toast(NOPERM);
 if(!SB_URL)return toast('يلزم ربط Supabase لفحص الروابط');
 if(!o||o._id==null)return toast('احفظ اللعبة أولاً ثم افحص روابطها');
 if(LC.busy)return toast('هناك فحص جارٍ، انتظر لحظة');
 LC.busy=true;lcMsg('⏳ جاري فحص روابط «'+(o.a||o.n)+'»...','');
 fnCall('check-links',{item_id:String(o._id)},'staff').then(function(d){
  var rs=d.results||[];lcMerge(rs);lcDraw();
  lcMsg(rs.length?('نتيجة «'+(o.a||o.n)+'»: '+lcSummary(rs)):'لا توجد روابط تحميل في هذه اللعبة.',rs.length?'ok':'warn')
 }).catch(function(e){var t=fnErr(e,'check-links');if(t)lcMsg(t,'err')}).then(function(){LC.busy=false})
}
function lcAll(){
 if(!isStaff())return toast(NOPERM);
 if(!SB_URL)return toast('يلزم ربط Supabase لفحص الروابط');
 if(LC.busy)return toast('هناك فحص جارٍ، انتظر لحظة');
 LC.busy=true;
 var off=0,tot=0,all=[];
 (function step(){
  fnCall('check-links',{offset:off,limit:4},'staff').then(function(d){
   tot=d.total||tot;var rs=d.results||[];all=all.concat(rs);lcMerge(rs);lcDraw();
   off=d.next_offset||0;
   if(d.done){LC.busy=false;lcMsg('انتهى فحص '+tot+' لعبة. '+lcSummary(all),'ok');return}
   lcMsg('⏳ تم فحص '+Math.min(off,tot)+' من '+tot+' لعبة... '+lcSummary(all),'');
   setTimeout(step,900)
  }).catch(function(e){LC.busy=false;var t=fnErr(e,'check-links');if(t)lcMsg(t,'err')})
 })()
}
function lcRecheck(){
 if(!isStaff())return toast(NOPERM);
 if(LC.busy)return toast('هناك فحص جارٍ، انتظر لحظة');
 var ids={};Object.keys(LC.rows).forEach(function(k){var r=LC.rows[k];if(r.status!=='ok')ids[r.item_id]=1});
 var list=Object.keys(ids);
 if(!list.length)return lcMsg('لا توجد روابط بها مشاكل لإعادة فحصها.','warn');
 LC.busy=true;var i=0,all=[];
 (function step(){
  if(i>=list.length){LC.busy=false;lcMsg('انتهت إعادة الفحص. '+lcSummary(all),'ok');return}
  lcMsg('⏳ إعادة فحص '+(i+1)+' من '+list.length+' لعبة...','');
  fnCall('check-links',{item_id:list[i++]},'staff').then(function(d){
   var rs=d.results||[];all=all.concat(rs);lcMerge(rs);lcDraw();setTimeout(step,700)
  }).catch(function(e){LC.busy=false;var t=fnErr(e,'check-links');if(t)lcMsg(t,'err')})
 })()
}
(function(){
 var _oa=openAdm;
 openAdm=function(){var r=_oa.apply(this,arguments);try{if(isAdmin())zmLoad(true);if(isStaff())lcLoad(true)}catch(e){}return r};
 setInterval(function(){try{var a=$('adm');if(a&&a.classList.contains('on')&&isAdmin())zmLoad(true)}catch(e){}},60000);
})();
applyAdm();if(SB_URL&&sess())loadRole().then(function(){applyAdm();if(location.hash=='#admin')openAdm();if(isAdm()){drawList();loadCategories()}if(isAdmin())zmLoad(true);if(isStaff())lcLoad(true)});if(SB_URL){plgLoad();DVREADY=dvLoad().then(function(ok){DVREADYOK=ok;return ok})}else if(location.hash=='#admin')openAdm();
render();if(!SB_URL)openFromHash();
