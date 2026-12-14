/* ZE VISITOR TRACKER V1 — anonymous identifiers; raw IP addresses are never stored. */
(function(){
  'use strict';
  var ENDPOINT='https://nnzfzmpvmnromnaumujg.supabase.co/functions/v1/track-visit';
  var VISITOR_KEY='ze_visitor_v1', SESSION_KEY='ze_session_v1';
  function makeId(){
    var a=new Uint8Array(24);
    try{crypto.getRandomValues(a)}catch(e){for(var i=0;i<a.length;i++)a[i]=Math.floor(Math.random()*256)}
    return Array.prototype.map.call(a,function(x){return x.toString(16).padStart(2,'0')}).join('');
  }
  function getId(store,key){
    try{
      var v=store.getItem(key);
      if(v&&/^[0-9a-f]{32,128}$/i.test(v))return v;
      v=makeId();store.setItem(key,v);return v;
    }catch(e){return makeId()}
  }
  var localStore=null, sessionStore=null;
  try{localStore=window.localStorage}catch(e){}
  try{sessionStore=window.sessionStorage}catch(e){}
  var visitor=getId(localStore,VISITOR_KEY);
  var session=getId(sessionStore,SESSION_KEY);
  var lastView='', busy=false;
  function currentPage(){
    var path=location.pathname.replace(/^\/+|\/+$/g,'');
    if(!path)return {type:'home',key:''};
    var parts=path.split('/');
    var gameAt=parts.indexOf('game');
    if(gameAt>=0&&parts[gameAt+1])return {type:'game',key:parts[gameAt+1].slice(0,120)};
    var slug=parts[parts.length-1].toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40);
    return slug?{type:'page',key:slug}:{type:'other',key:''};
  }
  function send(event,info){
    if(busy)return;
    try{if(typeof window.isAdmin==='function'&&window.isAdmin())return}catch(e){}
    info=info||currentPage();
    var key=event+'|'+info.type+'|'+(info.key||'');
    if(event==='view'&&key===lastView)return;
    if(event==='view')lastView=key;
    busy=true;
    var payload={visitor:visitor,session:session,event:event,page_type:info.type,page_key:info.key||''};
    function post(token){
      var headers={'Content-Type':'text/plain;charset=UTF-8'};
      if(token)headers.Authorization='Bearer '+token;
      fetch(ENDPOINT,{method:'POST',mode:'cors',headers:headers,body:JSON.stringify(payload),keepalive:true})
        .catch(function(){if(event==='view')lastView='';})
        .then(function(){busy=false;});
    }
    try{
      if(typeof window.sess==='function'&&window.sess()&&typeof window.sbTok==='function'){
        window.sbTok().then(post,function(){post('')});
      }else post('');
    }catch(e){post('')}
  }
  function trackCurrent(){send('view',currentPage())}
  function ping(){send('ping',currentPage())}
  /* Track opening a game from the existing details modal without changing its UI. */
  if(typeof window.showDet==='function'){
    var originalShowDet=window.showDet;
    window.showDet=function(k){
      var result=originalShowDet.apply(this,arguments);
      try{
        var item=window.ITEMS&&window.ITEMS[k];
        var gameKey=(typeof window.gpSlugs==='function'&&window.gpSlugs()[k])||String(k);
        send('view',{type:'game',key:gameKey.slice(0,120)});
      }catch(e){}
      return result;
    };
  }
  window.addEventListener('hashchange',trackCurrent);
  window.addEventListener('popstate',trackCurrent);
  /* Presence heartbeat. The admin "online now" counter counts sessions seen in the last 5 minutes, so a ping every ~2 minutes keeps
     it exact (one missed ping still stays inside the window) while sending about half the requests of the old 60 s interval.
     Pings are jittered (no synchronized bursts), skipped while the tab is hidden, and stop after 20 minutes without any user
     interaction; the next interaction resumes them immediately. */
  var PING_MS=120000, JITTER_MS=15000, IDLE_MS=20*60000, MIN_GAP_MS=60000;
  var lastPing=0, lastActive=Date.now(), pingTimer=0;
  function sendPing(){
    if(document.hidden)return;
    if(Date.now()-lastActive>IDLE_MS)return;
    if(Date.now()-lastPing<MIN_GAP_MS)return;
    lastPing=Date.now();ping();
  }
  function schedule(){
    clearTimeout(pingTimer);
    pingTimer=setTimeout(function(){sendPing();schedule()},PING_MS+Math.round((Math.random()*2-1)*JITTER_MS));
  }
  function active(){
    var idle=Date.now()-lastActive>IDLE_MS;
    lastActive=Date.now();
    if(idle)sendPing();
  }
  ['pointerdown','keydown','touchstart','scroll'].forEach(function(t){window.addEventListener(t,active,{passive:true})});
  document.addEventListener('visibilitychange',function(){if(!document.hidden){lastActive=Date.now();sendPing()}});
  trackCurrent();
  lastPing=Date.now();
  schedule();
})();
