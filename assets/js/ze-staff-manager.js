/* ZE STAFF PRESENCE V1 — admin-only account management and staff presence */
(function(){
 'use strict';
 var ENDPOINT='https://nnzfzmpvmnromnaumujg.supabase.co/functions/v1/staff-manager';
 var presenceTimer=null, staffSessionId='';
 function el(id){return document.getElementById(id)}
 function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
 function uid(){var a=new Uint8Array(18);crypto.getRandomValues(a);return Array.from(a).map(function(x){return x.toString(16).padStart(2,'0')}).join('')}
 function token(){return typeof sbTok==='function'?sbTok():Promise.reject(new Error('no_session'))}
 function call(action,data,withAuth){
  data=data||{};
  var send=function(tok){var h={'apikey':SB_KEY,'Content-Type':'application/json'};if(tok)h.Authorization='Bearer '+tok;return fetch(ENDPOINT,{method:'POST',headers:h,body:JSON.stringify(Object.assign({action:action},data)),cache:'no-store'}).then(function(r){return r.text().then(function(t){var j={};try{j=JSON.parse(t)}catch(e){}if(!r.ok)throw new Error(j.message||j.error||('HTTP '+r.status));return j})})};
  return withAuth===false?send(''):token().then(send);
 }
 function isAdminSafe(){try{return typeof isAdmin==='function'&&isAdmin()}catch(e){return false}}
 function isStaffSafe(){try{return typeof isStaff==='function'&&isStaff()}catch(e){return false}}
 function fmtDate(v){if(!v)return '—';var d=new Date(v);return isNaN(d)?'—':d.toLocaleString('ar-IQ',{timeZone:'Asia/Baghdad'})}
 function duration(start,end){if(!start)return '—';var ms=Math.max(0,(end||Date.now())-Date.parse(start));var mins=Math.floor(ms/60000),h=Math.floor(mins/60),m=mins%60;return h? h+' س '+m+' د':m+' د'}
 function notify(m){if(typeof toast==='function')toast(m)}
 function setAction(action){if(!isStaffSafe())return;call('presence',{session_id:staffSessionId,mode:'ping',current_action:action||'يتصفح الموقع'}).catch(function(){});}
 function startPresence(){
  if(!isStaffSafe())return;
  if(!staffSessionId){try{staffSessionId=sessionStorage.getItem('ze_staff_session')||'';if(!/^[a-zA-Z0-9_-]{12,100}$/.test(staffSessionId)){staffSessionId=uid();sessionStorage.setItem('ze_staff_session',staffSessionId)}}catch(e){staffSessionId=uid()}}
  call('presence',{session_id:staffSessionId,mode:'ping',current_action:'داخل الموقع'}).catch(function(){});
  if(presenceTimer)clearInterval(presenceTimer);
  presenceTimer=setInterval(function(){if(!isStaffSafe())return;if(document.visibilityState==='visible')setAction(document.getElementById('as-upload')&&document.getElementById('as-upload').classList.contains('on')?(typeof editing!=='undefined'&&editing>-1?'يعدّل لعبة':'يرفع لعبة'):'يتصفح الموقع')},30000);
 }
 function stopPresence(){
  if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null}
  if(staffSessionId&&isStaffSafe())call('presence',{session_id:staffSessionId,mode:'leave'}).catch(function(){});
  if(staffSessionId){try{sessionStorage.removeItem('ze_staff_session')}catch(e){}}
  staffSessionId='';
 }
 window.createStaffAccount=function(){
  if(!isAdminSafe())return notify('هذه الميزة للأدمن فقط');
  var name=el('staffName').value.trim(),email=el('staffEmail').value.trim(),username=el('staffUsername').value.trim().toLowerCase(),password=el('staffPassword').value,role=el('staffRole').value;
  var msg=el('staffCreateMsg');if(msg)msg.textContent='جاري إنشاء الحساب...';
  call('create',{name:name,email:email,username:username,password:password,role:role}).then(function(){['staffName','staffEmail','staffUsername','staffPassword'].forEach(function(id){el(id).value=''});if(msg)msg.textContent='تم إنشاء الحساب بنجاح.';notify('تم إنشاء حساب المسؤول');loadStaffManager()}).catch(function(e){if(msg)msg.textContent='تعذر إنشاء الحساب: '+e.message;notify('فشل إنشاء الحساب')});
 };
 window.loadStaffManager=function(){
  if(!isAdminSafe())return notify('هذه الصفحة للأدمن فقط');
  var msg=el('staffRosterMsg'),box=el('staffRoster'),feed=el('staffActivityFeed');if(msg)msg.textContent='جاري تحميل بيانات المسؤولين...';
  call('list').then(function(d){var list=d.staff||[];if(msg)msg.textContent='عدد المسؤولين: '+list.length+' — الحالة النشطة تتحدث تلقائيًا كل 30 ثانية.';
   if(box)box.innerHTML=list.map(function(x){var label=x.role==='admin'?'أدمن':'مشرف',badge=x.suspended?'<span style="color:#d97706;font-weight:800">● موقوف مؤقتًا</span>':(x.online?'<span style="color:#16a34a;font-weight:800">● نشط الآن</span>':'<span style="color:var(--mu);font-weight:800">● غير نشط</span>');var last=x.online?'آخر نبضة: '+fmtDate(x.last_seen):'آخر ظهور: '+fmtDate(x.last_seen);var end=x.online?Date.now():(x.last_seen?Date.parse(x.last_seen):null);var recent=(x.recent_activity||[]).slice(0,3).map(function(a){return '<div style="font-size:11px;color:var(--mu)">• '+esc(a.action)+' — '+esc(fmtDate(a.created_at))+'</div>'}).join('');var totalTime=x.total_presence_ms?duration(Date.now()-x.total_presence_ms,Date.now()):'—';var stats='<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:9px"><div style="padding:7px;border:1px solid var(--bd);border-radius:8px"><b>'+esc(x.uploads||0)+'</b><small style="display:block;color:var(--mu)">رفع</small></div><div style="padding:7px;border:1px solid var(--bd);border-radius:8px"><b>'+esc(x.edits||0)+'</b><small style="display:block;color:var(--mu)">تعديل</small></div><div style="padding:7px;border:1px solid var(--bd);border-radius:8px"><b>'+esc(x.deletes||0)+'</b><small style="display:block;color:var(--mu)">حذف</small></div><div style="padding:7px;border:1px solid var(--bd);border-radius:8px"><b>'+esc(x.total_sessions||0)+'</b><small style="display:block;color:var(--mu)">جلسة</small></div></div>';return '<div style="border:1px solid var(--bd);border-radius:12px;padding:12px;background:var(--card)"><div class="r2" style="align-items:center;justify-content:space-between"><b>'+esc(x.name||x.username||'مسؤول')+'</b>'+badge+'</div><div style="font-size:12px;color:var(--mu);margin-top:5px">'+esc(label)+' · '+esc(x.username?'@'+x.username:x.email)+'</div><div style="font-size:12px;margin-top:7px">الحالة: '+esc(x.current_action||'غير نشط')+'</div><div style="font-size:12px;color:var(--mu)">مدة الجلسة: '+esc(duration(x.started_at,end))+' · آخر ظهور: '+esc(last)+'</div><div style="font-size:12px;color:var(--mu)">إجمالي التواجد المسجل: '+esc(totalTime)+'</div>'+stats+'<div style="margin-top:7px">'+recent+'</div><div class="r2" style="margin-top:9px;flex-wrap:wrap"><button type="button" class="btn g" onclick="staffShowHistory(\''+esc(x.user_id)+'\',\''+esc(x.name||x.username||'مسؤول')+'\')">سجل هذا المسؤول</button>'+(x.suspended?'<button type="button" class="btn g" onclick="staffReactivate(\''+esc(x.user_id)+'\')">تفعيل الحساب</button>':'<button type="button" class="btn g" onclick="staffSuspend(\''+esc(x.user_id)+'\')">إيقاف مؤقت</button><button type="button" class="btn g" onclick="staffChangeRole(\''+esc(x.user_id)+'\',\''+(x.role==='admin'?'moderator':'admin')+'\')">'+(x.role==='admin'?'تحويل إلى مشرف':'ترقية إلى أدمن')+'</button>')+'<button type="button" class="btn g" onclick="staffRemove(\''+esc(x.user_id)+'\')">حذف نهائي</button></div></div>'}).join('')||'<small style="color:var(--mu)">لا يوجد مسؤولون.</small>';
   var all=[];list.forEach(function(x){(x.recent_activity||[]).forEach(function(a){all.push({name:x.name||x.email,action:a.action,details:a.details,created_at:a.created_at})})});all.sort(function(a,b){return Date.parse(b.created_at)-Date.parse(a.created_at)});if(feed)feed.innerHTML=all.slice(0,25).map(function(a){return '<div style="padding:8px 0;border-bottom:1px solid var(--bd);font-size:12px"><b>'+esc(a.name)+'</b> — '+esc(a.action)+'<div style="color:var(--mu)">'+esc(a.details||'')+' · '+esc(fmtDate(a.created_at))+'</div></div>'}).join('')||'<small style="color:var(--mu)">لا يوجد نشاط مسجل بعد.</small>';
  }).catch(function(e){if(msg)msg.textContent='تعذر تحميل المسؤولين: '+e.message;});
 };
 window.staffShowHistory=function(id,name){if(!isAdminSafe())return notify('للأدمن فقط');var feed=el('staffActivityFeed');if(feed)feed.innerHTML='<small style="color:var(--mu)">جاري تحميل سجل '+esc(name)+'...</small>';call('history',{user_id:id}).then(function(d){var rows=d.history||[];if(feed)feed.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>السجل الكامل: '+esc(name)+'</b><button class="btn g" type="button" onclick="loadStaffManager()">رجوع</button></div>'+ (rows.map(function(a){return '<div style="padding:9px 0;border-bottom:1px solid var(--bd);font-size:12px"><b>'+esc(a.action)+'</b><div style="color:var(--mu)">'+esc(a.details||'')+' · '+esc(fmtDate(a.created_at))+'</div></div>'}).join('')||'<small style="color:var(--mu)">لا توجد عمليات مسجلة لهذا المسؤول.</small>')}).catch(function(e){if(feed)feed.textContent='تعذر تحميل السجل: '+e.message})};
 window.staffChangeRole=function(id,role){if(!isAdminSafe())return notify('للأدمن فقط');if(!confirm('تأكيد تغيير صلاحية هذا الحساب؟'))return;call('set_role',{user_id:id,role:role}).then(function(){notify('تم تحديث الصلاحية');loadStaffManager()}).catch(function(e){notify('تعذر تغيير الصلاحية: '+e.message)})};
 window.staffSuspend=function(id){if(!isAdminSafe())return notify('للأدمن فقط');if(!confirm('سيتم إيقاف هذا الحساب فورًا، وإنهاء جلساته الحالية، ومنعه من استخدام صلاحياته. ستبقى بياناته وسجلاته محفوظة. متابعة؟'))return;call('suspend',{user_id:id}).then(function(){notify('تم إيقاف الحساب مؤقتًا');loadStaffManager()}).catch(function(e){notify('تعذر إيقاف الحساب: '+e.message)})};
 window.staffReactivate=function(id){if(!isAdminSafe())return notify('للأدمن فقط');if(!confirm('إعادة صلاحيات هذا الحساب؟ سيحتاج إلى تسجيل الدخول من جديد.'))return;call('reactivate',{user_id:id}).then(function(){notify('تم تفعيل الحساب');loadStaffManager()}).catch(function(e){notify('تعذر تفعيل الحساب: '+e.message)})};
 window.staffRemove=function(id){if(!isAdminSafe())return notify('للأدمن فقط');if(!confirm('سيتم حذف حساب هذا المسؤول نهائيًا من تسجيل الدخول. هل تريد المتابعة؟'))return;call('remove',{user_id:id}).then(function(){notify('تم حذف الحساب');loadStaffManager()}).catch(function(e){notify('تعذر حذف الحساب: '+e.message)})};
 // Username or email sign-in is resolved on the server; credentials are never stored in the browser.
 window.sbLogin=function(){var identifier=el('lem').value.trim(),password=el('pw').value;if(!identifier||!password)return notify('اكتب البريد أو اسم المستخدم وكلمة المرور');call('login',{identifier:identifier,password:password},false).then(function(d){setSess(d);return loadRole().then(function(r){if(!r){setSess(null);throw new Error('هذا الحساب ليس أدمن ولا مشرفًا')}el('pw').value='';applyAdm();openAdm();startPresence();}).catch(function(e){throw e})}).catch(function(e){notify(e.message==='invalid_login'?'بيانات الدخول غير صحيحة':e.message||'فشل تسجيل الدخول')})};
 var oldLogout=window.logoutAdm;window.logoutAdm=function(){if(isStaffSafe()){stopPresence()}if(typeof oldLogout==='function')return oldLogout.apply(this,arguments)};
 var oldOpen=window.openAdm;window.openAdm=function(){var r=oldOpen.apply(this,arguments);if(isStaffSafe())startPresence();return r};
 var oldGo=window.admGo;window.admGo=function(k,instant){var r=oldGo.apply(this,arguments);if(isStaffSafe()){if(k==='upload')setAction(typeof editing!=='undefined'&&editing>-1?'يعدّل لعبة':'يرفع لعبة');else if(k==='staff')loadStaffManager();else setAction('يتصفح إدارة الملفات')}return r};
 var oldSave=window.saveItem;window.saveItem=function(){var result=oldSave.apply(this,arguments);var done=function(){setAction('يتصفح إدارة الملفات')};if(result&&typeof result.then==='function')result.then(done,function(){});return result};
 var oldArchive=window.archiveItem;window.archiveItem=function(k){return oldArchive.apply(this,arguments)};
 window.addEventListener('pagehide',function(){if(!staffSessionId||!isStaffSafe())return;try{var s=sess();var payload=JSON.stringify({action:'presence',session_id:staffSessionId,mode:'leave'});fetch(ENDPOINT,{method:'POST',keepalive:true,headers:{'apikey':SB_KEY,'Authorization':'Bearer '+(s&&s.a||''),'Content-Type':'application/json'},body:payload})}catch(e){}});
 document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&isStaffSafe())setAction('نشط في الموقع')});
})();
