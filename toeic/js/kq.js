'use strict';
/* Gửi bản tóm tắt kết quả của học viên lên Firestore (hocvien/{uid}) để thầy xem ở theo-doi.html.
   Bài học vẫn lưu trên máy như cũ; mất mạng hay Firebase lỗi thì bài học không bị ảnh hưởng, lần sau gửi lại. */
const KQ=(()=>{
 const off=GV||THU||typeof FB_CONFIG==='undefined'||!/^https?:$/.test(location.protocol);
 const WAIT=4000,SLOW=120000;      /* có kết quả mới: gửi sau 4 giây; chỉ thêm phút học: 2 phút một lần */
 let t=null,due=0,sentKey='',sentAll='',at=0,run=false,db=null,uid='',fails=0;
 /* mỗi buổi chiếm mấy ô trong lộ trình 96 buổi (buổi 20 cụm kiểu cũ chiếm 2), cùng cách tính với journey() */
 function span(){const at=d=>(d.week-1)*6+(d.type==='review'?6:d.day),own=DAYS.map(d=>[at(d),d.id]).sort((a,b)=>a[0]-b[0]),last=Math.max(...Object.keys(TOEIC.weeks))*6,o={};
  for(let i=1;i<=last;i++){const x=own.filter(y=>y[0]<=i).pop();if(x)o[x[1]]=(o[x[1]]||0)+1}return o}
 const cut=(s,n)=>String(s==null?'':s).slice(0,n);
 function quiz(x){const q=x&&x.q;if(!q||!q.list||!q.list.length||Object.keys(q.first||{}).length<q.list.length)return null;
  return{d:[Object.values(q.first).filter(Boolean).length,q.list.length],s:q.list.filter((c,i)=>!q.first[i]).slice(0,12).map(c=>cut(c.say,80))}}
 function sum(){
  const o={},sp=span();
  DAYS.forEach(d=>{const st=S.days[d.id];if(!st||!st.start&&!Object.keys(st.ok||{}).length)return;
   const b=st.b||{},T=P1(d),r=b.dict&&b.dict.r?Object.keys(b.dict.r).filter(i=>ITEMS[i]):[],m=b.mini&&b.mini.i>=T.length?b.mini:null,f=quiz(b.final),v=quiz(b.srs),bk=b.book&&b.book.done?b.book:null;
   o[d.id]={w:d.week,d:d.type==='review'?6:d.day,t:cut(d.title,80),o:sp[d.id]||1,
    p:Object.keys(st.ok||{}).length,n:STEPS[d.type].length-1,bd:st.start||null,x:st.done||null,m:Math.round((st.active||0)/60000),
    cx:f?f.d:null,cxs:f?f.s:[],on:v?v.d:null,ons:v?v.s:[],
    ct:r.length?[r.filter(i=>b.dict.r[i].ok).length,r.length]:null,
    cts:r.filter(i=>!b.dict.r[i].ok).slice(0,20).map(i=>({c:cut(ITEMS[i].dictation.full,120),g:cut((b.dict.r[i].g||[]).map(x=>x||'(trống)').join(' / ')||'bỏ qua',120),h:b.dict.r[i].tag==null?null:b.dict.r[i].tag})),
    p1:m?[T.filter((q,i)=>m.a[i]===q.answer).length,T.length]:null,
    p1s:m?T.map((q,i)=>m.a[i]===q.answer?null:{c:cut(q.options[q.answer],120),e:m.a[i]==null?'bỏ trống':cut(q.options[m.a[i]],120),b:cut(q.trap,120)}).filter(Boolean):[],
    sa:bk?[+bk.ok||0,+bk.n||0]:null,sas:bk?cut(bk.w,500):'',
    pdf:st.link||null,pn:st.linkAt||null,au:st.au&&st.au.url||null}});
  const bl=Object.keys(S.blind).filter(i=>ITEMS[i]),c=[0,0,0,0];bl.forEach(i=>S.blind[i].tags.forEach((n,k)=>c[k]+=n));
  return{ten:cut(S.name.trim().replace(/\s+/g,' '),60),ch:streak(),buoi:o,dd:{c,s:bl.filter(i=>!S.blind[i].fixed).sort((a,b)=>S.blind[b].n-S.blind[a].n).slice(0,20).map(i=>cut(ITEMS[i].dictation.full,120))}}}
 const keyOf=x=>JSON.stringify(x,(k,v)=>k==='m'?undefined:v);
 const lib=()=>window.FB?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/fb-hv.js';s.onload=ok;s.onerror=()=>{s.remove();no(new Error('lib'))};document.head.appendChild(s)});
 async function open(){if(uid)return;await lib();
  if(!db){const app=FB.initializeApp(FB_CONFIG);open.auth=FB.initializeAuth(app,{persistence:[FB.indexedDBLocalPersistence,FB.browserLocalPersistence]});db=FB.getFirestore(app);
   if(window.FB_EMU){FB.connectAuthEmulator(open.auth,'http://127.0.0.1:9099',{disableWarnings:true});FB.connectFirestoreEmulator(db,'127.0.0.1',8085)}}
  await open.auth.authStateReady();uid=(open.auth.currentUser||(await FB.signInAnonymously(open.auth)).user).uid}
 async function send(){
  t=null;due=0;if(run)return ping();if(S.name.trim().length<2)return;
  run=true;let again=0;
  try{const x=sum(),k=keyOf(x),a=JSON.stringify(x);if(a!==sentAll){await open();await FB.setDoc(FB.doc(db,'hocvien',uid),Object.assign({cap:FB.serverTimestamp()},x),{merge:true});sentKey=k;sentAll=a;at=Date.now()}fails=0}
  catch(e){console.warn('Chưa gửi được kết quả lên bảng theo dõi:',e&&e.code||e);again=Math.min(600000,15000*Math.pow(2,fails++))}
  run=false;if(again)plan(again)}
 function plan(ms){const w=Date.now()+ms;if(t&&due<=w)return;clearTimeout(t);due=w;t=setTimeout(send,ms)}
 function ping(){if(off||fails&&t)return;const k=keyOf(sum());plan(k!==sentKey?WAIT:Math.max(WAIT,SLOW-(Date.now()-at)))}
 if(!off){window.pingKQ=ping;addEventListener('online',()=>{fails=0;plan(1000)});ping()}
 return{ping,sum,off}
})();
