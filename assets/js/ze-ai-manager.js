/* ZE ZERO AI MANAGER: admin-only dashboard. Reads ze_ai_* via Supabase REST with the admin session token (no service key here).
   Sensitive changes are never executed from the browser: approvals only record the admin decision. */
(function(){try{
var Z={rows:{tasks:[],scan:[],appr:[],audit:[]},err:{},view:'issues',busy:false,t:0,scanning:false,sum:null};
var TB={tasks:'ze_ai_tasks',scan:'ze_ai_scan_results',appr:'ze_ai_approvals',audit:'ze_ai_audit_log'};
var LIM={tasks:100,scan:1000,appr:200,audit:100};
var SCAN_BODY={action:'scan',trigger:'manual'};
var STALE_MS=36*3600*1000,EVERY_MS=24*3600*1000;
function D(i){return document.getElementById(i)}
function pick(r,ks){for(var i=0;i<ks.length;i++){var v=r&&r[ks[i]];if(v!==undefined&&v!==null&&v!=='')return v}return ''}
function txt(v){if(v===''||v==null)return '';if(typeof v==='object'){try{return JSON.stringify(v)}catch(e){return ''}}return String(v)}
function cut(s,n){s=txt(s);return s.length>n?s.slice(0,n)+'…':s}
function num(r,ks){for(var i=0;i<ks.length;i++){var v=r&&r[ks[i]];if(v!==undefined&&v!==null&&v!==''&&!isNaN(+v))return +v}return null}
function tm(r){var v=pick(r,['finished_at','scanned_at','checked_at','completed_at','last_run_at','created_at','updated_at','at','ts','timestamp']);var d=v?new Date(v):null;return d&&!isNaN(d.getTime())?d.getTime():0}
function fmt(ms){if(!ms)return '—';try{return new Date(ms).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'medium',timeStyle:'short'})}catch(e){return new Date(ms).toISOString()}}
function msg(m,k){boxMsg('zaimMsg',m,k)}
function cls(r){
 var s=String(pick(r,['status','result','state','health','verdict','outcome'])).toLowerCase();
 if(/^(ok|healthy|good|alive|working|valid|up|success|passed|available|\u0633\u0644\u064A\u0645)/.test(s))return 'ok';
 if(/(broken|dead|fail|error|invalid|down|missing|not.?found|gone|\bbad\b|\u0645\u0639\u0637\u0648\u0628)/.test(s))return 'bad';
 if(/(unknown|uncertain|unverified|unconfirm|blocked|timeout|unsure|skipped|manual|warn|\u063A\u064A\u0631 \u0645\u0624\u0643\u062F)/.test(s))return 'unk';
 var h=num(r,['http','http_status','status_code','code']);
 if(h!==null){if(h>=200&&h<400)return 'ok';if(h===404||h===410||h>=500)return 'bad';if(h>0)return 'unk'}
 return ''}
function gname(r){return String(pick(r,['game_name','game','item_name','item_title','title','name'])||(pick(r,['game_id','item_id'])!==''?'ID '+pick(r,['game_id','item_id']):''))}
function gid(r){return String(pick(r,['game_id','item_id'])||gname(r))}
function compute0(){
 var S={games:0,links:0,ok:0,bad:0,unk:0,last:0,issues:[],ok_data:false};
 var rows=Z.rows.scan.map(function(r){return{r:r,t:tm(r)}});
 rows.sort(function(a,b){return b.t-a.t});
 if(!rows.length)return S;
 S.ok_data=true;S.last=rows[0].t;
 var f=rows[0].r,sg=num(f,['games_scanned','games_checked','total_games','games_count','games']),sl=num(f,['total_links','links_total','links_checked','links_count','total_urls']),so=num(f,['ok_links','healthy_links','links_ok','healthy','ok_count','ok']),sb=num(f,['broken_links','links_broken','broken','broken_count','dead','failed']),su=num(f,['uncertain_links','unverified_links','uncertain','unverified','unknown_count','unknown']);
 var perLink=!!pick(f,['url','link','href']);
 if(!perLink&&(sl!==null||so!==null||sb!==null)){
  S.games=sg||0;S.links=sl!==null?sl:((so||0)+(sb||0)+(su||0));S.ok=so||0;S.bad=sb||0;S.unk=su||0;
  ['issues','problems','details'].forEach(function(k){var a=f[k];if(!S.issues.length&&Array.isArray(a))a.forEach(function(x){if(x&&typeof x==='object')S.issues.push({r:x,c:cls(x)||'bad',t:S.last})})});
  return S}
 var seen={},games={};
 rows.forEach(function(x){var r=x.r,k=[gid(r),pick(r,['url','link','href']),pick(r,['field','label'])].join('|');if(k==='||'||k==='||'+'')k='id:'+pick(r,['id']);if(seen[k])return;seen[k]=1;
  var c=cls(r);S.links++;games[gid(r)]=1;if(c==='ok')S.ok++;else if(c==='bad')S.bad++;else S.unk++;
  if(c!=='ok')S.issues.push({r:r,c:c||'unk',t:x.t})});
 S.games=Object.keys(games).length;return S}
function crt(r){var v=r&&r.created_at,d=v?new Date(v).getTime():0;return d&&!isNaN(d)?d:tm(r)}
function parseRes(v){if(typeof v==='string'){try{v=JSON.parse(v)}catch(e){return null}}return v&&typeof v==='object'?v:null}
function taskStats(){
 var ts=Z.rows.tasks.filter(function(r){return String(pick(r,['task_type','type','kind'])).toLowerCase()==='daily_scan'});
 ts.sort(function(a,b){return crt(b)-crt(a)});
 for(var i=0;i<ts.length;i++){var res=parseRes(ts[i].result);if(res&&(res.scanned_items!=null||res.link_checks))return{r:ts[i],res:res}}
 return null}
function compute(){
 var S=compute0(),T=taskStats();
 if(!T)return S;
 var res=T.res,lc=parseRes(res.link_checks)||{};
 S.games=num(res,['scanned_items'])||0;S.links=num(lc,['total_checked'])||0;S.ok=num(lc,['ok'])||0;S.bad=num(lc,['broken'])||0;S.unk=num(lc,['unverified'])||0;
 S.last=crt(T.r)||S.last;S.ok_data=true;return S}
function tget(tb,limit,tok){
 var h=sbH(tok),ord=['created_at.desc','updated_at.desc','id.desc',''];
 function go(i){var q='select=*&limit='+limit+(ord[i]?'&order='+ord[i]:'');return fetch(SB_URL+'/rest/v1/'+tb+'?'+q,{headers:h,cache:'no-store'}).then(function(r){if(r.ok)return r.json();if(r.status===400&&i<ord.length-1)return go(i+1);throw{http:r.status}})}
 return go(0)}
function errTxt(tb,e){if(e&&e.http===404)return tb+': الجدول غير موجود أو غير مكشوف عبر API.';if(e&&(e.http===401||e.http===403))return tb+': لا توجد صلاحية قراءة.';if(e&&e.http)return tb+': تعذر القراءة (رمز '+e.http+').';return tb+': تعذر الاتصال.'}
window.zaimLoad=function(force){
 if(!SB_URL||!isAdmin()||!D('zaimBox'))return;
 if(Z.busy)return;if(!force&&Date.now()-Z.t<30000)return;
 Z.busy=true;msg('جارٍ تحميل التقارير…');
 guard('admin').then(sbTok).then(function(tok){
  var ks=Object.keys(TB);
  return Promise.all(ks.map(function(k){return tget(TB[k],LIM[k],tok).then(function(rows){Z.rows[k]=Array.isArray(rows)?rows:[];delete Z.err[k]},function(e){Z.rows[k]=[];Z.err[k]=e})}))
 }).then(function(){
  Z.busy=false;Z.t=Date.now();Z.sum=compute();
  var m=Object.keys(Z.err).map(function(k){return errTxt(TB[k],Z.err[k])});
  var empty=!Object.keys(Z.err).length&&!Z.rows.scan.length&&!Z.rows.tasks.length&&!Z.rows.appr.length&&!Z.rows.audit.length;
  if(empty)m.push('لا توجد بيانات. إن كانت الجداول ممتلئة فتأكد من سياسة قراءة للأدمن (RLS).');
  msg(m.join('\n'),m.length?'warn':'');zaimDraw()
 }).catch(function(e){Z.busy=false;var t=fnErr(e,'ze-ai-manager');if(e==='perm')return;msg(e==='exp'||e==='no'?t:'تعذر تحميل التقارير.','err')})
};
function statusKey(r){var ks=['status','state','decision'];for(var i=0;i<ks.length;i++)if(r&&Object.prototype.hasOwnProperty.call(r,ks[i]))return ks[i];return ''}
function isPending(r){var k=statusKey(r);if(!k)return false;var v=String(r[k]==null?'':r[k]).toLowerCase();return !v||/^(pending|waiting|awaiting|open|new|requested|queued|needs|\u0628\u0627\u0646\u062A\u0638\u0627\u0631)/.test(v)}
function pendingList(){return Z.rows.appr.filter(isPending)}
function state(){
 var s=D('zaimState');if(!s)return;
 var tk=Z.rows.tasks,run=tk.some(function(r){return /^(running|in.?progress|started)/i.test(String(pick(r,['status','state'])))}),last=Z.sum?Z.sum.last:0;
 tk.forEach(function(r){var t=tm(r);if(t>last)last=t});
 var next=0,now=Date.now();
 tk.forEach(function(r){var v=pick(r,['next_run_at','next_run','scheduled_at','run_at']);var d=v?new Date(v).getTime():0;if(d&&d>now&&(!next||d<next))next=d});
 var est=false;if(!next&&last){next=last+EVERY_MS;est=true}
 var bad=Object.keys(Z.err).length>=4,col='#f87171',tx='متوقف';
 if(bad){tx='تعذر التحقق';col='#f59e0b'}
 else if(run){tx='يعمل · فحص جارٍ';col='#22c55e'}
 else if(last&&now-last<STALE_MS){tx='يعمل';col='#22c55e'}
 s.textContent=tx;s.style.color=col;s.style.borderColor=col;
 var T=D('zaimTimes');if(T)T.innerHTML='<div>آخر فحص: <b style="color:var(--tx)">'+esc(fmt(last))+'</b></div><div>الفحص القادم: <b style="color:var(--tx)">'+esc(fmt(next))+'</b>'+(est&&next?' <span style="opacity:.7">(تقدير: كل 24 ساعة)</span>':'')+'</div>';
 var b=D('zaimBadge'),n=pendingList().length;if(b){b.style.display=n?'inline-block':'none';b.textContent='بانتظار موافقتك: '+n}
}
function tile(l,v,c){return '<div style="flex:1 1 30%;min-width:96px;border:1px solid var(--bd);border-radius:10px;padding:8px 10px;background:var(--card)"><div style="font-size:11px;color:var(--mu)">'+l+'</div><div style="font-size:20px;font-weight:900;color:'+(c||'var(--tx)')+'">'+esc(v)+'</div></div>'}
function item(h,body,acts){return '<div style="background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:8px 10px;font-size:13px;display:flex;flex-direction:column;gap:4px">'+h+(body?'<div style="font-size:12px;color:var(--mu);word-break:break-word">'+body+'</div>':'')+(acts||'')+'</div>'}
function pill(t,c){return '<span style="font-size:11px;padding:1px 8px;border-radius:99px;border:1px solid '+c+';color:'+c+'">'+esc(t)+'</span>'}
window.zaimView=function(v){Z.view=v;['issues','appr','audit','tasks'].forEach(function(k){var b=D('zaimV-'+k);if(b)b.classList.toggle('sel',k===v)});zaimDraw()};
window.zaimDraw=function(){
 if(!D('zaimBox'))return;
 var S=Z.sum||compute(),st=D('zaimStats');
 if(st)st.innerHTML=tile('الألعاب المفحوصة',S.games)+tile('مجموع الروابط',S.links)+tile('السليمة',S.ok,'#22c55e')+tile('المعطوبة',S.bad,'#f87171')+tile('غير المؤكدة',S.unk,'#f59e0b');
 state();
 var l=D('zaimList'),f=D('zaimFilter');if(!l)return;
 if(f)f.style.display=Z.view==='issues'?'block':'none';
 var h='';
 if(Z.view==='issues'){
  var m=f?f.value:'bad',list=S.issues.filter(function(x){return m==='both'||(m==='bad'?x.c==='bad':x.c==='unk')});
  list.sort(function(a,b){return (a.c==='bad'?0:1)-(b.c==='bad'?0:1)});
  if(!S.ok_data)h='<div style="font-size:13px;color:var(--mu)">لا توجد نتائج فحص بعد.</div>';
  else if(!list.length)h='<div style="font-size:13px;color:#22c55e">لا توجد مشاكل في هذه الفئة ✅</div>';
  else h=list.slice(0,200).map(function(x){var r=x.r,u=cut(pick(r,['url','link','href']),90),d=cut(pick(r,['details','detail','reason','message','note','error']),140),hc=num(r,['http','http_status','status_code','code']);
   var tp=cut(pick(r,['issue','problem','type','kind','category','field','label'])||(x.c==='bad'?'رابط معطوب':'غير مؤكد'),40);
   return item('<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>'+esc(gname(r)||'—')+'</b>'+pill(tp,x.c==='bad'?'#f87171':'#f59e0b')+(hc?'<span dir="ltr" style="font-size:11px;color:var(--mu)">HTTP '+esc(hc)+'</span>':'')+'</div>',(d?esc(d):'')+(u?'<div dir="ltr" style="text-align:left;opacity:.85">'+esc(u)+'</div>':''))}).join('');
 }else if(Z.view==='appr'){
  var p=pendingList();
  h=!p.length?'<div style="font-size:13px;color:var(--mu)">لا توجد مهام بانتظار الموافقة.</div>':p.slice(0,100).map(function(r){
   var id=pick(r,['id']),t=cut(pick(r,['title','summary','action','task','type','description']),80)||'طلب موافقة',d=cut(pick(r,['details','reason','description','payload','params','data']),220),g=gname(r);
   var a=id!==''?'<div class="r2" style="gap:6px;margin-top:4px"><button class="btn" type="button" data-id="'+esc(id)+'" onclick="zaimAct(this,true)">موافقة</button><button class="btn d" type="button" data-id="'+esc(id)+'" onclick="zaimAct(this,false)">رفض</button></div>':'<div style="font-size:11px;color:#f87171">لا يوجد معرّف (id) للطلب، لا يمكن اتخاذ قرار من هنا.</div>';
   return item('<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>'+esc(t)+'</b>'+(g?pill(g,'var(--bd)'):'')+'<span style="font-size:11px;color:var(--mu)">'+esc(fmt(tm(r)))+'</span></div>',d?esc(d):'',a)}).join('');
 }else{
  var rows=(Z.view==='audit'?Z.rows.audit:Z.rows.tasks).slice(0,100);
  h=!rows.length?'<div style="font-size:13px;color:var(--mu)">لا توجد سجلات.</div>':rows.map(function(r){
   var t=cut(pick(r,['action','event','operation','title','name','task','type','kind']),70)||'—',who=cut(pick(r,['actor','user','by','admin_email','source','performed_by']),40),sv=cut(pick(r,['status','state','result']),24),d=cut(pick(r,['details','detail','message','note','reason','error','payload','params']),200);
   return item('<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>'+esc(t)+'</b>'+(sv?pill(sv,'var(--bd)'):'')+(who?'<span style="font-size:11px;color:var(--mu)">'+esc(who)+'</span>':'')+'<span style="font-size:11px;color:var(--mu)">'+esc(fmt(tm(r)))+'</span></div>',d?esc(d):'')}).join('');
 }
 l.innerHTML=h};
window.zaimAct=function(b,ok){arm(b,function(){decide(b.getAttribute('data-id'),ok)})};
function decide(id,ok){
 if(!isAdmin())return toast(NOPERM);
 var row=Z.rows.appr.filter(function(r){return String(r.id)===String(id)})[0];
 if(!row)return toast('تعذر العثور على الطلب');
 var sf=statusKey(row);if(!sf)return toast('تعذر تحديد عمود الحالة؛ لم يُسجَّل أي قرار');
 if(!isPending(row))return toast('هذا الطلب لم يعد بانتظار الموافقة');
 var body={};body[sf]=ok?'approved':'rejected';
 ['decided_at','reviewed_at','resolved_at','responded_at'].forEach(function(k){if(Object.prototype.hasOwnProperty.call(row,k))body[k]=new Date().toISOString()});
 var cur=row[sf],flt=(cur===null||cur===undefined)?sf+'=is.null':sf+'=eq.'+encodeURIComponent(cur);
 guard('admin').then(sbTok).then(function(tok){
  var h=sbH(tok);h.Prefer='return=representation';
  return fetch(SB_URL+'/rest/v1/'+TB.appr+'?id=eq.'+encodeURIComponent(id)+'&'+flt,{method:'PATCH',headers:h,body:JSON.stringify(body)})
 }).then(function(r){
  return r.text().then(function(t){
   if(!r.ok)throw{http:r.status,m:sbErrText(t)};
   var a=[];try{a=JSON.parse(t)}catch(e){}
   if(!Array.isArray(a)||!a.length){toast('لم يتغير شيء (قد تمنعه سياسات القراءة أو الكتابة)');return}
   toast(ok?'تم تسجيل الموافقة ✅':'تم تسجيل الرفض');zaimLoad(true)})
 }).catch(function(e){if(e==='perm')return;toast(e&&e.http?'تعذر حفظ القرار ('+e.http+')':'تعذر حفظ القرار')})
}
window.zaimScan=function(){
 if(!isAdmin())return toast(NOPERM);
 if(Z.scanning)return;Z.scanning=true;
 var b=D('zaimRun');if(b){b.disabled=true}
 msg('جارٍ تشغيل الفحص… قد يستغرق دقائق.');
 fnCall('ze-ai-manager',SCAN_BODY,'admin').then(function(d){
  var m=d&&(d.message||d.status||d.result);msg(m?('تم إرسال طلب الفحص: '+cut(m,160)):'تم إرسال طلب الفحص.','ok');
  setTimeout(function(){zaimLoad(true)},1500)
 }).catch(function(e){var t=fnErr(e,'ze-ai-manager');if(e&&e.j&&(e.j.error||e.j.message))t+=' '+cut(e.j.error||e.j.message,120);if(t)msg(t,'err')}).then(function(){Z.scanning=false;if(b)b.disabled=false})
};
var _oa=window.openAdm;
if(typeof _oa==='function')window.openAdm=function(){var r=_oa.apply(this,arguments);try{if(isAdmin())zaimLoad(false)}catch(e){}return r};
}catch(err){console.error('ZE ZERO AI MANAGER init failed',err)}})();
