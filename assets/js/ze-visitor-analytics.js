/* ZE ZERO — Visitor Analytics dashboard (admin only) */
(function(){
 function ve(id){return document.getElementById(id)}
 function vx(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
 function vc(label,value){return '<div style="flex:1 1 125px;min-width:115px;padding:13px;border:1px solid var(--bd);border-radius:12px;background:var(--card)"><div style="font-size:12px;color:var(--mu)">'+vx(label)+'</div><strong style="font-size:24px">'+vx(value)+'</strong></div>'}
 function vl(id,arr,label,empty){var e=ve(id);if(!e)return;e.innerHTML=arr&&arr.length?arr.map(function(x){return '<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--bd)"><span>'+vx(label(x))+'</span><b>'+vx(x.views||0)+'</b></div>'}).join(''):'<small style="color:var(--mu)">'+empty+'</small>'}
 window.loadVisitorStats=function(){
  if(typeof isAdmin!=='function'||!isAdmin()){if(typeof toast==='function')toast('هذا القسم للأدمن فقط');return}
  var msg=ve('visitorStatsMsg'),cards=ve('visitorStatsCards');
  if(msg)msg.textContent='جاري تحميل الإحصائيات...';if(cards)cards.innerHTML='';
  Promise.resolve().then(function(){return sbTok()}).then(function(tok){
   return fetch(SB_URL+'/rest/v1/rpc/get_visitor_stats',{method:'POST',headers:sbH(tok),body:'{}',cache:'no-store'}).then(function(r){if(!r.ok)return r.text().then(function(t){throw new Error(t||('HTTP '+r.status))});return r.json()})
  }).then(function(d){
   var t=d.total||{},a=d.today||{},w=d.week||{},m=d.month||{};
   if(cards)cards.innerHTML=vc('كل الزيارات',t.views||0)+vc('كل الجلسات',t.sessions||0)+vc('الزوار الفريدون',t.visitors||0)+vc('زيارات اليوم',a.views||0)+vc('زوار اليوم',a.visitors||0)+vc('هذا الأسبوع',w.views||0)+vc('هذا الشهر',m.views||0)+vc('متواجدون الآن',d.online_now||0);
   vl('visitorDaily',(d.daily||[]).slice().reverse(),function(x){return x.day+' · '+(x.visitors||0)+' زائر'},'لا توجد بيانات بعد');
   vl('visitorCountries',d.countries||[],function(x){return x.country+' · '+(x.visitors||0)+' زائر'},'لا توجد بيانات دول بعد');
   vl('visitorGames',d.top_games||[],function(x){return x.key||'لعبة غير معروفة'},'لا توجد مشاهدات ألعاب بعد');
   vl('visitorPages',d.top_pages||[],function(x){return (x.type||'صفحة')+' · '+(x.key||'الرئيسية')},'لا توجد بيانات صفحات بعد');
   if(msg)msg.textContent='آخر تحديث: '+new Date(d.generated_at||Date.now()).toLocaleString('ar-IQ',{timeZone:'Asia/Baghdad'});
  }).catch(function(e){if(msg)msg.textContent='تعذر تحميل الإحصائيات: '+String(e.message||e).slice(0,180);if(typeof toast==='function')toast('فشل تحميل إحصائيات الزوار')})
 };
})();
