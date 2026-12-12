/* ===== ZE ZERO sidebar (zsb): reads the site's live data (TABS / ITEMS / PROF / PLG) and calls the site's own functions. No hard-coded sections. ===== */
(function(){
'use strict';
try{
var D=document,H=D.documentElement;
function g(n){try{return window[n]}catch(e){return undefined}}
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function fn(n){return typeof window[n]==='function'}
function call(n){try{if(fn(n))window[n].apply(null,[].slice.call(arguments,1))}catch(e){console.error('zsb',n,e)}}
var ST={
ar:{menu:'القائمة',close:'إغلاق القائمة',prem:'اشتراك Premium',premSub:'بدون إعلانات + صورة شخصية لحسابك',premOn:'مشترك Premium',until:'حتى ',login:'تسجيل الدخول',signup:'حساب جديد',acct:'حسابي',guest:'زائر',guestSub:'سجّل دخولك للاستفادة من الميزات',free:'حساب مجاني',logout:'تسجيل خروج',home:'الرئيسية',fav:'المفضلة',top:'الأكثر تحميلاً',plat:'المنصات',opts:'خيارات القسم',dark:'الوضع الداكن',colors:'ألواني',adm:'لوحة الإدارة',tag:'كل ألعابك في مكان واحد',none:'لا توجد أقسام حالياً.'},
en:{menu:'Menu',close:'Close menu',prem:'Premium subscription',premSub:'No ads + a profile picture',premOn:'Premium member',until:'Until ',login:'Log in',signup:'Sign up',acct:'My account',guest:'Guest',guestSub:'Log in to unlock more features',free:'Free account',logout:'Log out',home:'Home',fav:'Favorites',top:'Most downloaded',plat:'Platforms',opts:'Section options',dark:'Dark mode',colors:'My colors',adm:'Admin panel',tag:'All your games in one place',none:'No sections yet.'}};
var I={
game:'<path d="M7 9h10a4 4 0 0 1 3.8 2.8l1 3.2a2 2 0 0 1-3.2 2l-2-1.5H7.4l-2 1.5a2 2 0 0 1-3.2-2l1-3.2A4 4 0 0 1 7 9Z"/><path d="M7 11v4M5 13h4M15.5 12.5h.01M18 14h.01"/>', menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',close:'<path d="M6 6l12 12M18 6L6 18"/>',
crown:'<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',home:'<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
heart:'<path d="M12 20s-8-4.800-9.500-9.500A5 5 0 0 1 12 7.500a5 5 0 0 1 9.500 3C20 15.200 12 20 12 20z"/>',
flame:'<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
chev:'<path d="M6 9l6 6 6-6"/>',arr:'<path d="M9 6l6 6-6 6"/>',
globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
moon:'<path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z"/>',
palette:'<path d="M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2-.6-1.200.2-2.500 1.500-2.500H17a4 4 0 0 0 4-4C21 6.500 17 3 12 3z"/><circle cx="7.500" cy="11" r="1"/><circle cx="10.500" cy="7.500" r="1"/><circle cx="15" cy="8" r="1"/>',
tg:'<path d="M21.500 3.500L2.500 10.800l5.700 2.200L10 19l3-3.500 5 3.800z"/><path d="M8.200 13l9-6.500"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
out:'<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900L7 7M17 17l2.100 2.100M4.900 19.100L7 17M17 7l2.100-2.100"/>'};
function ic(n,c){return '<svg class="zs-ic'+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+I[n]+'</svg>'}
function L(){return ST[g('lang')=='en'?'en':'ar']}
var SKIP={all:1,fav:1,'new':1,top:1,recent:1};
var root,ov,panel,burger,open=false,side='right',exp={},sig='',lastFocus=null;

function off(){try{return (fn('gpRoute')&&gpRoute())||(fn('curPg')&&curPg()==='game')}catch(e){return false}}
function counts(){
 var m={},a=g('ITEMS')||[],S=g('SEL')||[];
 for(var i=0;i<a.length;i++){var o=a[i];if(!o||o.archived)continue;var c=o.c;if(!m[c]){m[c]={all:0};S.forEach(function(s){m[c][s.id]=0})}
  m[c].all++;S.forEach(function(s){if(s.id!=='all'&&(!o.l||o.l===s.id))m[c][s.id]++})}
 return m}
function plats(){return (g('TABS')||[]).filter(function(x){return x&&x.id&&!SKIP[x.id]})}
function logo(id){var r='';try{r=(fn('plgTabImg')&&plgTabImg(id))||(fn('platformIcon')&&platformIcon(id))||''}catch(e){}return r}
function tgHref(){var a=$('tgb');return a?(a.getAttribute('href')||''):''}
function $(i){return D.getElementById(i)}
function logged(){try{return !!(fn('usSess')&&usSess())}catch(e){return false}}
function prem(){try{return !!(fn('isPrem')&&isPrem())}catch(e){return false}}

function acct(t){
 var P=g('PROF');
 if(!logged())return '<div class="zs-acct"><div class="zs-ah"><span class="zs-av">'+ic('user')+'</span><div><b>'+t.guest+'</b><small>'+t.guestSub+'</small></div></div><div class="zs-ab"><button type="button" class="zs-b zs-b1" data-a="login">'+t.login+'</button><button type="button" class="zs-b" data-a="signup">'+t.signup+'</button></div></div>';
 var nm=P&&P.username?P.username:'…',pr=prem(),av=pr&&P&&P.avatar?'<img src="'+h(P.avatar)+'" alt="">':h(String(nm).charAt(0).toUpperCase()||'•');
 var st=pr?'⭐ '+t.premOn+(P&&P.premium_until?' · '+t.until+h(String(P.premium_until).slice(0,10)):''):t.free;
 return '<div class="zs-acct"><div class="zs-ah"><span class="zs-av">'+av+'</span><div><b>'+h(nm)+'</b><small>'+st+'</small></div></div><div class="zs-ab"><button type="button" class="zs-b" data-a="acct">'+ic('user')+t.acct+'</button><button type="button" class="zs-b" data-a="logout">'+ic('out')+t.logout+'</button></div></div>'}

function draw(cn){
 var t=L(),lg=g('lang')=='en'?'en':'ar',tb=g('tab'),sb=g('sub'),sr=g('srt'),pg='';try{pg=fn('curPg')?curPg():''}catch(e){}
 var SEL=g('SEL')||[],TC=g('TC')||{},T=g('T')||{},PG=g('PG')||{},ld=!!g('LOADING'),pr=prem(),P=g('PROF');
 var homeOn=HOME_VIEW&&tb=='all'&&!pg&&sr!='dl',h2='';
 h2+='<button type="button" class="zs-prem" data-a="prem"><span class="zs-pi2">'+ic('crown')+'</span><span class="zs-pt"><b>'+(pr?t.premOn:t.prem)+'</b><small>'+(pr&&P&&P.premium_until?t.until+h(String(P.premium_until).slice(0,10)):t.premSub)+'</small></span>'+ic('arr','zs-go')+'</button>';
 h2+=acct(t);
 h2+='<nav class="zs-nav" aria-label="'+t.menu+'">';
 h2+='<button type="button" class="zs-i'+(homeOn?' on':'')+'" data-a="home">'+ic('home')+'<span>'+t.home+'</span></button>';
 h2+='<button type="button" class="zs-i'+(tb=='all'&&sr!='dl'&&!pg&&!HOME_VIEW?' on':'')+'" data-a="allgames">'+ic('game')+'<span>'+(lg=='ar'?'كل الألعاب':'All games')+'</span></button>';
 h2+='<button type="button" class="zs-i'+(tb=='fav'?' on':'')+'" data-a="fav">'+ic('heart')+'<span>'+t.fav+'</span></button>';
 h2+='<button type="button" class="zs-i'+(tb=='all'&&sr=='dl'&&!pg?' on':'')+'" data-a="top">'+ic('flame')+'<span>'+t.top+'</span></button>';
 if(D.body.classList.contains('adm')&&fn('openAdm'))h2+='<button type="button" class="zs-i" data-a="admin">'+ic('gear')+'<span>'+t.adm+'</span></button>';
 h2+='</nav>';
 var ps=plats();
 h2+='<div class="zs-nav" role="group" aria-label="'+t.plat+'"><div class="zs-ttl">'+t.plat+'</div>';
 if(!ps.length)h2+='<div class="zs-empty">'+(ld?'…':t.none)+'</div>';
 ps.forEach(function(x){
  var id=x.id,on=tb==id&&!pg,ex=!!exp[id],c=cn[id]||{all:0},nm=x[lg]||x.ar||x.en||id,col=TC[id]||'#a855f7';
  h2+='<div class="zs-p'+(on?' on':'')+(ex?' ex':'')+'" data-id="'+h(id)+'" style="--tc:'+h(col)+'"><div class="zs-pr"><button type="button" class="zs-pm" data-a="plat" data-id="'+h(id)+'"'+(on?' aria-current="page"':'')+'><span class="zs-pic" aria-hidden="true">'+(logo(id)||h(String(nm).charAt(0)))+'</span><span class="zs-pn">'+h(nm)+'</span>'+(ld?'':'<span class="zs-cn">'+c.all+'</span>')+'</button>';
  h2+='<button type="button" class="zs-ex" data-a="exp" data-id="'+h(id)+'" aria-expanded="'+ex+'" aria-controls="zsp-'+h(id)+'" aria-label="'+t.opts+': '+h(nm)+'">'+ic('chev')+'</button></div>';
  h2+='<div class="zs-sub" id="zsp-'+h(id)+'"><div class="zs-subin">';
  SEL.forEach(function(s){h2+='<button type="button" class="zs-so'+(on&&sb==s.id?' on':'')+'" data-a="sub" data-id="'+h(id)+'" data-s="'+h(s.id)+'"><span>'+h(s[lg]||s.ar||s.en)+'</span>'+(ld?'':'<em>'+(c[s.id]||0)+'</em>')+'</button>'});
  h2+='</div></div></div>'});
 h2+='</div>';
 var dark=g('th')!='light',tgl=tgHref();
 h2+='<div class="zs-foot"><div class="zs-row2"><button type="button" class="zs-chip" data-a="lang">'+ic('globe')+'<span class="t">'+h(T[lg]&&T[lg].sw||'')+'</span></button>';
 h2+='<button type="button" class="zs-chip" data-a="theme" role="switch" aria-checked="'+dark+'">'+ic('moon')+'<span class="t">'+t.dark+'</span><span class="zs-sw'+(dark?' on':'')+'" aria-hidden="true"></span></button></div>';
 if(fn('myOpen'))h2+='<button type="button" class="zs-chip" data-a="colors">'+ic('palette')+'<span class="t">'+t.colors+'</span></button>';
 h2+='<div class="zs-links">'+['about','privacy','contact','terms'].filter(function(k){return PG[k]}).map(function(k){return '<a href="#'+k+'" data-a="link">'+h(PG[k][lg]||PG[k].ar)+'</a>'}).join('')+'</div>';
 if(/^https?:\/\//.test(tgl))h2+='<div class="zs-social"><a href="'+h(tgl)+'" target="_blank" rel="noopener" aria-label="Telegram">'+ic('tg')+'</a></div>';
 h2+='<div class="zs-copy">'+h(T[lg]&&T[lg].f||'')+'</div></div>';
 var scr=panel.querySelector('.zs-scroll'),top=scr?scr.scrollTop:0;
 panel.querySelector('.zs-in').innerHTML=h2;
 if(scr)scr.scrollTop=top;
 panel.querySelector('.zs-brand small').textContent=t.tag;
 panel.setAttribute('aria-label',t.menu);
 var x=panel.querySelector('.zs-x');x.setAttribute('aria-label',t.close);
 burger.setAttribute('aria-label',t.menu)}

function sync(force){
 var o=off();H.classList.toggle('zsb-off',o);if(o&&open)closeD(true);
 if(!panel)return;
 var cn=counts(),P=g('PROF'),s;
 try{s=JSON.stringify([g('lang'),g('th'),g('tab'),g('sub'),g('srt'),fn('curPg')?curPg():'',plats().map(function(x){return [x.id,x.ar,x.en]}),cn,g('PLG')&&PLG.sig,P&&[P.username,P.avatar,P.premium_until],logged(),D.body.classList.contains('adm'),!!g('LOADING'),tgHref()])}catch(e){s=String(Math.random())}
 if(force||s!==sig){sig=s;draw(cn)}}

function openD(){
 if(open||H.classList.contains('zsb-off'))return;
 sync(true);
 var r=burger.getBoundingClientRect();side=(r.left+r.width/2)>(window.innerWidth/2)?'right':'left';
 panel.style.transition='none';panel.setAttribute('data-side',side);void panel.offsetWidth;panel.style.transition='';
 lastFocus=D.activeElement;panel.removeAttribute('inert');panel.setAttribute('aria-hidden','false');
 requestAnimationFrame(function(){root.classList.add('on')});
 H.classList.add('zsb-lock');burger.setAttribute('aria-expanded','true');open=true;
 setTimeout(function(){var x=panel.querySelector('.zs-x');if(x&&open)x.focus({preventScroll:true})},80)}
function closeD(noFocus){
 if(!open)return;open=false;root.classList.remove('on');H.classList.remove('zsb-lock');
 panel.setAttribute('inert','');panel.setAttribute('aria-hidden','true');burger.setAttribute('aria-expanded','false');
 if(!noFocus){try{burger.focus({preventScroll:true})}catch(e){}}}

function go(id,s){
 closeD(true);
 try{if(fn('znReset'))znReset();window.sub=s||'all';if(fn('setTab'))setTab(id);setTimeout(function(){call('znScroll','main')},160)}catch(e){console.error('zsb',e)}}

function act(a,el){
 var id=el.getAttribute('data-id');
 switch(a){
 case 'close':closeD();break;
 case 'link':closeD(true);break;
 case 'home':closeD(true);call('znHome');break;
 case 'allgames':go('all','all');break;
 case 'fav':closeD(true);call('znFav');break;
 case 'top':closeD(true);call('znTop');break;
 case 'admin':closeD(true);call('openAdm');break;
 case 'prem':closeD(true);call('openAcc');break;
 case 'acct':closeD(true);call('openAcc');break;
 case 'login':closeD(true);window.amode='in';call('openAcc');break;
 case 'signup':closeD(true);window.amode='up';call('openAcc');break;
 case 'logout':call('doLogout');sync(true);break;
 case 'plat':go(id,'all');break;
 case 'sub':go(id,el.getAttribute('data-s'));break;
 case 'exp':var p=el.closest('.zs-p');if(!p)break;var e=!p.classList.contains('ex');p.classList.toggle('ex',e);exp[id]=e;el.setAttribute('aria-expanded',e);break;
 case 'lang':var b=$('lang');if(b)b.click();sync(true);break;
 case 'theme':var m=$('thm');if(m)m.click();sync(true);break;
 case 'colors':closeD(true);call('myOpen');break}}

function init(){
 burger=$('zsbOpen');if(!burger||$('zsb-root'))return;
 root=D.createElement('div');root.id='zsb-root';
 root.innerHTML='<div id="zsb-ov"></div><aside id="zsb" role="dialog" aria-modal="true" data-side="right" inert aria-hidden="true"><div class="zs-head"><div class="zs-brand"><span class="zs-mark" aria-hidden="true"><svg viewBox="0 0 72 52" role="img" aria-label="PS5 DualSense controller"><path d="M20 8.5c-7.2 0-12.1 4.4-14.1 11.7L2.7 34c-1.4 6 5.1 10 9.7 6.2l8.1-6.8h31l8.1 6.8c4.6 3.8 11.1-.2 9.7-6.2l-3.2-13.8C64.1 12.9 59.2 8.5 52 8.5H20Z" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/><path d="M18.5 17.5v13M12 24h13M30 29.5a4.2 4.2 0 1 0 8.4 0 4.2 4.2 0 1 0-8.4 0M42.5 29.5a4.2 4.2 0 1 0 8.4 0 4.2 4.2 0 1 0-8.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M54 17.5l1.8-1.8m-1.8 1.8l1.8 1.8m-1.8-1.8l-1.8-1.8m1.8 1.8l-1.8 1.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="60" cy="23" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M54 28h4m-2-2v4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><rect x="47.5" y="21" width="3.5" height="3.5" rx=".6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M29 14c2-2.5 4-3.5 7-3.5s5 1 7 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span><div><b>ZE <i>–</i> ZERO</b><small></small></div></div><button type="button" class="zs-x" data-a="close">'+ic('close')+'</button></div><div class="zs-scroll"><div class="zs-in"></div></div></aside>';
 D.body.appendChild(root);ov=$('zsb-ov');panel=$('zsb');
 burger.addEventListener('click',function(){open?closeD():openD()});
 ov.addEventListener('click',function(){closeD()});
 panel.addEventListener('click',function(e){var t=e.target.closest('[data-a]');if(t&&panel.contains(t))act(t.getAttribute('data-a'),t)});
 D.addEventListener('keydown',function(e){
  if(!open)return;
  if(e.key==='Escape'){e.preventDefault();closeD();return}
  if(e.key==='Tab'){var f=[].slice.call(panel.querySelectorAll('button,a[href]')).filter(function(n){return n.offsetParent!==null});if(!f.length)return;var a=f[0],z=f[f.length-1];
   if(e.shiftKey&&D.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&D.activeElement===z){e.preventDefault();a.focus()}else if(!panel.contains(D.activeElement)){e.preventDefault();a.focus()}}});
 /* swipe toward the edge to close */
 var sx=0,sy=0,dx=0,mode=0;
 panel.addEventListener('touchstart',function(e){if(e.touches.length!==1){mode=0;return}sx=e.touches[0].clientX;sy=e.touches[0].clientY;dx=0;mode=1},{passive:true});
 panel.addEventListener('touchmove',function(e){if(!mode)return;var x=e.touches[0].clientX-sx,y=e.touches[0].clientY-sy;
  if(mode===1){if(Math.abs(x)<10&&Math.abs(y)<10)return;mode=Math.abs(x)>Math.abs(y)*1.2?2:0;if(mode===2)panel.style.transition='none'}
  if(mode===2){var c=side==='right'?x:-x;if(c>0){dx=c;panel.style.transform='translateX('+(side==='right'?c:-c)+'px)'}}},{passive:true});
 function end(){if(mode===2){panel.style.transition='';panel.style.transform='';if(dx>80)closeD()}mode=0;dx=0}
 panel.addEventListener('touchend',end,{passive:true});panel.addEventListener('touchcancel',end,{passive:true});
 var _r=window.render;
 if(typeof _r==='function'&&!_r.__zsb){window.render=function(){var r=_r.apply(this,arguments);try{sync()}catch(e){console.error('zsb',e)}return r};window.render.__zsb=1}
 window.addEventListener('hashchange',function(){sync()});window.addEventListener('popstate',function(){sync()});
 window.ZSB={open:openD,close:closeD};
 sync(true)}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',init);else init();
}catch(err){console.error('zsb init failed',err)}
})();
