/* ZE ZERO — تنقل شاشات لوحة إدارة الملفات. لا يغيّر أي وظيفة قائمة؛ يغلّف openAdm/editItem/drawList فقط ويستدعي الأصل كما هو. */
(function(){
 var cur='home';
 function g(i){return document.getElementById(i)}
 function isAdminNow(){try{return typeof isAdmin==='function'&&isAdmin()}catch(e){return false}}
 function counts(){try{var e=g('atcGames');if(e&&typeof ITEMS!=='undefined'&&ITEMS)e.textContent=ITEMS.filter(function(x){return x&&!x.archived}).length+' لعبة'}catch(x){}}
 window.admGo=function(k,instant){
  var s=g('as-'+k);
  if(!s||(s.classList.contains('ao')&&!isAdminNow())){k='home';s=g('as-home')}
  if(!s)return;
  var all=document.querySelectorAll('#ad .as');
  for(var i=0;i<all.length;i++)all[i].classList.remove('on','back');
  s.classList.add('on');if(k==='home')s.classList.add('back');
  cur=k;
  var ad=g('ad');if(ad)ad.classList.toggle('at-home',k==='home');
  var cr=g('acr');if(cr)cr.textContent=s.getAttribute('data-title')||'';
  try{g('adm').scrollTo(0,0)}catch(e){}
  if(k==='home')counts();
  if(!instant){var h=s.querySelector('h2');if(h)try{h.focus({preventScroll:true})}catch(e){}}
 };
 var _o=window.openAdm;
 if(typeof _o==='function')window.openAdm=function(){var r=_o.apply(this,arguments);try{admGo('home',true);counts()}catch(e){}return r};
 var _dl=window.drawList;
 if(typeof _dl==='function')window.drawList=function(){var r=_dl.apply(this,arguments);counts();return r};
 var _e=window.editItem;
 if(typeof _e==='function')window.editItem=function(k){
  var r=_e.apply(this,arguments);
  try{
   if(!isStaff()||typeof ITEMS==='undefined'||!ITEMS[k])return r;
   if(editing===k){admGo('upload');return r}
   var n=0,t=setInterval(function(){if(editing===k){clearInterval(t);admGo('upload')}else if(++n>40)clearInterval(t)},150);
  }catch(x){}
  return r;
 };
 admGo('home',true);
})();

