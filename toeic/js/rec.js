'use strict';
/* Ghi âm cuối mỗi bài tập. Từng cụm được cắt riêng, lưu trong máy, khi nộp mới gộp thành MỘT file mp3. */
const RRATE=24000;
const R={ctx:null,stream:null,node:null,tok:0,sink:null,mem:{},run:false};

/* ---------- lưu đoạn ghi âm (IndexedDB, dự phòng bằng bộ nhớ tạm) ---------- */
let _rdb=null;
function rdb(){return _rdb||(_rdb=new Promise(ok=>{try{const q=indexedDB.open('toeic300rec',1);q.onupgradeneeded=()=>q.result.createObjectStore('seg');q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)}catch(e){ok(null)}}))}
const rkey=(d,i,k)=>KEY+'|'+d.id+'|'+i+'|'+k;
/* trả true khi đã nằm chắc trong máy; false: đoạn ghi chỉ còn trong bộ nhớ tạm của trang */
async function rput(k,v){R.mem[k]=v;const db=await rdb();if(!db)return false;return new Promise(ok=>{try{const t=db.transaction('seg','readwrite');t.objectStore('seg').put(v,k);t.oncomplete=()=>{delete R.mem[k];ok(true)};t.onerror=t.onabort=()=>ok(false)}catch(e){ok(false)}})}
async function rget(k){if(R.mem[k])return R.mem[k];const db=await rdb();if(!db)return null;return new Promise(ok=>{const q=db.transaction('seg').objectStore('seg').get(k);q.onsuccess=()=>ok(q.result||null);q.onerror=()=>ok(null)})}
async function rclear(){R.mem={};const db=await rdb();if(!db)return;return new Promise(ok=>{const t=db.transaction('seg','readwrite'),s=t.objectStore('seg'),q=s.openCursor();q.onsuccess=()=>{const c=q.result;if(c){if(String(c.key).startsWith(KEY+'|'))c.delete();c.continue()}};t.oncomplete=t.onerror=()=>ok()})}

/* ---------- mỗi bài ghi những gì ---------- */
function recItems(d,st,i){const L=recAll(d,st,i);return window.NOPTHU?L.slice(0,2):L}
function recAll(d,st,i){
 const ck=(id,own)=>{const t=ITEMS[id];return{t:t.chunk,m:t.sound_map,img:own?t.image:null,src:own?null:t.audio.us}};
 if(d.type==='learn'){
  if(i===0)return[].concat(...d.pairs.map(p=>p.words.map((w,s)=>({t:w,src:p.audio[s].us}))));
  if(i===1)return d.items.map(x=>ck(x.id));
  if(i===2)return d.dict.map(id=>({t:ITEMS[id].dictation.full,src:ITEMS[id].dictation.audio}));
  if(i===3)return d.part1.map(q=>({t:q.options[q.answer],src:q.ok}));
  if(i===4)return d.items.map(x=>ck(x.id,true));
  return[];
 }
 if(i===0){const ids=(st.b.due||[]).slice(),q=st.b.srs&&st.b.srs.q,bad={};if(q)q.list.forEach((c,k)=>{if(!q.first[k])bad[c.id]=1});return ids.sort((a,b)=>(bad[b]||0)-(bad[a]||0)).slice(0,10).map(id=>ck(id))}
 if(i===1)return d.minitest.map(q=>({t:q.options[q.answer],src:q.ok}));
 if(i===2)return(st.b.ids||[]).slice(0,12).map(id=>({t:ITEMS[id].dictation.full,src:ITEMS[id].dictation.audio}));
 return[];
}
const recSt=(st,i)=>{const r=st.rec||(st.rec={});return r[i]||(r[i]={s:{}})};
const segOk=s=>!!s&&(s.q===1||s.n>=2);
const recMiss=(d,st,i)=>{const L=recItems(d,st,i),s=((st.rec||{})[i]||{s:{}}).s;return L.map((_,k)=>k).filter(k=>!segOk(s[k]))};
/* bỏ dấu "đã ghi" của những đoạn không có trên máy này (ví dụ vừa khôi phục từ file sao lưu); trả về số đoạn thiếu */
async function recAudit(d,st){if(st.au&&st.au.url&&st.au.sig===recSig(d,st))return 0;let n=0;for(const i of recBlocks(d,st)){const s=recSt(st,i).s;for(const k of Object.keys(s))if(!await rget(rkey(d,i,k))){delete s[k];n++}}if(n)save();return n}
const recBlocks=(d,st)=>STEPS[d.type].map((s,i)=>i).filter(i=>recItems(d,st,i).length);

/* ---------- micro ---------- */
const WK=`class C extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===2048){this.port.postMessage(this.b.slice());this.n=0}}}return true}}registerProcessor('cap',C)`;
async function micOn(){
 if(R.stream&&R.stream.active&&R.ctx&&R.ctx.state!=='closed'){if(R.ctx.state==='suspended')await R.ctx.resume();return}
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw{name:'NoMic'};
 R.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
 const C=window.AudioContext||window.webkitAudioContext;R.ctx=new C();if(R.ctx.state==='suspended')await R.ctx.resume();
 const src=R.ctx.createMediaStreamSource(R.stream),mute=R.ctx.createGain();mute.gain.value=0;mute.connect(R.ctx.destination);
 const got=f=>{if(R.sink)R.sink(f)};
 try{const u=URL.createObjectURL(new Blob([WK],{type:'text/javascript'}));await R.ctx.audioWorklet.addModule(u);URL.revokeObjectURL(u);R.node=new AudioWorkletNode(R.ctx,'cap');R.node.port.onmessage=e=>got(e.data)}
 catch(e){R.node=R.ctx.createScriptProcessor(2048,1,1);R.node.onaudioprocess=e=>got(new Float32Array(e.inputBuffer.getChannelData(0)))}
 src.connect(R.node);R.node.connect(mute);
}
function recStop(){R.tok++;R.sink=null;R.run=false;if(R.stream){R.stream.getTracks().forEach(t=>t.stop());R.stream=null}if(R.ctx){try{R.ctx.close()}catch(e){}R.ctx=null}R.node=null}
const micErr=e=>{const n=e&&e.name;
 if(window.GVPREVIEW)return'Trang xem thử trong Claude không dùng được micro. Bạn mở file HTML trên máy bằng Chrome để thử phần ghi âm.';
 if(n==='NotAllowedError'||n==='SecurityError')return'Trình duyệt đang chặn micro. Em bấm biểu tượng bên trái địa chỉ trang, chọn Cho phép ở dòng Micro, rồi bấm ghi âm lại.';
 if(n==='NotFoundError')return'Máy chưa thấy micro nào. Em cắm tai nghe có micro rồi bấm ghi âm lại.';
 if(n==='NotReadableError')return'Micro đang bị một ứng dụng khác dùng (Zoom, Meet…). Em tắt ứng dụng đó rồi bấm ghi âm lại.';
 return'Trình duyệt này không ghi âm được. Em mở bài bằng Chrome hoặc Edge bản mới nhé.'};

/* thu một đoạn: dừng khi em nói xong (im 1,5 giây) hoặc hết giờ */
const SILENCE=1.5;
function capture(maxS,onLv){return new Promise(ok=>{
 const rate=R.ctx.sampleRate,buf=[],lv=[],me=R.tok;let n=0,first=-1,last=-1,run=0;
 R.sink=f=>{let s=0;for(let i=0;i<f.length;i++)s+=f[i]*f[i];const r=Math.sqrt(s/f.length);buf.push(f);lv.push(r);n+=f.length;const t=n/rate;
  if(r>.011){run++;if(run>=2){if(first<0)first=buf.length-2;last=buf.length-1}}else run=0;
  onLv&&onLv(r,t/maxS);
  const quiet=last>=0?(buf.length-1-last)*f.length/rate:0;
  if(t>=maxS||first>=0&&t>.9&&quiet>=SILENCE){R.sink=null;fin()}};
 async function fin(){if(me!==R.tok)return ok(null);const sz=buf[0].length,pad=Math.ceil(.22*rate/sz),v=first>=0&&(last-first+1)*sz/rate>.12;
  const a=v?Math.max(0,first-pad):0,b=v?Math.min(buf.length-1,last+pad):buf.length-1,x=new Float32Array((b-a+1)*sz);for(let i=a;i<=b;i++)x.set(buf[i],(i-a)*sz);
  ok({pcm:await to24(x,rate),q:v?1:0})}
 R.sinkEnd=()=>ok(null)})}
async function to24(x,rate){let y=x;if(rate!==RRATE){const n=Math.max(1,Math.ceil(x.length*RRATE/rate)),o=new OfflineAudioContext(1,n,RRATE),b=o.createBuffer(1,x.length,rate);b.copyToChannel(x,0);const s=o.createBufferSource();s.buffer=b;s.connect(o.destination);s.start();y=(await o.startRendering()).getChannelData(0)}
 const z=new Int16Array(y.length);for(let i=0;i<y.length;i++)z[i]=Math.max(-1,Math.min(1,y[i]))*32767;return z}
function wavUrl(p){const h=new DataView(new ArrayBuffer(44)),w=(o,s)=>[...s].forEach((c,i)=>h.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');h.setUint32(4,36+p.length*2,true);w(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);h.setUint32(24,RRATE,true);h.setUint32(28,RRATE*2,true);h.setUint16(32,2,true);h.setUint16(34,16,true);w(36,'data');h.setUint32(40,p.length*2,true);return URL.createObjectURL(new Blob([h,p],{type:'audio/wav'}))}

/* ---------- màn hình ghi âm ---------- */
function recStep(el,d,st,i,fin,back){
 const L=recItems(d,st,i),rs=recSt(st,i),own=!L[0].src,name=STEPS[d.type][i][0],word=d.type==='learn'&&i===0?'từ':(d.type==='learn'?i===2||i===3:i===1||i===2)?'câu':'cụm';
 let cur=-1;
 const ok=()=>L.filter((_,k)=>segOk(rs.s[k])).length,has=()=>L.filter((_,k)=>rs.s[k]).length;
 const big=x=>x.m?`<div class="smap rt" lang="en">${smap(x.m)}</div>`:`<div class="rt" lang="en">${esc(x.t)}</div>`;
 function idle(msg,cls){
  R.run=false;stop();KEYS={};const miss=L.map((_,k)=>k).filter(k=>!segOk(rs.s[k])),quiet=miss.filter(k=>rs.s[k]),all=!miss.length,none=!has();
  el.innerHTML=`<div class="card rec"><h2>Ghi âm bài ${i+1}: ${name}</h2>
  <p>${own?`Không có giọng mẫu. Em nhìn chữ và ảnh rồi đọc to từng ${word}.`:`Loa đọc mẫu từng ${word}, sau đó đến lượt em. Em nhìn chữ và nhại lại thật to.`} Micro chỉ thu lúc đến lượt em. Đọc xong một ${word}, em im lặng một nhịp là trang tự sang ${word} tiếp theo.</p>
  ${msg?`<div class="fb ${cls||'warn'}">${esc(msg)}</div>`:''}
  <p><b>${all?`Đã ghi đủ ${L.length} ${word}.`:none?`Có ${L.length} ${word} cần ghi.`:quiet.length===miss.length?`Có ${quiet.length} ${word} chưa nghe rõ giọng em.`:`Đã ghi ${ok()}/${L.length} ${word}.`}</b>${quiet.length&&!all?' Em đọc to hơn hoặc đưa micro lại gần rồi ghi lại nhé.':''}</p>
  <div class="row">${all?`<button class="btn auto" id="nx">${back?'Quay lại nộp bài':'Xong, sang phần tiếp theo'}</button><button class="btn sec" id="la">Nghe lại cả bài</button><button class="btn sec" id="re">Ghi lại từ đầu</button>`:`<button class="btn big rb auto" id="go">${none?'Ghi âm':`Ghi tiếp ${miss.length} ${word}`}</button>${back?'<button class="btn sec" id="sk">Quay lại nộp bài</button>':'<button class="btn sec" id="sk">Để sau, sang phần tiếp theo</button>'}`}</div>
  ${all?'':`<p class="mute">Phải ghi đủ mọi bài thì cuối buổi mới nộp được.</p>`}
  ${none?'':`<ol class="rl">${L.map((x,k)=>{const s=rs.s[k];return`<li class="${s?(s.q?'':'q'):'m'}"><span lang="en">${esc(x.t)}</span>${s?`<button class="btn sec" data-p="${k}">Nghe</button>`:''}<button class="btn sec" data-r="${k}">${s?'Ghi lại':'Ghi'}</button></li>`}).join('')}</ol>`}</div>`;
  const on=(s,f)=>{const e=$(s);if(e)e.onclick=f};
  on('#nx',leave);on('#sk',leave);on('#go',()=>rec(miss));on('#re',()=>rec(L.map((_,k)=>k)));on('#la',playAll);
  $$('[data-p]').forEach(b=>b.onclick=async()=>{const p=await rget(rkey(d,i,b.dataset.p));if(p)play(wavUrl(p));else{delete rs.s[b.dataset.p];save();idle('Đoạn này không còn trong máy, em ghi lại nhé.')}});
  $$('[data-r]').forEach(b=>b.onclick=()=>rec([+b.dataset.r]));
  KEYS.Enter=()=>all?leave():rec(miss);setView('');
 }
 function leave(){recStop();stop();fin()}
 async function playAll(){const a=[];for(let k=0;k<L.length;k++){const p=await rget(rkey(d,i,k));if(p){a.push(p,new Int16Array(RRATE*.35))}}const n=a.reduce((s,p)=>s+p.length,0),z=new Int16Array(n);let o=0;a.forEach(p=>{z.set(p,o);o+=p.length});play(wavUrl(z))}
 async function rec(list){
  if(R.run)return;R.run=true;stop();KEYS={};
  el.innerHTML='<div class="card rec"><h2>Đang mở micro…</h2><p>Trình duyệt hỏi quyền dùng micro thì em bấm <b>Cho phép</b>.</p></div>';
  try{await micOn()}catch(e){recStop();return idle(micErr(e),'bad')}
  const me=R.tok;let done=0;
  for(const k of list){if(me!==R.tok||!el.isConnected)return;cur=k;const x=L[k];
   el.innerHTML=`<div class="card rec on"><p class="mute" style="margin:0">Ghi âm bài ${i+1}: ${name} · ${word} ${done+1}/${list.length}</p><div class="prog"><i style="width:${100*done/list.length}%"></i></div>
   <div class="rs">${x.img?`<img src="${F(x.img)}" alt="">`:''}<div>${big(x)}<p class="turn" id="tn" aria-live="assertive"></p><div class="lv"><i id="lv"></i></div></div></div>
   <div class="row"><button class="btn sec" id="ps">Dừng ghi âm</button></div></div>`;
   const quit=()=>{R.tok++;R.sink=null;recStop();idle()};$('#ps').onclick=quit;KEYS={Escape:quit};
   let mx=5.5;
   if(x.src){$('#tn').textContent='Nghe mẫu';const r=await new Promise(ok=>play(x.src,{end:()=>ok(1),fail:()=>ok(0)}));if(me!==R.tok)return;mx=Math.max(3,(A.duration||2)*SHADOW_X+SILENCE+.5);if(!r){recStop();return idle('Loa bị chặn. Em bấm ghi âm lại.','bad')}}
   $('#tn').textContent='Đến em, đọc to';$('.rec').classList.add('me');
   const s=await capture(mx,(r,p)=>{const e=$('#lv');if(e)e.style.width=Math.min(100,r*500)+'%'});
   if(!s||me!==R.tok)return;
   if(!await rput(rkey(d,i,k),s.pcm))alarm('Máy này không lưu được bài ghi âm. Em nộp bài trước khi đóng hoặc tải lại trang nhé.');const o=rs.s[k];rs.s[k]={q:s.q,n:((o&&o.n)||0)+1,t:Date.now(),d:+(s.pcm.length/RRATE).toFixed(2)};save();done++;
   lastAct=Date.now();
  }
  recStop();idle();
 }
 idle();
}

/* ---------- gộp tất cả thành một file mp3 ---------- */
function lame(){return window.lamejs?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/lame.min.js';s.onload=ok;s.onerror=()=>no(new Error('không tải được bộ gộp âm thanh'));document.head.appendChild(s)})}
async function recMerge(d,st,onP){
 if(await recAudit(d,st)){const e=new Error('có đoạn ghi âm không còn trên máy này, em ghi lại các bài báo thiếu');e.miss=1;throw e}
 await lame();const gap=n=>new Int16Array(Math.round(RRATE*n)),beep=()=>{const z=new Int16Array(RRATE*.18|0);for(let i=0;i<z.length;i++)z[i]=Math.sin(2*Math.PI*660*i/RRATE)*5000*Math.min(1,i/300,(z.length-i)/300);return z};
 const parts=[],T=[];let n=0;const add=p=>{parts.push(p);n+=p.length};
 for(const i of recBlocks(d,st)){const L=recItems(d,st,i),rs=recSt(st,i),row={i,name:STEPS[d.type][i][0],t:0,its:[]};if(parts.length)add(gap(.5));add(beep());add(gap(.45));row.t=n/RRATE;
  for(let k=0;k<L.length;k++){const p=await rget(rkey(d,i,k));if(!p){delete rs.s[k];save();const e=new Error('thiếu đoạn ghi âm ở bài '+(i+1)+', em ghi lại phần đó');e.miss=1;throw e}
   let pk=1;for(let j=0;j<p.length;j++)pk=Math.max(pk,Math.abs(p[j]));const g=Math.min(6,22000/pk),z=new Int16Array(p.length);for(let j=0;j<p.length;j++)z[j]=p[j]*g;
   row.its.push({t:L[k].t,at:n/RRATE,q:rs.s[k]?rs.s[k].q:1});add(z);add(gap(.35))}
  T.push(row)}
 const all=new Int16Array(n);let o=0;parts.forEach(p=>{all.set(p,o);o+=p.length});
 const E=new lamejs.Mp3Encoder(1,RRATE,64),out=[],B=1152;let y=performance.now();
 for(let i=0;i<all.length;i+=B){const m=E.encodeBuffer(all.subarray(i,i+B));if(m.length)out.push(new Uint8Array(m));if(performance.now()-y>40){onP&&onP(i/all.length);await new Promise(r=>setTimeout(r));y=performance.now()}}
 const m=E.flush();if(m.length)out.push(new Uint8Array(m));
 return{blob:new Blob(out,{type:'audio/mpeg'}),sec:n/RRATE,T};
}
const recSig=(d,st)=>recBlocks(d,st).map(i=>i+':'+Object.entries(recSt(st,i).s).map(([k,s])=>k+'.'+s.t).join(',')).join('|');
const b64=b=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(String(f.result).split(',')[1]||'');f.onerror=()=>no(new Error('không đọc được file ghi âm'));f.readAsDataURL(b)});
/* cùng cách gửi với bài Shadowing đang dùng: Apps Script lưu file lên Drive rồi trả link */
async function recUpload(d,st,onP){
 const sig=recSig(d,st);if(st.au&&st.au.sig===sig&&st.au.url)return st.au;
 const r=await recMerge(d,st,p=>onP('Đang gộp các bài ghi âm… '+Math.round(p*100)+'%'));
 onP('Đang gửi file ghi âm lên Drive của thầy, em đừng đóng trang…');
 if(NOP_URL){const j=await nop({kind:'audio',data:await b64(r.blob),student:S.name.trim(),lesson:lesson(d).replace(' – Từ vựng Listening','')},120000);st.au={url:j.url,sig,sec:Math.round(r.sec),T:r.T};save();return st.au}
 const body=JSON.stringify({kind:'shadowing',student:S.name.trim(),lesson:lesson(d).replace(' – Từ vựng Listening','')+' - '+S.name.trim(),mime:'audio/mpeg',ext:'mp3',audio:await b64(r.blob),submittedAt:fmt(Date.now()),timeSpent:Math.max(1,Math.round(st.active/60000))+' phút'});
 const c=new AbortController(),tm=setTimeout(()=>c.abort(),120000);
 let j;try{const q=await fetch(SUBMIT_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body,signal:c.signal});j=await q.json()}catch(e){throw new Error('file ghi âm chưa gửi được')}finally{clearTimeout(tm)}
 if(!j||!j.url)throw new Error((j&&(j.message||j.error))||'Drive chưa trả link ghi âm');
 st.au={url:j.url,sig,sec:Math.round(r.sec),T:r.T};save();return st.au;
}
const mmss=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
/* phần ghi âm trong PDF: nút mở audio trên Drive và mốc giây từng cụm */
function recReport(d,st){
 const au=st.au&&st.au.sig===recSig(d,st)?st.au:null;
 if(!au)return`<h4>Bài ghi âm</h4><p>${recBlocks(d,st).some(i=>recMiss(d,st,i).length)?'Chưa ghi âm đủ.':'Đã ghi âm trên máy, chưa gửi lên Drive.'}</p>`;
 return`<div class="g"><h4>Bài ghi âm</h4><p><a class="lb" href="${esc(au.url)}">Nghe bài ghi âm (${mmss(au.sec)})</a></p><p class="u"><a href="${esc(au.url)}">${esc(au.url)}</a></p></div><table><tr><th style="width:27%">Bài</th><th>Mốc thời gian trong file</th></tr>${au.T.map(r=>`<tr><td>${r.i+1}. ${esc(r.name)}, từ ${mmss(r.t)}</td><td>${r.its.map(x=>`<b>${mmss(x.at)}</b> ${esc(x.t)}${x.q?'':' (rất nhỏ)'}`).join('; ')}</td></tr>`).join('')}</table>`;
}
