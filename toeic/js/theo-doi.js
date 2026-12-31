'use strict';
/* Trang của thầy: đọc hocvien/* trên Firestore theo thời gian thực. Chỉ tài khoản của thầy đọc được (xem firebase/firestore.rules). */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TONG=96,TAGS=['Từ mới chưa biết','Biết mặt chữ nhưng sai trọng âm','Không tách được nối âm / nuốt âm cuối','Bị lạ giọng Anh – Úc'];
const app=FB.initializeApp(FB_CONFIG),auth=FB.getAuth(app),db=FB.getFirestore(app);
if(window.FB_EMU){FB.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});FB.connectFirestoreEmulator(db,'127.0.0.1',8085)}
let docs=null,unsub=null,open_='',f={q:'',w:'',s:'cap'},opened=new Set();
const arr=x=>Array.isArray(x)?x:[],num=x=>typeof x==='number'&&isFinite(x)?x:0,pair=x=>Array.isArray(x)&&num(x[1])>0?[num(x[0]),num(x[1])]:null;
const link=u=>/^https:\/\/(drive|docs)\.google\.com\//.test(u||'')?u:'';
const day0=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
function ago(t){if(!t)return'chưa rõ';const n=Math.round((day0(Date.now())-day0(t))/864e5),h=new Date(t).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});return n<=0?'Hôm nay '+h:n===1?'Hôm qua '+h:n+' ngày trước'}
const p2=n=>String(n).padStart(2,'0'),date=t=>{if(!t)return'';const d=new Date(t);return`${p2(d.getDate())}/${p2(d.getMonth()+1)} lúc ${p2(d.getHours())}:${p2(d.getMinutes())}`};
const key=s=>String(s||'').normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();

/* chưa đăng nhập: cùng họ tên trên nhiều máy được gộp một dòng; đã đăng nhập Gmail: mỗi tài khoản một dòng; mỗi buổi lấy bản làm xa hơn */
function people(){
 const m=new Map(),rank=b=>[b.pdf?1:0,b.x?1:0,num(b.p),num(b.bd)];
 const gg={};docs.forEach(x=>{if(x.gg)(gg[key(x.ten)]=gg[key(x.ten)]||[]).push(x.id)});
 docs.slice().sort((a,b)=>(b.gg?1:0)-(a.gg?1:0)).forEach(x=>{const n=key(x.ten),k=x.gg?'g:'+x.id:(gg[n]||[]).length===1?'g:'+gg[n][0]:n,o=m.get(k)||{k,ten:x.ten,cap:0,ch:0,ids:[],gg:!!x.gg,buoi:{},c:[0,0,0,0],dd:new Set()};m.set(k,o);o.ids.push(x.id);
  if(x.cap>=o.cap){o.cap=x.cap;o.ten=x.ten}o.ch=Math.max(o.ch,num(x.ch));
  Object.entries(x.buoi||{}).forEach(([id,b])=>{if(!b||typeof b!=='object')return;const a=o.buoi[id];if(!a||(()=>{const p=rank(b),q=rank(a);for(let i=0;i<4;i++)if(p[i]!==q[i])return p[i]>q[i];return false})())o.buoi[id]=b});
  if(o.gg&&!x.gg)return; /* bài trên máy đã nằm trong tài khoản Google, không cộng hai lần */
  arr((x.dd||{}).c).forEach((n,i)=>{if(i<4)o.c[i]+=num(n)});arr((x.dd||{}).s).forEach(s=>o.dd.add(s))});
 return[...m.values()].map(o=>{o.b=Object.entries(o.buoi).map(([id,b])=>Object.assign({id},b)).sort((a,b)=>num(a.w)-num(b.w)||num(a.d)-num(b.d));return o})}
const pick=o=>f.w?o.b.filter(b=>String(b.w)===f.w):o.b;
function stat(o){const B=pick(o),avg=k=>{const p=B.map(b=>pair(b[k])).filter(Boolean),n=p.reduce((a,x)=>a+x[1],0);return n?Math.round(100*p.reduce((a,x)=>a+x[0],0)/n):null};
 const xong=o.b.filter(b=>b.x);return{pt:Math.min(TONG,xong.reduce((a,b)=>a+(num(b.o)||1),0)),xong:B.filter(b=>b.x).length,no:B.filter(b=>b.x&&!b.pdf).length,ct:avg('ct'),p1:avg('p1'),cx:avg('cx'),sa:avg('sa'),m:B.reduce((a,b)=>a+num(b.m),0)}}
/* bài nộp mới nhất: theo giờ nộp, bài cũ chưa ghi giờ nộp thì theo giờ học xong */
const nopAt=b=>num(b.pn)||num(b.x),buoiTen=b=>`Tuần ${num(b.w)}, ${num(b.d)===6?'Thứ 7':'Ngày '+num(b.d)}`;
const moiNop=o=>pick(o).filter(b=>link(b.pdf)).sort((a,b)=>nopAt(b)-nopAt(a))[0];
const aPdf=(b,t)=>`<a class="pdf" href="${esc(link(b.pdf))}" target="_blank" rel="noopener">${t}</a>`;
const pc=n=>n==null?'<span class="mute">chưa có</span>':`<span class="${n<60?'lo':''}">${n}%</span>`;

function bar(u){$('#top').innerHTML=`<div class="bar"><a class="brand" href="./?gv=1"><span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Kết quả học viên</a><a href="./?gv=1">Xem bài học</a>${u?'<a href="#" id="out">Đăng xuất</a>':''}</div>`;if(u)$('#out').onclick=e=>{e.preventDefault();FB.signOut(auth)}}
function login(msg){bar();$('#main').innerHTML=`<div class="card login"><h1>Kết quả học viên</h1><p>Trang này chỉ dành cho thầy. Thầy đăng nhập bằng tài khoản Google của mình để xem.</p><button class="btn" id="in">Đăng nhập bằng Google</button><div id="lm" aria-live="polite">${msg?`<p class="late">${esc(msg)}</p>`:''}</div></div>`;
 $('#in').onclick=()=>{$('#in').disabled=true;FB.signInWithPopup(auth,new FB.GoogleAuthProvider()).catch(e=>login(e.code==='auth/popup-blocked'?'Trình duyệt chặn cửa sổ đăng nhập. Thầy cho phép cửa sổ bật lên rồi bấm lại.':/closed|cancelled/.test(e.code)?'':'Chưa đăng nhập được ('+(e.code||e.message)+').'))}}

function home(){
 const P=people(),now=Date.now(),wk=[...new Set(P.flatMap(o=>o.b.map(b=>num(b.w))))].filter(Boolean).sort((a,b)=>a-b),nd=P.map(o=>Object.assign({o},stat(o)));
 const late=o=>day0(now)-day0(o.cap)>=3*864e5;
 $('#main').innerHTML=`<h1>Kết quả học viên</h1><p class="mute">Bảng tự cập nhật khi học viên đang làm bài và có mạng.</p>
 <section class="sum"><div><strong>${P.length}</strong><small>học viên</small></div><div><strong>${P.filter(o=>day0(o.cap)===day0(now)).length}</strong><small>vào web hôm nay</small></div><div><strong>${P.filter(late).length}</strong><small>vắng từ 3 ngày trở lên</small></div><div><strong>${nd.reduce((a,x)=>a+x.no,0)}</strong><small>buổi học xong nhưng chưa nộp</small></div></section>
 <div class="tools"><label>Tìm tên<input class="txt" id="q" type="search" value="${esc(f.q)}"></label><label>Kết quả của<select class="txt" id="w"><option value="">Tất cả các tuần</option>${wk.map(w=>`<option value="${w}" ${f.w===String(w)?'selected':''}>Tuần ${w}</option>`).join('')}</select></label><label>Sắp xếp<select class="txt" id="s">${[['cap','Mới vào gần đây'],['vang','Vắng lâu nhất'],['ten','Tên A đến Z'],['pt','Đi xa nhất'],['ct','Chính tả thấp nhất']].map(x=>`<option value="${x[0]}" ${f.s===x[0]?'selected':''}>${x[1]}</option>`).join('')}</select></label></div>
 <div id="ds"></div>`;
 const list=()=>{const last=s=>s.trim().split(/\s+/).pop(),by={cap:(a,b)=>b.o.cap-a.o.cap,vang:(a,b)=>a.o.cap-b.o.cap,ten:(a,b)=>last(a.o.ten).localeCompare(last(b.o.ten),'vi'),pt:(a,b)=>b.pt-a.pt,ct:(a,b)=>(a.ct==null?999:a.ct)-(b.ct==null?999:b.ct)}[f.s];
  const plain=s=>key(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d'),L=nd.filter(x=>plain(x.o.ten).includes(plain(f.q))).sort(by);
  $('#ds').innerHTML=L.length?`<table><thead><tr><th>Học viên</th><th>Lộ trình 16 tuần</th><th>Vào web gần nhất</th><th>Buổi xong</th><th>Bài nộp mới nhất</th><th>Chưa nộp</th><th>Chính tả</th><th>Part 1</th><th>Phản xạ</th></tr></thead><tbody>${L.map(x=>`<tr><td><button class="nm" data-k="${esc(x.o.k)}">${esc(x.o.ten)}</button>${x.o.gg?'<br><span class="mute">đăng nhập Gmail</span>':x.o.ids.length>1?`<br><span class="mute">học trên ${x.o.ids.length} máy</span>`:''}</td><td class="num" data-l="Lộ trình"><span class="bar2"><i style="width:${100*x.pt/TONG}%"></i></span>${Math.round(100*x.pt/TONG)}%</td><td data-l="Vào web gần nhất"><span class="${late(x.o)?'late':''}">${ago(x.o.cap)}</span></td><td class="num" data-l="Buổi xong">${x.xong}</td><td data-l="Bài nộp mới nhất">${(b=>b?aPdf(b,'Mở PDF')+`<br><span class="mute">${buoiTen(b)}</span>`:'<span class="mute">chưa có</span>')(moiNop(x.o))}</td><td class="num" data-l="Chưa nộp">${x.no||0}</td><td class="num" data-l="Chính tả">${pc(x.ct)}</td><td class="num" data-l="Part 1">${pc(x.p1)}</td><td class="num" data-l="Phản xạ">${pc(x.cx)}</td></tr>`).join('')}</tbody></table>`
   :`<div class="card"><p>${P.length?'Không có học viên nào khớp tên này.':'Chưa có kết quả nào. Khi học viên mở lại web và làm bài, tên các em sẽ hiện ở đây.'}</p></div>`;
  $$('.nm').forEach(b=>b.onclick=()=>{open_=b.dataset.k;opened.clear();history.pushState(null,'','#hv');draw();scrollTo(0,0)})};
 list();$('#q').oninput=e=>{f.q=e.target.value;list()};$('#w').onchange=e=>{f.w=e.target.value;home()};$('#s').onchange=e=>{f.s=e.target.value;list()}}

const li=a=>`<ul>${a.join('')}</ul>`;
function detail(o){
 const s=stat(o),c=o.c,mx=Math.max(1,...c),v=x=>{const p=pair(x);return p?`<span class="v ${p[0]/p[1]<.6?'lo':''}">${p[0]}/${p[1]}</span>`:'<span class="mute">chưa làm</span>'};
 $('#main').innerHTML=`<button class="back" id="bk">Về danh sách học viên</button><h1>${esc(o.ten)}</h1><p class="mute">Vào web gần nhất: ${ago(o.cap)}. ${o.gg?'Em này đã đăng nhập Gmail, học trên nhiều máy vẫn chung một kết quả.':o.ids.length>1?`Em này học trên ${o.ids.length} máy hoặc trình duyệt, kết quả đã gộp theo họ tên.`:''}</p>
 <section class="sum"><div><strong>${Math.round(100*s.pt/TONG)}%</strong><small>lộ trình, ${s.pt}/${TONG} buổi</small></div><div><strong>${o.ch}</strong><small>ngày học liên tiếp ở lần học gần nhất</small></div><div><strong>${o.b.reduce((a,b)=>a+num(b.m),0)}</strong><small>phút học thật</small></div><div><strong>${o.b.filter(b=>b.x&&!b.pdf).length}</strong><small>buổi xong nhưng chưa nộp</small></div></section>
 <h2 style="margin:26px 0 8px">Từng buổi học</h2>${o.b.length?o.b.slice().reverse().map(b=>{
  const pdf=link(b.pdf),au=link(b.au),ct=arr(b.cts),p1=arr(b.p1s),cx=arr(b.cxs),on=arr(b.ons),h=[];
  if(ct.length)h.push(`<h4>Chép chính tả sai</h4>${li(ct.map(x=>`<li><span lang="en">${esc(x.c)}</span><span class="k">Em điền: ${esc(x.g)}${TAGS[x.h]?'. Nguyên nhân em chọn: '+esc(TAGS[x.h]):''}</span></li>`))}`);
  if(p1.length)h.push(`<h4>Part 1 sai</h4>${li(p1.map(x=>`<li><span lang="en">Đáp án: ${esc(x.c)}</span><span class="k">Em chọn: ${esc(x.e)}${x.b?' (bẫy: '+esc(x.b)+')':''}</span></li>`))}`);
  if(cx.length)h.push(`<h4>Phản xạ sai hoặc hết giờ</h4><p lang="en">${cx.map(esc).join('; ')}</p>`);
  if(on.length)h.push(`<h4>Cụm ôn lại còn quên</h4><p lang="en">${on.map(esc).join('; ')}</p>`);
  if(b.sas)h.push(`<h4>Câu sai khi làm sách, em tự ghi</h4><p>${esc(b.sas)}</p>`);
  return`<details class="b" data-id="${esc(b.id)}" ${opened.has(b.id)?'open':''}><summary><b>${esc(b.t)}<small>${buoiTen(b)}. ${b.x?'Xong '+date(b.x):`Đang học, xong ${num(b.p)}/${num(b.n)} phần`}. ${num(b.m)} phút</small></b><span><span class="k">Chính tả</span>${v(b.ct)}</span><span><span class="k">Part 1</span>${v(b.p1)}</span><span><span class="k">${b.cx||!b.on?'Phản xạ':'Ôn lại'}</span>${v(b.cx||b.on)}</span><span><span class="k">Làm sách</span>${Array.isArray(b.sa)&&!num(b.sa[1])?'<span class="v">Đã học</span>':v(b.sa)}</span><span class="st ${pdf?'ok':'no'}">${pdf?`Đã nộp${aPdf(b,'Mở PDF')}`:b.x?'Chưa nộp':'Đang học'}</span></summary><div class="in">${pdf||au?`<p>${pdf?`<a href="${esc(pdf)}" target="_blank" rel="noopener">Mở PDF bài nộp</a>${b.pn?` <span class="mute">nộp ${date(b.pn)}</span>`:''}`:''}${pdf&&au?' &nbsp; ':''}${au?`<a href="${esc(au)}" target="_blank" rel="noopener">Nghe bài ghi âm</a>`:''}</p>`:''}${h.join('')||'<p class="mute">Chưa có câu sai nào được ghi nhận ở buổi này.</p>'}</div></details>`}).join(''):'<p>Em này chưa bắt đầu buổi nào.</p>'}
 <h2 style="margin:32px 0 8px">Tai em hay hụt ở đâu</h2>${c.some(Boolean)?`<div class="tw"><table>${TAGS.map((t,i)=>`<tr><td style="width:46%">${t}</td><td><span class="bar2" style="width:100%"><i style="width:${100*c[i]/mx}%"></i></span></td><td>${c[i]}</td></tr>`).join('')}</table></div>`:'<p class="mute">Chưa ghi nhận lần nghe hụt nào.</p>'}${o.dd.size?`<h3 style="margin-top:18px">Câu còn hụt</h3>${li([...o.dd].slice(0,30).map(x=>`<li lang="en">${esc(x)}</li>`))}`:''}
 <p style="margin-top:36px"><button class="btn sec" id="del">Xóa học viên này khỏi bảng</button></p><p class="mute">Chỉ xóa trên bảng này, không xóa PDF trong Drive hay bài trên máy của em. Nếu em mở lại web, tên em sẽ hiện lại.</p><div id="dm"></div>`;
 $('#bk').onclick=()=>history.back();$$('.b').forEach(d=>d.ontoggle=()=>opened[d.open?'add':'delete'](d.dataset.id));
 $('#del').onclick=()=>{$('#dm').innerHTML=`<p><b>Xóa ${esc(o.ten)} khỏi bảng? Việc này không hoàn tác được.</b></p><div class="row"><button class="btn" id="yes">Xóa</button><button class="btn sec" id="no">Giữ lại</button></div>`;$('#no').onclick=()=>$('#dm').innerHTML='';$('#yes').onclick=()=>Promise.all(o.ids.map(i=>FB.deleteDoc(FB.doc(db,'hocvien',i)))).then(()=>history.back(),e=>{$('#dm').innerHTML='<p class="late">Chưa xóa được ('+esc(e.code)+').</p>'})}}
function draw(){if(!docs)return;const o=open_&&people().find(x=>x.k===open_);if(o)return detail(o);open_='';const a=document.activeElement,q=a&&a.id==='q',p=q&&a.selectionStart;home();if(q){$('#q').focus();try{$('#q').setSelectionRange(p,p)}catch(e){}}}
addEventListener('popstate',()=>{open_='';draw()});
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
FB.onAuthStateChanged(auth,u=>{
 if(unsub){unsub();unsub=null}docs=null;open_='';
 if(!u||u.isAnonymous)return login();
 bar(u);$('#main').innerHTML='<p>Đang tải kết quả…</p>';
 unsub=FB.onSnapshot(FB.collection(db,'hocvien'),s=>{docs=s.docs.map(d=>{const x=d.data({serverTimestamps:'estimate'});return Object.assign({id:d.id},x,{cap:x.cap&&x.cap.toMillis?x.cap.toMillis():0})});draw()},
  e=>{if(e.code==='permission-denied')FB.signOut(auth).then(()=>login('Tài khoản này không có quyền xem. Thầy đăng nhập đúng tài khoản của thầy.'));else $('#main').innerHTML=`<p class="late">Chưa tải được kết quả (${esc(e.code)}). Thầy tải lại trang.</p>`})});
