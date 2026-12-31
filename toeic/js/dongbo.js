'use strict';
/* Đăng nhập Google và đồng bộ tiến độ của học viên qua Firestore.
   tiendo/{uid}: phần chung (tên, lịch ôn, điểm điếc, highlight, ngày học) và số bản của từng buổi; tiendo/{uid}/buoi/{id}: từng buổi.
   Bản trên máy vẫn là bản chính khi đang học; mất mạng thì học bình thường, có mạng lại thì gộp. Đoạn ghi âm chưa nộp chỉ nằm trên máy đã ghi. */
const FBX=(()=>{
 const off=GV||THU||typeof FB_CONFIG==='undefined'||!/^https?:$/.test(location.protocol)||/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&!window.FB_EMU; /* chạy thử trên máy không gửi gì lên bảng thật */
 let p=null,o=null;
 const lib=()=>window.FB?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/fb-hv.js?v=2';s.onload=ok;s.onerror=()=>{s.remove();no(new Error('lib'))};document.head.appendChild(s)});
 /* trả về {auth,db}; gọi nhiều lần vẫn chỉ mở một lần */
 function open(){return p||(p=(async()=>{await lib();
   if(!o){const app=FB.initializeApp(FB_CONFIG),auth=FB.initializeAuth(app,{persistence:[FB.indexedDBLocalPersistence,FB.browserLocalPersistence],popupRedirectResolver:FB.browserPopupRedirectResolver}),db=FB.getFirestore(app);
    if(window.FB_EMU){FB.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});FB.connectFirestoreEmulator(db,'127.0.0.1',8085)}o={auth,db}}
   await o.auth.authStateReady();return o})().catch(e=>{p=null;throw e}))}
 return{off,open,get now(){return o}}
})();

const DB=(()=>{
 const off=FBX.off,LK=KEY+':dn',BK=KEY+':cu',FAST=30000,SLOW=180000;
 /* L: tài khoản đang gắn với máy này và số bản đã khớp lần gần nhất */
 let L=null,run=null,t=null,due=0,fails=0,at=0,msg='',tried=false;
 try{L=JSON.parse(localStorage.getItem(LK))}catch(e){}
 const putL=()=>{try{L?localStorage.setItem(LK,JSON.stringify(L)):localStorage.removeItem(LK)}catch(e){}};
 const hash=s=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}return(a>>>0).toString(36)+(b>>>0).toString(36)};
 const dayJ=d=>JSON.stringify(d,(k,v)=>k==='rec'?undefined:v),restOf=s=>({name:s.name||'',srs:s.srs||{},blind:s.blind||{},hl:s.hl||{},log:s.log||{}}),restJ=s=>JSON.stringify(restOf(s));
 const real=d=>!!d&&(!!d.start||Object.keys(d.ok||{}).length>0),has=s=>Object.values(s.days||{}).some(real)||Object.keys(s.srs||{}).length>0;
 const nameKey=s=>String(s||'').normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
 const rank=d=>[d.link?1:0,d.done?1:0,Object.keys(d.ok||{}).length,d.active||0];
 /* hai máy cùng học một buổi: giữ bản đi xa hơn */
 function mergeDay(a,b){if(!a)return b;if(!b)return a;const x=rank(a),y=rank(b);for(let i=0;i<4;i++)if(x[i]!==y[i])return x[i]>y[i]?a:b;return a}
 function mergeRest(a,b){const o={name:a.name.trim()?a.name:b.name,srs:Object.assign({},b.srs),blind:Object.assign({},b.blind),hl:Object.assign({},b.hl),log:Object.assign({},b.log,a.log)};
  for(const i in a.srs){const x=a.srs[i],y=o.srs[i];if(!y||x.due>y.due||x.due===y.due&&(x.miss||0)>=(y.miss||0))o.srs[i]=x}
  for(const i in a.blind){const x=a.blind[i],y=o.blind[i];if(!y||x.n>y.n||x.n===y.n&&x.fixed)o.blind[i]=x}
  for(const k in a.hl)if(!o.hl[k]||a.hl[k].length>=o.hl[k].length)o.hl[k]=a.hl[k];return o}
 const home=()=>!!$('#nm'),refs=(db,u)=>({m:FB.doc(db,'tiendo',u),d:id=>FB.doc(db,'tiendo',u,'buoi',id)});
 const user=()=>{const o=FBX.now,u=o&&o.auth.currentUser;return u&&!u.isAnonymous?u:null},live=()=>{const u=user();return!!(L&&u&&u.uid===L.uid)};

 /* một lượt: đọc trên mạng, gộp, ghi lại trong cùng một giao dịch, rồi mới đưa vào máy. lock: buổi đang học, không thay dưới tay học viên */
 async function pass(lock){
  const {db}=await FBX.open();if(!live())throw{code:'can-dang-nhap'};
  const u=L.uid,R=refs(db,u),l0=JSON.parse(JSON.stringify(L)),J={};Object.keys(S.days).forEach(id=>{if(real(S.days[id]))J[id]=dayJ(S.days[id])});const rj=restJ(S);
  const out=await FB.runTransaction(db,async tx=>{
   const g=await tx.get(R.m),m=g.exists()?g.data():null,D=m&&m.d||{},o={days:{},rest:null,revs:{},n:m&&m.n||0,e:m&&m.e||0,wipe:false};
   if(m&&l0.e!=null&&o.e!==l0.e)o.wipe=true;                       /* tài khoản đã được xóa học lại trên máy khác: bỏ bản cũ của máy này */
   const mine=o.wipe?{}:J,base=o.wipe?{revs:{},h:{}}:l0,pull=Object.keys(D).filter(id=>D[id]!==(base.revs||{})[id]&&id!==lock),got={},w={};
   const S1=await Promise.all(pull.map(id=>tx.get(R.d(id))));pull.forEach((id,i)=>{if(S1[i].exists())got[id]=S1[i].data().j});
   for(const id of pull){if(!got[id])continue;const a=mine[id],r=JSON.parse(got[id]),same=!a||hash(a)===(base.h||{})[id],b=same?r:mergeDay(JSON.parse(a),r),j=JSON.stringify(b);o.days[id]=j;if(j!==got[id])w[id]=j}
   for(const id in mine)if(!(id in o.days)&&hash(mine[id])!==(base.h||{})[id]&&!(id===lock&&D[id]!==(base.revs||{})[id]&&D[id]))w[id]=o.days[id]=mine[id];
   const rr=m?Object.assign(restOf({}),JSON.parse(m.j)):null,lc=!o.wipe&&hash(rj)!==base.rh,rc=!!m&&(o.wipe||m.n!==base.n);
   const rest=!m?rj:rc?(lc?JSON.stringify(mergeRest(JSON.parse(rj),rr)):JSON.stringify(rr)):rj;
   const chg=Object.keys(w),wr=!m||rest!==JSON.stringify(rr);o.rest=rest;
   if(chg.length||wr){const d=Object.assign({},D);chg.forEach(id=>{d[id]=(D[id]||0)+1;tx.set(R.d(id),{j:w[id],r:d[id]})});o.n=(m&&m.n||0)+(wr?1:0);tx.set(R.m,{j:rest,d,n:o.n,e:o.e,cap:FB.serverTimestamp()});o.revs=d}else o.revs=D;
   o.keep=lock&&D[lock]&&D[lock]!==(base.revs||{})[lock]?lock:null;return o});
  if(frozen||!L||L.uid!==u)return;
  /* đưa vào máy; bài làm thêm trong lúc chờ mạng được gộp chứ không mất */
  let chgDay=false,cur=false;
  if(out.wipe){S.days={};chgDay=true}
  for(const id in out.days){const now=S.days[id]&&dayJ(S.days[id]);if(now===out.days[id])continue;const r=JSON.parse(out.days[id]);
   const b=!now||now===J[id]||out.wipe?r:mergeDay(S.days[id],r);if(b===S.days[id])continue;const rec=S.days[id]&&S.days[id].rec;if(rec)b.rec=rec;S.days[id]=b;chgDay=true;if(curDay&&curDay.id===id)cur=true}
  const nr=restJ(S),same=nr===rj||out.wipe;let ch=false;if(nr!==out.rest){const x=same?JSON.parse(out.rest):mergeRest(restOf(S),JSON.parse(out.rest));if(JSON.stringify(x)!==nr){Object.assign(S,x);ch=true}}
  const h=Object.assign({},out.wipe?{}:L.h);for(const id in out.days)h[id]=hash(out.days[id]);const rv=Object.assign({},out.revs);if(out.keep)rv[out.keep]=(L.revs||{})[out.keep]||0;
  L=Object.assign({},L,{revs:rv,h,rh:hash(out.rest),n:out.n,e:out.e,at:Date.now()});
  if(chgDay||ch){save();if(frozen)return}
  putL();
  if(Object.keys(S.days).some(id=>/^w\dd[1-5]$/.test(id)&&Object.keys(S.days[id].ok||{}).length&&!DAYS.some(d=>d.id===id))&&!sessionStorage.getItem('lich')){sessionStorage.setItem('lich','1');location.reload();return}
  if(cur||(chgDay||ch)&&home()&&document.activeElement!==$('#nm')){const y=scrollY,k=home();route();if(k)scrollTo(0,y)}
 }
 function sync(lock){if(run)return run;clearTimeout(t);t=null;at=Date.now();
  return run=pass(lock).then(()=>{fails=0;msg=''},e=>{msg=e&&e.code==='can-dang-nhap'?'dn':'loi';if(msg==='loi'){console.warn('Chưa đồng bộ được:',e&&e.code||e);fails++}throw e}).finally(()=>{run=null;ui();if(msg==='loi')plan(Math.min(600000,20000*Math.pow(2,fails-1)))})}
 const lockId=()=>curDay&&tried?curDay.id:null,quiet=()=>sync(lockId()).catch(()=>{});
 function plan(ms){const w=Date.now()+ms;if(t&&due<=w)return;clearTimeout(t);due=w;t=setTimeout(()=>{t=null;if(run)return plan(3000);if(!frozen)quiet()},ms)}
 let lastKey='';const keyNow=()=>Object.keys(S.days).map(i=>i+Object.keys(S.days[i].ok||{}).length+(S.days[i].link||'')+JSON.stringify(S.days[i].b).length).join()+Object.keys(S.srs).length+S.name;
 function ping(){if(off||!L||frozen||fails)return;const k=keyNow();if(k!==lastKey){lastKey=k;plan(Math.max(4000,FAST-(Date.now()-at)))}else plan(Math.max(4000,SLOW-(Date.now()-at)))}

 /* ---------- đăng nhập, đăng xuất ---------- */
 const inApp=/FBAN|FBAV|FB_IAB|Instagram|Zalo|\bLine\/|TikTok|musical_ly|BytedanceWebview|MicroMessenger/i.test(navigator.userAgent);
 const say=m=>{const e=$('#tkm');if(e)e.innerHTML=m?`<div class="fb warn">${esc(m)}</div>`:''};
 const errText=c=>/closed|cancelled/.test(c)?'':c==='auth/popup-blocked'?'Trình duyệt chặn cửa sổ đăng nhập. Em cho phép cửa sổ bật lên cho trang này rồi bấm lại.':c==='auth/network-request-failed'?'Mạng đang yếu nên chưa đăng nhập được. Em thử lại sau ít phút.':c==='auth/web-storage-unsupported'?'Trình duyệt này không cho lưu đăng nhập. Em mở trang bằng Chrome hoặc Safari ở cửa sổ thường, không dùng cửa sổ ẩn danh.':'Chưa đăng nhập được ('+c+'). Em thử lại, nếu vẫn lỗi thì báo thầy.';
 async function login(){if(!FBX.now)return say('Trang đang tải phần đăng nhập. Em đợi vài giây rồi bấm lại.');const pv=new FB.GoogleAuthProvider();pv.setCustomParameters({prompt:'select_account'});
  $('#gin').disabled=true;try{await enter((await(window.FB_LOGIN?window.FB_LOGIN(FBX.now.auth):FB.signInWithPopup(FBX.now.auth,pv))).user)}catch(e){ui();say(errText(e&&e.code||String(e&&e.message||e)))}}
 async function enter(u){
  if(L&&L.uid===u.uid){msg='';ui();return sync(null).catch(()=>{})}
  if(L){await FB.signOut(FBX.now.auth);ui();return say('Máy này đang gắn với tài khoản '+L.mail+'. Em đăng nhập đúng tài khoản đó, hoặc bấm Đăng xuất trước.')}
  let rm=null;try{const g=await FB.getDoc(refs(FBX.now.db,u.uid).m);rm=g.exists()?g.data():null}catch(e){await FB.signOut(FBX.now.auth);throw e}
  const rn=rm?JSON.parse(rm.j).name:'';
  if(has(S)&&nameKey(S.name)!==nameKey(rn)){const c=await ask(rn,!!rm,u.email);if(c==='huy'){await FB.signOut(FBX.now.auth);return ui()}
   if(c==='bo'){try{localStorage.setItem(BK,JSON.stringify(S))}catch(e){}S={v:1,name:'',srs:{},blind:{},days:{},hl:{}};save()}}
  if(!S.name.trim()&&!rm){S.name=(u.displayName||'').slice(0,60);save()}
  L={uid:u.uid,mail:u.email||'',revs:{},h:{},n:null,rh:''};putL();lastKey='';ui();
  if(window.pingKQ)pingKQ();await sync(null).catch(()=>{});if(home())route()}
 /* máy đang có bài dưới một tên khác: hỏi trước khi gộp để không lẫn bài của hai em dùng chung máy */
 const ask=(rn,rm,mail)=>new Promise(ok=>{const d=document.createElement('div');d.id='frozen';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','hoi');
  d.innerHTML=`<div class="card"><h2 id="hoi">Bài trên máy này có phải của em không?</h2><p>Máy này đang có bài của <b>${esc(S.name.trim()||'một bạn chưa ghi tên')}</b>. ${rm?`Tài khoản ${esc(mail)} đã có bài của <b>${esc(rn||'một bạn chưa ghi tên')}</b>.`:`Em vừa đăng nhập bằng ${esc(mail)}.`}</p><div class="row"><button class="btn" data-c="gop">Đúng, là bài của em</button><button class="btn sec" data-c="bo">Không, của bạn khác</button><button class="btn sec" data-c="huy">Hủy đăng nhập</button></div><p class="tip">Nếu chọn của bạn khác, bài cũ được cất riêng trên máy này để bạn ấy lấy lại.</p></div>`;
  document.body.appendChild(d);$('#top').inert=$('#main').inert=true;d.querySelectorAll('button').forEach(b=>b.onclick=()=>{d.remove();$('#top').inert=$('#main').inert=false;ok(b.dataset.c)});d.querySelector('button').focus()});
 const unsent=()=>DAYS.filter(d=>{const s=S.days[d.id];return s&&!s.link&&s.rec&&Object.values(s.rec).some(r=>Object.keys(r.s||{}).length)}).length;
 async function logout(){const n=unsent();if(!confirm((n?`Có ${n} buổi đã ghi âm nhưng chưa nộp. Đăng xuất sẽ xóa các bài ghi âm đó trên máy này. `:'')+'Đăng xuất và xóa bài trên máy này? Tiến độ vẫn còn trong tài khoản Google của em.'))return;
  if(run)await run.catch(()=>{});try{if(!live())throw 0;await sync(null)}catch(e){return say('Chưa lưu được bài mới nhất lên tài khoản nên chưa đăng xuất, để em không mất bài. '+(live()?'Em kiểm tra mạng rồi thử lại.':'Em đăng nhập lại rồi thử lại.'))}
  await clear();location.hash='#lich-hoc';location.reload()}
 async function clear(){frozen=true;clearTimeout(t);L=null;putL();try{localStorage.removeItem(KEY)}catch(e){}await rclear();try{await FB.signOut(FBX.now.auth)}catch(e){}}
 /* "Xóa hết, học lại từ đầu" khi đang đăng nhập: xóa cả bản trên tài khoản, các máy khác theo mốc e để không đẩy bài cũ lên lại */
 async function wipe(){const {db}=await FBX.open();if(!live())throw 0;if(run)await run.catch(()=>{});const R=refs(db,L.uid),e=Date.now(),nm=S.name;
  await FB.runTransaction(db,async tx=>{const g=await tx.get(R.m),m=g.exists()?g.data():{d:{},n:0};Object.keys(m.d).forEach(id=>tx.delete(R.d(id)));tx.set(R.m,{j:restJ({name:nm}),d:{},n:m.n+1,e,cap:FB.serverTimestamp()})});
  L=Object.assign({},L,{revs:{},h:{},n:null,rh:'',e});putL()}

 function ui(){const e=$('#tk');if(!e||off)return;const old=(()=>{try{return localStorage.getItem(BK)}catch(x){return null}})();let h;
  if(L){const hm=L.at?new Date(L.at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}):'';
   h=msg==='dn'?`<p><b>Em cần đăng nhập lại</b> bằng ${esc(L.mail)} để tiếp tục lưu bài lên tài khoản.</p><div class="row"><button class="btn sec" id="gin">Đăng nhập lại</button><button class="lnk" id="gout">Đăng xuất</button></div>`
   :`<p>Đã đăng nhập bằng <b>${esc(L.mail)}</b>. ${run?'Đang lưu bài lên tài khoản…':msg==='loi'?'Chưa lưu được lên tài khoản, trang sẽ tự thử lại. Bài vẫn còn trên máy này.':'Bài được lưu vào tài khoản'+(hm?', lần gần nhất lúc '+hm:'')+'.'}</p><div class="row"><button class="lnk" id="gsy">Lưu ngay</button><button class="lnk" id="gout">Đăng xuất</button></div>`}
  else h=inApp?'<p><b>Muốn học trên nhiều máy?</b> Google không cho đăng nhập trong Zalo, Facebook. Em bấm nút ba chấm ở góc, chọn mở bằng Chrome hoặc Safari, rồi đăng nhập ở đó.</p>'
   :'<p><b>Học trên nhiều máy?</b> Đăng nhập Gmail để đổi máy vẫn học tiếp và xem lại được bài đã làm.</p><div class="row"><button class="btn sec" id="gin">Đăng nhập bằng Google</button></div>';
  e.innerHTML=h+(old?'<p><button class="lnk" id="gold">Tải bài cũ đã cất trên máy này</button></p>':'')+'<div id="tkm" aria-live="polite"></div>';
  if($('#gin'))$('#gin').onclick=login;if($('#gout'))$('#gout').onclick=logout;if($('#gsy'))$('#gsy').onclick=()=>{fails=0;const p=sync(null);ui();p.catch(()=>{})};
  if($('#gold'))$('#gold').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([old],{type:'application/json'}));a.download='toeic-bai-cu.json';a.click()}}

 async function start(){
  if(!L){ui();tried=true;FBX.open().catch(()=>{});return}
  /* mở trang: lấy bản mới nhất trước khi cho bấm, chờ tối đa 7 giây */
  const v=document.createElement('div');v.id='frozen';v.setAttribute('role','status');v.innerHTML='<div class="card"><h2>Đang lấy bài mới nhất của em…</h2></div>';let done=false;
  const end=()=>{if(done)return;done=true;tried=true;clearTimeout(a);v.remove();if(!frozen)$('#top').inert=$('#main').inert=false};
  if(navigator.onLine!==false){document.body.appendChild(v);$('#top').inert=$('#main').inert=true}const a=setTimeout(end,7000);
  await sync(null).catch(()=>{});end();ui()}
 if(!off){window.pingDB=ping;start();
  addEventListener('online',()=>{if(L){fails=0;plan(1000)}});addEventListener('hashchange',()=>{if(L)plan(2500)});
  document.addEventListener('visibilitychange',()=>{if(!L||frozen||run)return;if(document.hidden)quiet();else if(Date.now()-at>20000)quiet()})}
 return{off,ui,sync,wipe,enter,get link(){return L},live}
})();
