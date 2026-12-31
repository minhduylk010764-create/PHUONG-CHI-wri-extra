'use strict';
/* Khung chung cho cả 16 tuần. Nội dung nằm ở data/weekN.js */
const GV=/[?&]gv=1/.test(location.search)||!!window.GVPREVIEW;
const THU=!!window.NOPTHU; /* file nộp thử của giáo viên: ghi 2 mục mỗi bài rồi nộp thật */
const KEY=(GV?'gv-':THU?'thu-':'')+'toeic300v2:'+location.pathname.replace(/index\.html$/,'');
const SUBMIT_URL='https://script.google.com/macros/s/AKfycbxdAdv1azb682IKsFFUGiaW1pcplNEjj_QvNAhH6Acu6LVjfQpOjjUORmV0ZWQ0jQb9/exec';
/* Cổng nhận bài riêng của web TOEIC (Apps Script, lưu PDF và mp3 vào thư mục THÀNH CÔNG TOEIC 300+). Để trống thì dùng cổng cũ SUBMIT_URL. */
const NOP_URL='https://script.google.com/macros/s/AKfycbynrNnpoO1XhLBg5CgkmgWBcnNSzbpiuEf-58YCkPLMAUnBATkUbNPXiTZTS_pEB6lY/exec';
const SRS_GAP=[1,2,4,7];              /* ôn sau 1, 3, 7, 14 ngày kể từ hôm học */
const SRS_CAP=60, LIMIT=3, SLOW_WEEKS=4;
if(TOEIC.plan)TOEIC.plan(GV||THU?{}:(()=>{try{return JSON.parse(localStorage.getItem(KEY)).days||{}}catch(e){return{}}})());
const DAYS=[].concat(...Object.values(TOEIC.weeks).map(w=>w.days));
const ITEMS={};DAYS.forEach(d=>(d.items||[]).forEach(i=>ITEMS[i.id]=i));
const TAGS=['Từ mới chưa biết','Biết mặt chữ nhưng sai trọng âm','Không tách được nối âm / nuốt âm cuối','Bị lạ giọng Anh – Úc'];
const ACC={us:'Mỹ',uk:'Anh',au:'Úc'};
const F=p=>(window.PACK&&PACK[p])||p;   /* bản 1 file: lấy audio, ảnh nhúng sẵn */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const ymd=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return ymd(d)};
const vn=s=>s?s.split('-').reverse().slice(0,2).join('/'):'';

/* ---------- lưu trữ ---------- */
let S={v:1,name:'',srs:{},blind:{},days:{},hl:{}};
let lastRaw=null; /* bản lưu gần nhất tab này biết; khác đi nghĩa là tab khác vừa lưu */
try{lastRaw=localStorage.getItem(KEY);const o=JSON.parse(lastRaw);if(o&&o.v===1)S=Object.assign(S,o)}catch(e){}
let canSave=true,savedMsg='Bài tự lưu trên máy này';const sv=t=>{savedMsg=t;const e=$('#saved');if(e)e.textContent=t};
/* thông báo quan trọng, luôn hiện ở mọi cỡ màn hình */
function alarm(t){let e=$('#alarm');if(!e){e=document.createElement('div');e.id='alarm';e.setAttribute('role','alert');document.body.prepend(e)}e.textContent=t}
const saveBad=()=>{if(canSave){canSave=false;sv('Chưa lưu được bài')}alarm('Trình duyệt này không lưu được bài. Em đừng đóng trang khi đang làm dở, và báo thầy nhé.')};
/* hai tab cùng mở: tab nào thấy bản lưu mới hơn thì dừng lại, không ghi đè */
let frozen=false;
function freeze(){if(frozen)return;frozen=true;stop();recStop();clearTimeout(Q.t);cancelAnimationFrame(Q.raf);KEYS={};
 const d=document.createElement('div');d.id='frozen';d.setAttribute('role','alertdialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','fzt');d.innerHTML='<div class="card"><h2 id="fzt">Em đang mở bài ở một tab khác</h2><p>Tab này tạm dừng để không ghi đè lên bài của tab kia. Em đóng tab này, hoặc bấm nút dưới để học tiếp ở đây với bài mới nhất.</p><button class="btn" id="fz">Học tiếp ở tab này</button></div>';
 document.body.appendChild(d);$('#top').inert=$('#main').inert=true;$('#fz').onclick=()=>location.reload();$('#fz').focus()}
addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==lastRaw)freeze()});
addEventListener('pageshow',e=>{if(e.persisted)try{if(localStorage.getItem(KEY)!==lastRaw)freeze()}catch(x){}});
function save(){if(frozen)return;try{if(localStorage.getItem(KEY)!==lastRaw)return freeze();const t=JSON.stringify(S);localStorage.setItem(KEY,t);lastRaw=t;const d=new Date();
  if(!canSave){canSave=true;const a=$('#alarm');if(a)a.remove()}if(window.pingKQ)pingKQ();if(window.pingDB)pingDB();sv('Đã tự động lưu lúc '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'))}
 catch(e){saveBad()}}
const DS=id=>S.days[id]||(S.days[id]={start:0,active:0,ok:{},b:{}});

/* ---------- âm thanh ---------- */
const A=new Audio();A.preload='auto';let aTok=0;
const pg=on=>document.body.classList.toggle('playing',on);
function stop(){pg(false);aTok++;A.pause();cancelAnimationFrame(play.raf)}
function play(src,o={}){
 stop();const t=aTok;A.src=F(src);A.playbackRate=o.rate||1;A.preservesPitch=true;
 A.onplaying=()=>{if(t===aTok)pg(true)};
 A.onended=()=>{pg(false);if(t===aTok){cancelAnimationFrame(play.raf);o.tick&&o.tick(-1);o.end&&o.end()}};
 A.onerror=()=>{if(t===aTok){note('Không tải được âm thanh. Em kiểm tra mạng rồi bấm nghe lại.');o.fail&&o.fail()}};
 const p=A.play();if(p)p.catch(e=>{if(t===aTok&&e.name==='NotAllowedError'){note('Trình duyệt đang chặn âm thanh. Bấm nút nghe để bật.');o.fail&&o.fail()}});
 if(o.tick){const f=()=>{if(t!==aTok)return;o.tick(A.currentTime);play.raf=requestAnimationFrame(f)};f()}
}
const pre=s=>{const a=new Audio();a.preload='auto';a.src=F(s)};
function note(m){let n=$('#note');if(!n){n=document.createElement('div');n.id='note';n.className='fb warn';n.setAttribute('role','status');$('#main').prepend(n)}n.textContent=m;clearTimeout(note.t);note.t=setTimeout(()=>n.remove(),7000)}

/* ---------- bản đồ âm ---------- */
function smap(m,acc='us'){
 const flap=acc!=='uk';let h=esc(m).replace(/\{d\}/g,flap?'\u0001d\u0002':'t');
 h=h.replace(/\*(.+?)\*/g,'<b>$1</b>').replace(/~(.+?)~/g,(x,w)=>w.split(/( )/).map(p=>p===' '||!p?p:'<i class="wk">'+p+'</i>').join('')).replace(/\^(.+?)\^/g,'<em>$1</em>').replace(/‿/g,'<span class="lk">‿</span>');
 return h.replace(/\u0001/g,'<u>').replace(/\u0002/g,'</u>');
}
const ipa=s=>esc(s).replace(/\/[^\/\s][^\/]*\//g,m=>`<span style="white-space:nowrap">${m}</span>`);
const LEG=`<div class="leg"><span><span class="smap"><b>TO</b></span> trọng âm</span><span><span class="smap"><i class="wk">on a</i></span> âm lướt</span><span><span class="smap"><span class="lk">‿</span></span> nối âm</span><span><span class="smap"><em>ing</em></span> âm cuối</span><span><span class="smap"><u>d</u></span> chữ t đọc gần như d (Mỹ, Úc)</span></div>`;

/* ---------- phím ---------- */
let KEYS={};
document.addEventListener('keydown',e=>{
 if($('#hlmenu').classList.contains('show')&&e.key==='Escape'){closeMenu();return}
 let k=e.ctrlKey&&e.code==='Space'?'Tab':e.key==='Enter'&&e.shiftKey?'ShiftEnter':e.key;
 if(k==='Tab'&&(e.shiftKey||!KEYS.Tab))return;
 const inp=e.target.matches&&e.target.matches('input');
 if(/^[1-4a-d]$/i.test(k)&&inp&&!KEYS.typing)return;
 if(k==='Enter'&&e.target.matches&&e.target.matches('a,button')&&!e.target.classList.contains('auto'))return;
 const f=KEYS[k];if(f&&!e.repeat){e.preventDefault();f(e)}
 else if(f)e.preventDefault();
});

/* ---------- tính giờ học thật ---------- */
let lastAct=Date.now(),curDay=null;
['pointerdown','keydown','scroll'].forEach(ev=>addEventListener(ev,()=>lastAct=Date.now(),{passive:true}));
setInterval(()=>{if(curDay&&!document.hidden&&(Date.now()-lastAct<90000||!A.paused)){const d=DS(curDay.id);if(d.start&&!d.done){d.active+=5000;save()}}},5000);

/* ---------- chuỗi ngày học: xong ít nhất một phần là tính một ngày, nghỉ Chủ nhật không mất chuỗi ---------- */
const markDay=()=>{(S.log=S.log||{})[ymd()]=1};
function studied(){const o=Object.assign({},S.log);Object.values(S.days).forEach(d=>{if(d.done)o[ymd(new Date(d.done))]=1});return o}
function streak(){const o=studied(),d=new Date();let n=0;if(!o[ymd(d)])d.setDate(d.getDate()-1);for(;;d.setDate(d.getDate()-1)){if(o[ymd(d)])n++;else if(d.getDay()!==0)break}return n}
const ring=(ok,n)=>{const p=n?Math.round(100*ok/n):0,b=p>=80?`<span class="bst">${[...Array(16)].map((_,i)=>{const a=i/16*6.283,l=100+i%3*26;return`<i style="--x:${Math.cos(a)*l|0}px;--y:${Math.sin(a)*l|0}px;background:var(--${['sun','stress','pri','ok'][i%4]})"></i>`}).join('')}</span>`:'';return`<div class="ring" style="--p:${p};--rc:var(--${p>=80?'ok':p>=50?'sun':'stress'})">${b}<b>${ok}/${n}</b></div>`};

/* ---------- SRS ---------- */
const due=(t=ymd())=>Object.keys(S.srs).filter(id=>ITEMS[id]&&S.srs[id].due<=t).sort((a,b)=>(S.srs[b].miss-S.srs[a].miss)||(S.srs[a].due<S.srs[b].due?-1:1));
function srsAdd(id,ok){const c=S.srs[id];if(!c)S.srs[id]={st:0,due:plus(1),miss:ok?0:1};else if(!ok){c.st=0;c.due=plus(1);c.miss++}}
function srsHit(id,ok){const c=S.srs[id];if(!c)return srsAdd(id,ok);
 if(!ok){c.st=0;c.due=plus(1);c.miss++}else{c.st++;c.due=c.st>=SRS_GAP.length?'9999-12-31':plus(SRS_GAP[c.st])}}
function blindAdd(id,tag,how){const b=S.blind[id]||(S.blind[id]={tags:[0,0,0,0],n:0});if(tag!=null)b.tags[tag]++;b.n++;b.how=how;b.date=ymd();b.fixed=false}

/* ---------- định tuyến ---------- */
let view='';
function setView(v){view=v;requestAnimationFrame(applyHL)}
function unlocked(i){if(GV||i===0||Object.keys((S.days[DAYS[i].id]||{}).ok||{}).length)return true;const p=S.days[DAYS[i-1].id];return !!(p&&p.done)}
function topbar(){$('#top').innerHTML=`<div class="bar"><a class="brand" href="#lich-hoc"><span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Tai trước, chữ sau</a>${GV?'<span class="gv">Bản xem thử của giáo viên</span><a href="theo-doi.html">Kết quả học viên</a>':''}<a href="#lich-hoc">Lịch học</a><a href="#diem-diec">Điểm điếc</a>${streak()?`<span class="stk">${streak()} ngày liên tiếp</span>`:''}<span id="saved">${savedMsg}</span></div>`}
function route(){
 $('#main').classList.remove('focus');document.body.classList.remove('home');stop();recStop();KEYS={};clearTimeout(Q.t);cancelAnimationFrame(Q.raf);topbar();const h=location.hash.slice(1);curDay=null;window.scrollTo(0,0);
 const m=h.match(/^(w\d+d\d+[ab]?)-?(\d*)$/),a=m?m[1]:h,b=m?m[2]:'';
 const i=DAYS.findIndex(d=>d.id===a);
 if(a==='diem-diec')return pageBlind();
 if(i>=0){if(!unlocked(i)||!S.name.trim()&&!GV){location.hash='#lich-hoc';return}curDay=DAYS[i];return pageDay(curDay,b)}
 pageHome();
}
addEventListener('hashchange',route);

/* ---------- trang chủ ---------- */
/* ---------- tiến độ trên cả lộ trình: 16 tuần x 6 buổi. Ngày 20 cụm học theo lịch cũ chiếm luôn ô của các buổi nó thay thế ---------- */
function journey(){
 const at=d=>(d.week-1)*6+(d.type==='review'?6:d.day),own=DAYS.map(d=>[at(d),d]).sort((a,b)=>a[0]-b[0]),last=Math.max(...Object.keys(TOEIC.weeks))*6,n=ROADMAP.length*6;
 const slots=[...Array(n)].map((_,i)=>{const o=i<last?own.filter(x=>x[0]<=i+1).pop():null,s=o&&S.days[o[1].id];return!s?0:s.done?1:Object.keys(s.ok||{}).length?.5:0});
 const of=a=>a.filter(x=>x===1).length,parts=[...new Set(ROADMAP.map(x=>x.part))].map(p=>{const w=ROADMAP.filter(x=>x.part===p).map(x=>x.w),a=w.flatMap(k=>slots.slice(k*6-6,k*6));return{p,w,done:of(a),n:a.length}});
 return{slots,parts,n,done:of(slots)};
}
const pct=(a,b)=>{const p=100*a/b;return(p>0&&p<10&&p%1?p.toFixed(1).replace('.0','').replace('.',','):Math.floor(p))+'%'};
const PCOL=['#ffc629','#a9c4ff','#ffb39e','#9fe0c4','#e3d4ff'];
function roadmap(cw){
 const j=journey(),left=j.n-j.done,np=j.parts.find(x=>x.done<x.n),H=[46,70,56,84,62,100];
 return`<section class="jr" aria-labelledby="jrh"><div class="jt"><div class="jp">${pct(j.done,j.n)}</div><div><h2 id="jrh">Tiến độ lộ trình 16 tuần</h2>
 <p>${left?`Xong ${j.done} trên ${j.n} buổi. Còn ${left} buổi, khoảng ${Math.ceil(left/6)} tuần nếu học đủ 6 buổi mỗi tuần.`:`Em đã học xong cả ${j.n} buổi.`}</p>${np?`<p><b>Cột mốc tiếp theo:</b> xong ${np.p}, còn ${np.n-np.done} buổi.</p>`:''}</div></div>
 <div class="jb" aria-hidden="true">${j.parts.map((x,i)=>`<span style="flex:${x.n};--c:${PCOL[i]}"><i style="width:${100*x.done/x.n}%"></i></span>`).join('')}</div>
 <div class="map">${j.parts.map((x,i)=>`<div class="g" style="--c:${PCOL[i]}"><h3>${x.p}<span>${pct(x.done,x.n)}</span></h3><div class="w">${x.w.map(w=>{const a=j.slots.slice(w*6-6,w*6),k=a.filter(v=>v===1).length;return`<button data-r="${w}" class="${w===cw?'cur':''}" aria-label="Tuần ${w}, xong ${k} trên 6 buổi"><span class="bars">${a.map((v,q)=>`<i class="${v===1?'y':v?'h':''}" style="height:${H[q]}%"></i>`).join('')}</span>${w}</button>`}).join('')}</div></div>`).join('')}</div>
 <p class="lg"><span><i class="y"></i>Đã xong</span><span><i class="h"></i>Đang học</span><span><i></i>Chưa học</span><span>Mỗi cột là một buổi. Bấm vào số tuần để xem nội dung.</span></p><div class="mapd" id="mapd" aria-live="polite"></div></section>`;
}
let homeW=0;
function pageHome(){
 document.body.classList.add('home');topbar();
 const next=DAYS.findIndex(d=>!(S.days[d.id]||{}).done),n=next<0?null:DAYS[next],dq=due().length,bl=Object.values(S.blind).filter(b=>!b.fixed).length;
 const cw=n?n.week:DAYS[DAYS.length-1].week,wks=Object.keys(TOEIC.weeks).map(Number),hw=wks.includes(homeW)?homeW:cw,nst=n&&S.days[n.id]||{},old=Object.values(S.days).some(d=>d.done);
 const pic=d=>d.items?d.items[0].image:d.minitest[d.minitest.length-1].image,prg=d=>{const s=S.days[d.id]||{};return s.done?100:Math.round(100*Object.keys(s.ok||{}).length/STEPS[d.type].length)};
 const demo=ITEMS.w1_d2_04,met=Object.keys(S.srs).filter(i=>ITEMS[i]).length,mins=Math.round(Object.values(S.days).reduce((a,d)=>a+(d.active||0),0)/60000),lg=studied(),mon=new Date();mon.setDate(mon.getDate()-(mon.getDay()+6)%7);
 const wd=['T2','T3','T4','T5','T6','T7','CN'].map((t,i)=>{const d=new Date(mon);d.setDate(d.getDate()+i);const k=ymd(d);return`<span class="${lg[k]?'y':''} ${k===ymd()?'t':''}"><i title="${lg[k]?'Đã học':'Chưa học'}"></i>${t}</span>`}).join('');
 const nm=S.name.trim().split(/\s+/).pop();
 $('#main').innerHTML=`<section class="hero"><div><h1>${old&&nm?`Chào ${esc(nm)}, học tiếp nhé`:'Học từ vựng TOEIC bằng tai'}</h1>
 ${old?'':'<p>Em nghe trước, đoán nghĩa qua ảnh, rồi mới được xem chữ. Mỗi buổi 10 cụm mới, khoảng 50 đến 60 phút kể cả phần làm sách.</p>'}
 <div class="next">${n?`<span>Tuần ${n.week}, ${n.type==='review'?'Thứ 7':'Ngày '+n.day}</span><b>${esc(n.title)}</b>${prg(n)?`<span>Đã xong ${Object.keys(nst.ok||{}).length}/${STEPS[n.type].length} phần</span>`:''}`:'<b>Em đã học xong phần đang mở.</b><span>Mỗi ngày em vẫn vào đây ôn các cụm đến hạn.</span>'}</div>
 <label for="nm"><b>Họ và tên của em</b></label><p><input id="nm" class="txt" autocomplete="name" value="${esc(S.name)}" placeholder="Ví dụ: Nguyễn Minh Anh"></p>${GV?'':'<p class="mute">Kết quả học của em được gửi về cho thầy theo tên này. Em ghi đúng họ tên và giữ nguyên một tên.</p><div id="tk"></div>'}
 <div class="row">${n?`<button class="btn go" id="go">${prg(n)?'Học tiếp':'Bắt đầu học'}</button>`:dq?'<button class="btn go" id="rv">Ôn ngay</button>':''}</div>
 <p class="mute">${dq?`Hôm nay có ${dq} cụm đến hạn ôn.`:'Hôm nay chưa có cụm nào đến hạn ôn.'}</p></div>
 <div class="ph"><img src="${F(old&&n?pic(n):demo.image)}" alt="${old&&n?'Ảnh trong buổi học tiếp theo':'Người đàn ông tựa lưng vào tường gạch'}">${old&&n?'':`<div class="say"><button class="pl" id="dm0" aria-label="Nghe thử câu này"></button><div class="smap" lang="en">${smap(demo.sound_map)}</div></div>`}</div></section>
 <section class="stats"><div><strong>${streak()} ngày</strong><small>học liên tiếp, nghỉ Chủ nhật không mất chuỗi</small><div class="dots">${wd}</div></div><div><strong>${met}</strong><small>trên ${Object.keys(ITEMS).length} cụm đã gặp</small></div><div><strong>${mins}</strong><small>phút học thật</small></div><div><strong>${bl}</strong><small><a href="#diem-diec">điểm điếc còn lại</a></small></div></section>
 ${roadmap(cw)}
 <div class="wh"><h2>Tuần ${hw}: ${esc(TOEIC.weeks[hw].title)}</h2><div class="wt" role="group" aria-label="Chọn tuần">${wks.map(w=>`<button data-w="${w}" class="${w===hw?'on':''}" aria-pressed="${w===hw}">Tuần ${w}</button>`).join('')}</div></div>
 <div class="path">${DAYS.filter(d=>d.week===hw).map(d=>{const i=DAYS.indexOf(d),s=S.days[d.id]||{},u=unlocked(i),p=prg(d),st=s.done?(s.link?'Đã nộp':'Chưa nộp'):!u?'Chưa mở':p?'Đang học':i===next?'Học ngay':'Sẵn sàng';
  const c='day '+(s.done?'done':!u?'lock':i===next?'now':''),x=`<span class="rg" style="--p:${p}"><span style="background-image:url('${F(pic(d))}')"></span></span><span class="bd${s.done&&!s.link?' due':''}">${st}</span><b>${d.type==='review'?'Thứ 7':'Ngày '+d.day}. ${esc(d.title)}</b><span class="sm">${esc(d.focus)}</span>`;
  return u?`<a class="${c}" href="#${d.id}">${x}</a>`:`<div class="${c}">${x}</div>`}).join('')}</div>
 <details class="all"><summary>Xem cả 16 tuần dạng bảng</summary><div class="tw"><table><thead><tr><th>Tuần</th><th>Phần thi</th><th>Trọng tâm</th><th>Mục tiêu</th><th>Sách Hackers Start</th></tr></thead><tbody>${ROADMAP.map(r=>`<tr class="${r.w===cw?'cur':''}"><td>${r.w}</td><td>${r.part}</td><td>${r.t}${TOEIC.weeks[r.w]?'':' <span class="mute">(sắp mở)</span>'}</td><td>${r.goal}</td><td>${r.book}</td></tr>`).join('')}</tbody></table></div></details>
 <details class="card need" ${old?'':'open'}><summary>Trước khi học</summary><p>Đeo tai nghe có micro. Cuối mỗi bài em ghi âm giọng mình, nên khi trình duyệt hỏi quyền dùng micro, em bấm <b>Cho phép</b>. <b>Tắt Unikey</b> hoặc chuyển sang bàn phím tiếng Anh để không bị nhảy dấu khi chép chính tả.</p>
 <p>Tốc độ luôn là 1.0x như đề thi. Bài tự lưu trên máy này. Muốn học trên nhiều máy, em đăng nhập bằng Google ở đầu trang này. Bài ghi âm chưa nộp chỉ nằm trên máy đã ghi, nên em ghi âm và nộp bài trên cùng một máy.</p>
 <div class="row"><button class="btn sec" id="ex">Tải file sao lưu</button><button class="btn sec" id="im">Khôi phục từ file</button><button class="btn sec" id="rs">Xóa hết, học lại từ đầu</button><input type="file" id="imf" accept=".json" hidden></div></details>`;
 const wk=w=>{const r=ROADMAP.find(x=>x.w===w);$('#mapd').innerHTML=`<strong>Tuần ${r.w}</strong><div><small>${r.part}</small><b>${r.t}</b>${TOEIC.weeks[r.w]?'':' <span class="mute">(sắp mở)</span>'}</div><div><small>Mục tiêu</small>${r.goal}</div><div><small>Sách Hackers Start</small>${r.book}</div>`;$$('.map button').forEach(b=>b.classList.toggle('on',+b.dataset.r===w))};
 wk(cw);$$('.map button').forEach(b=>b.onclick=()=>wk(+b.dataset.r));
 $$('.wt button').forEach(b=>b.onclick=()=>{homeW=+b.dataset.w;const y=scrollY;pageHome();scrollTo(0,y)});
 if($('#dm0'))$('#dm0').onclick=()=>play(demo.audio.us);
 $('#nm').oninput=e=>{S.name=e.target.value;save()};
 const need=()=>{if(S.name.trim().length<2&&!GV){note('Em nhập họ tên trước nhé.');$('#nm').focus();window.scrollTo(0,0);return false}return true};
 if($('#go'))$('#go').onclick=()=>{if(need())location.hash='#'+n.id};
 if($('#rv'))$('#rv').onclick=()=>pageReview();
 $$('a.day').forEach(a=>a.onclick=e=>{if(!need())e.preventDefault()});
 $('#ex').onclick=()=>{const b=new Blob([JSON.stringify(S)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='toeic-sao-luu-'+ymd()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
 $('#im').onclick=()=>$('#imf').click();
 $('#imf').onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{const o=JSON.parse(t);if(!o||o.v!==1||!o.srs||!o.days)throw 0;if(!confirm('Thay toàn bộ tiến độ trên máy này bằng file sao lưu?'))return;S=Object.assign({v:1,name:'',srs:{},blind:{},days:{},hl:{}},o);save();location.reload()}).catch(()=>note('File này không phải file sao lưu của trang.'))};
 $('#rs').onclick=async()=>{const dn=typeof DB!=='undefined'&&DB.link;if(confirm(dn?'Xóa toàn bộ tiến độ trên máy này và trong tài khoản Google của em? Việc này không hoàn tác được.':'Xóa toàn bộ tiến độ trên máy này? Việc này không hoàn tác được.')){if(dn)try{await DB.wipe()}catch(e){return note('Chưa xóa được trong tài khoản. Em kiểm tra mạng, đăng nhập lại nếu cần, rồi thử lại.')}try{localStorage.removeItem(KEY);lastRaw=null;frozen=true}catch(e){}rclear().then(()=>{location.hash='#lich-hoc';location.reload()})}};
 if(window.GVPREVIEW)['ex','im','rs'].forEach(i=>$('#'+i).hidden=true);
 if(typeof DB!=='undefined')DB.ui();
 setView('home');
}
function pageReview(){ /* ôn tự do khi đã hết bài mới */
 const st=S.free&&S.free.d===ymd()&&!S.free.end?S.free:(S.free={d:ymd(),ids:due().slice(0,SRS_CAP)});
 $('#main').innerHTML='<h1>Ôn các cụm đến hạn</h1><div id="blk"></div>';
 runQuiz($('#blk'),st,st.ids.map(srsQ),{intro:'Nghe cụm, chọn đáp án trong 3 giây.',score:(q,ok)=>srsHit(q.id,ok),done:()=>{st.end=1;markDay();save();pageHome()}});
}

/* ---------- trang ngày học ---------- */
const STEPS={learn:[['Khởi động','4–9 phút'],['Nạp cụm mới','9–10 phút'],['Chép chính tả','6 phút'],['Part 1 như đề thi','3 phút'],['Chốt phản xạ','3 phút'],['Làm sách','20–25 phút'],['Nộp bài','']],review:[['Ôn đến hạn','9 phút'],['Mini-test Part 1','6 phút'],['Quét điểm điếc','16 phút'],['Tổng kết tuần','5 phút'],['Làm sách','20–25 phút'],['Nộp bài','']]};
function pageDay(d,b){
 const st=DS(d.id),steps=STEPS[d.type],can=i=>GV||i===0||st.ok[i-1];
 let cur=b!=null&&b!==''?+b-1:steps.findIndex((_,i)=>!st.ok[i]);if(cur<0)cur=steps.length-1;if(!can(cur))cur=steps.findIndex((_,i)=>!st.ok[i]);
 if(!st.start){st.start=Date.now();save()}
 $('#main').innerHTML=`<p class="mute crumb" style="margin:0">Tuần ${d.week} · ${d.type==='review'?'Thứ 7':'Ngày '+d.day} · ${esc(d.focus)}</p><h1>${esc(d.title)}</h1>
 <nav class="steps" aria-label="Các phần của buổi học">${steps.map((s,i)=>`<button data-i="${i}" class="${i===cur?'on':''} ${st.ok[i]?'ok':''}" ${can(i)?'':'disabled'} ${i===cur?'aria-current="step"':''}><b>${i+1}. ${s[0]}${st.ok[i]?' ✓':''}</b><span class="mute">${s[1]}</span></button>`).join('')}</nav><div id="blk"></div>`;
 $$('.steps button').forEach(x=>x.onclick=()=>go(d,+x.dataset.i));
 const fin0=()=>{st.ok[cur]=1;markDay();if(d.type==='learn'?cur===5:cur===4){if(!st.done){st.done=Date.now()}}save();go(d,cur+1)};
 const el=$('#blk');setView(d.id+'/'+cur);
 /* xong bài thì tới phần ghi âm của bài đó */
 const fin=()=>{if(st.ok[cur]||!recItems(d,st,cur).length||!recMiss(d,st,cur).length)return fin0();(st.rd=st.rd||{})[cur]=1;save();window.scrollTo(0,0);recStep(el,d,st,cur,fin0)};
 if(st.rd&&st.rd[cur]&&!st.ok[cur]&&recItems(d,st,cur).length)return recStep(el,d,st,cur,fin0);
 (d.type==='learn'?[bWarm,bLearn,bDict,bMini,bFinal,bBook,bSubmit]:[bWarmAll,bMini,bBlind,bWeek,bBook,bSubmit])[cur](el,d,st,fin);
}
const go=(d,i)=>{const h=`#${d.id}-${i+1}`;if(location.hash===h)route();else location.hash=h};
const B=(st,k,mk)=>st.b[k]||(st.b[k]=mk());

/* ---------- làm sách (Hackers TOEIC Start Listening) ---------- */
function bBook(el,d,st,fin){
 const k=(TOEIC.book||{})[d.id],p=B(st,'book',()=>({ok:'',n:'',w:''}));
 if(!k){el.innerHTML='<div class="card"><h2>Hôm nay chưa có bài trong sách</h2><button class="btn" id="bk">Sang phần tiếp theo</button></div>';$('#bk').onclick=fin;return}
 el.innerHTML=`<div class="card"><h2>Làm sách: ${esc(k.day)}, ${esc(k.pages)}</h2><p><b>${esc(k.course)}</b></p><p>${esc(k.why)}</p>
 <ol><li>${k.m==='sua'?`Mở lại các câu em từng làm sai ở ${esc(k.pages)}. Nếu không có câu sai nào, em bấm xong luôn.`:`Mở sách Hackers TOEIC Start Listening, ${esc(k.pages)}. Nghe bằng audio của sách${k.au?', file '+esc(k.au):''}, làm theo hướng dẫn trong sách.`}</li>${k.stop?`<li><b>${esc(k.stop)}</b></li>`:''}<li>${k.m==='ly'?'Nghe từng ví dụ hai lần: lần đầu không nhìn chữ, lần sau vừa nghe vừa nhìn.':k.m==='sua'?'Nghe lại từng câu mà không nhìn đáp án, rồi mới dò lại.':`Chấm đáp án trong sách${k.ans?' ('+esc(k.ans)+')':''}. Câu sai thì nghe lại, đừng nhìn đáp án trước khi nghe lại.`}</li><li>${k.m==='ly'?'Tìm xem có âm nào giống với các cụm em vừa học hôm nay không.':'Với mỗi câu sai, tìm xem có cụm nào của hôm nay nằm trong đó không.'}</li></ol>
 ${k.m==='ly'?'<p>Buổi này học lý thuyết nên không cần nhập điểm.</p>':`<div class="row"><label>${k.m==='sua'?'Số câu nay đã làm đúng':'Số câu đúng'} <input id="bo" class="txt" type="number" min="0" inputmode="numeric" style="width:90px" value="${esc(p.ok)}"></label><label>${k.m==='sua'?'trên tổng số câu từng sai':'trên tổng số câu'} <input id="bn" class="txt" type="number" min="1" inputmode="numeric" style="width:90px" value="${esc(p.n)}"></label></div>${k.m==='bai'?'':`<p class="mute">${k.m==='sua'?'Không có câu sai nào thì để trống hai ô này.':'Nếu trang hôm nay không có bài chấm điểm, em để trống hai ô này.'}</p>`}`}
 <p><label for="bw">${k.m==='ly'?'Âm nào em còn khó phân biệt (không bắt buộc)':'Các câu sai và em nghĩ vì sao sai (ví dụ: câu 3, nghe nhầm tying thành trying)'}</label></p><p><textarea id="bw" class="txt" rows="4" style="width:100%">${esc(p.w)}</textarea></p>
 <p id="bm" class="mute" aria-live="polite"></p><button class="btn" id="bk">Em đã làm xong phần sách</button></div>`;
 const rd=()=>{if($('#bo')){p.ok=$('#bo').value;p.n=$('#bn').value}p.w=$('#bw').value;save()};
 ['#bo','#bn','#bw'].forEach(i=>{if($(i))$(i).oninput=rd});
 $('#bk').onclick=()=>{rd();const o=+p.ok,n=+p.n;const blank=k.m!=='bai'&&p.ok===''&&p.n==='';if(!GV&&!blank&&k.m!=='ly'&&(p.ok===''||!(n>0)||o>n||o<0)){$('#bm').textContent='Em nhập số câu đúng và tổng số câu (số câu đúng không lớn hơn tổng) rồi bấm lại.';return}p.done=1;save();fin()};
}

/* ---------- câu hỏi nghe chọn (dùng chung) ---------- */
const Q={t:0,raf:0};
/* Tuần 1–4 (id w1, w2): 70% Mỹ, 30% Anh và Úc. Từ Tuần 5: 50/25/25 */
const curWeek=()=>Math.max(1,...Object.keys(S.days).map(k=>+(/^w(\d+)/.exec(k)||[0,1])[1]));
function mixAcc(){const r=Math.random(),u=curWeek()<=2?.7:.5;return r<u?'us':r<u+(1-u)/2?'uk':'au'}
function distract(it,pool){const ask=it.ask||it.tags,o=[],pick=(l,strict)=>{for(const x of l){if(o.length===3)return;if(o.includes(x)||x.id===it.id||x.tags.some(t=>ask.includes(t)))continue;if(strict&&o.some(y=>y.tags.some(t=>x.tags.includes(t))))continue;o.push(x)}};
 const c=shuf([...new Set(pool)]),same=c.filter(x=>x.kind===it.kind),all=shuf(Object.values(ITEMS).filter(x=>x.kind===it.kind));pick(same,true);pick(same,false);pick(all,false);return o}
function known(){const k=Object.keys(S.srs).map(i=>ITEMS[i]).filter(Boolean);return k.length>=12?k:Object.values(ITEMS)}
function imgQ(it,pool,acc){const o=shuf([it,...distract(it,pool)]);return{id:it.id,kind:'img',src:it.audio[acc||mixAcc()],opts:o.map(x=>x.image),ans:o.indexOf(it),say:it.chunk,vi:it.meaning}}
function parQ(it,pool,acc){const o=shuf([it,...distract(it,pool)]);return{id:it.id,kind:'txt',src:it.audio[acc||mixAcc()],opts:o.map(x=>x.paraphrase),ans:o.indexOf(it),say:it.chunk,vi:it.meaning}}
const srsQ=id=>{const it=ITEMS[id],c=S.srs[id],pool=known();return c&&c.st%2?parQ(it,pool):imgQ(it,pool)};
/* st: nơi lưu, qs: danh sách câu (chỉ dùng lần đầu) */
function runQuiz(el,st,qs,o){
 if(!st.q){st.q={list:qs,queue:shuf(qs.map((_,i)=>i)),pos:0,first:{},rt:{},round:1,over:0};save()}
 const q=st.q;if(!q.list.length)return o.done();
 const head=()=>`<div class="prog"><i style="width:${q.round>1?100:100*q.pos/q.queue.length}%"></i></div>`;
 KEYS={};
 if(q.over)return summary();
 el.innerHTML=`<div class="card"><p>${o.intro}</p><p class="mute">Có ${q.list.length} câu. Câu sai hoặc quá ${LIMIT} giây sẽ quay lại ở cuối cho tới khi em chọn đúng.</p><button class="btn auto" id="st">${q.pos||q.round>1?'Làm tiếp':'Bắt đầu nghe'}</button><div class="keys"><span><span class="kbd">1</span> đến <span class="kbd">${Math.max(...q.list.map(c=>c.opts.length))}</span> chọn đáp án</span><span><span class="kbd">Enter</span> sang câu sau</span></div></div>`;
 $('#st').onclick=KEYS.Enter=ask;
 function ask(){
  clearTimeout(Q.t);cancelAnimationFrame(Q.raf);
  if(q.pos>=q.queue.length){const bad=q.redo||[];if(bad.length){q.queue=shuf(bad);q.redo=[];q.pos=0;q.round++;save()}else{q.over=1;save();return summary()}}
  $('#main').classList.add('focus');window.scrollTo(0,0);
  const i=q.queue[q.pos],c=q.list[i];let answered=false,t0=0;
  el.innerHTML=`<p class="mute" style="margin:0">${q.round>1?`Làm lại câu sai, còn ${q.queue.length-q.pos}`:`Câu ${q.pos+1}/${q.queue.length}`}</p>${head()}<div class="clock"><i id="ck"></i></div><div class="${c.kind==='img'?'qz':''}"><div class="opts ${c.kind==='img'?'im':''}">${c.opts.map((x,k)=>c.kind==='img'?`<button class="opt" data-k="${k}" aria-label="Ảnh ${k+1}"><img src="${F(x)}" alt=""><span class="n">${k+1}</span></button>`:`<button class="opt t" data-k="${k}"><span class="n">${k+1}</span>${esc(x)}</button>`).join('')}</div><div id="fb" aria-live="polite">${c.kind==='txt'&&c.id?'<p class="mute">Đọc nhanh bốn phương án. Loa sẽ phát sau 5 giây, em chọn cụm cùng nghĩa.</p>':''}</div></div>`;
  const nx=q.queue[q.pos+1];if(nx!=null)pre(q.list[nx].src);
  const pick=k=>{if(answered)return;answered=true;clearTimeout(Q.t);cancelAnimationFrame(Q.raf);stop();
   const ok=k===c.ans,rt=t0?(performance.now()-t0)/1000:0;
   if(q.first[i]==null){q.first[i]=ok?1:0;q.rt[i]=k<0?null:+rt.toFixed(1);o.score&&o.score(c,ok)}
   if(!ok)(q.redo=q.redo||[]).push(i);q.pos++;save();
   $$('.opt').forEach((b,j)=>{b.disabled=true;if(j===c.ans)b.classList.add('good');else if(j===k)b.classList.add('miss')});
   if(ok){$('#fb').innerHTML=`<div class="fb ok">Đúng${rt>0&&rt<1?', dưới 1 giây':''}. <span lang="en">${esc(c.say)}</span>${c.vi?': '+esc(c.vi):''}</div>`;Q.t=setTimeout(ask,900);KEYS={Enter:ask}}
   else{$('#fb').innerHTML=`<div class="fb bad">${k<0?'Hết 3 giây':'Chưa đúng'}. Loa vừa đọc: <span lang="en">${esc(c.say)}</span>${c.vi?', '+esc(c.vi):''}</div><div class="row"><button class="btn sec" id="re">Nghe lại</button><button class="btn auto" id="nx">Câu tiếp theo</button></div>`;
    $('#re').onclick=()=>play(c.src);$('#nx').onclick=ask;KEYS={Enter:ask,Tab:()=>play(c.src)};$('#fb').scrollIntoView({block:'nearest'});play(c.src)}
  };
  $$('.opt').forEach(b=>b.onclick=()=>pick(+b.dataset.k));KEYS={};[1,2,3,4].forEach(n=>{if(n<=c.opts.length)KEYS[n]=()=>pick(n-1)});
  const fire=()=>play(c.src,{fail:()=>{$('#fb').innerHTML='<button class="btn" id="rp">Nghe câu này</button>';$('#rp').onclick=()=>{$('#fb').innerHTML='';fire()}},end:()=>{t0=performance.now();const f=()=>{if(answered)return;const r=1-(performance.now()-t0)/(LIMIT*1000);if($('#ck'))$('#ck').style.transform=`scaleX(${Math.max(0,r)})`;if(r<=0)return pick(-1);Q.raf=requestAnimationFrame(f)};f();}});
  Q.t=setTimeout(fire,c.kind==='txt'&&c.id?5000:600);
 }
 function summary(){
  $('#main').classList.remove('focus');
  const n=q.list.length,ok=Object.values(q.first).filter(Boolean).length,rts=Object.values(q.rt).filter(x=>x!=null&&x>0),av=rts.length?(rts.reduce((a,b)=>a+b,0)/rts.length).toFixed(1):null;
  const bad=q.list.filter((_,i)=>!q.first[i]);
  el.innerHTML=`<div class="card res">${ring(ok,n)}<div><h2>Đúng ngay lần đầu ${ok}/${n}</h2>${av?`<p>Phản xạ trung bình ${av} giây sau khi loa dứt.</p>`:''}${bad.length?`<p>Các mục cần nghe thêm: ${bad.map(b=>`<b lang="en">${esc(b.say)}</b>`).join(', ')}.</p>`:'<p>Không có câu nào phải làm lại.</p>'}<button class="btn auto" id="ok">${o.next||'Sang phần tiếp theo'}</button></div></div>`;
  $('#ok').onclick=o.done;KEYS={Enter:o.done};
 }
}

/* Block 1 */
function pairQs(d){const r=[];d.pairs.forEach(p=>[0,1].forEach(s=>r.push({id:null,kind:'txt',src:p.audio[s][Math.random()<.7?'us':'uk'],opts:p.words,ans:s,say:p.words[s]+' (không phải '+p.words[1-s]+')'})));return r}
function bWarm(el,d,st,fin){
 const ids=B(st,'due',()=>due().filter(id=>!d.items.some(i=>i.id===id)).slice(0,SRS_CAP)),p=B(st,'pair',()=>({})),s=B(st,'srs',()=>({}));
 if(ids.length&&!s.fin){el.innerHTML='<h2>Ôn các cụm đến hạn</h2><div id="q2"></div>';return runQuiz($('#q2'),s,ids.map(srsQ),{intro:'Nghe cụm đã học rồi chọn ảnh hoặc cụm cùng nghĩa trong 3 giây. Cụm em nghe không hiện chữ.',next:'Sang cặp âm dễ nhầm',score:(q,ok)=>srsHit(q.id,ok),done:()=>{s.fin=1;save();bWarm(el,d,st,fin)}})}
 el.innerHTML=`<div class="pre"><div class="card"><h3>Trọng tâm hôm nay: ${esc(d.focus)}</h3><p>${esc(d.note)}</p></div><h2>Cặp âm dễ nhầm</h2><p class="mute">${esc(d.pairnote)}</p><div class="row" id="pv">${d.pairs.map((x,i)=>x.words.map((w,s)=>`<button class="btn sec" data-p="${i}" data-s="${s}" lang="en">${esc(w)}</button>`).join('')).join('<span class="mute">|</span>')}</div></div><div id="q1"></div>`;
 let r=0;const ac=['us','uk','au'];$$('#pv button').forEach(b=>b.onclick=()=>play(d.pairs[b.dataset.p].audio[b.dataset.s][ac[(r++/2|0)%3]]));
 runQuiz($('#q1'),p,pairQs(d),{intro:'Bấm từng từ ở trên để nghe thử. Sau đó bắt đầu: nghe một từ, bấm 1 hoặc 2 để chọn đúng từ vừa nghe.',next:'Sang phần nạp cụm mới',done:()=>{p.end=1;save();fin()}});
}
function bWarmAll(el,d,st,fin){const ids=B(st,'due',()=>due()),s=B(st,'srs',()=>({}));
 if(!ids.length){el.innerHTML='<div class="card"><h2>Hôm nay chưa có cụm nào đến hạn</h2><p>Em sang phần mini-test nhé.</p><button class="btn auto" id="ok">Sang mini-test</button></div>';$('#ok').onclick=KEYS.Enter=fin;return}
 runQuiz(el,s,ids.map(srsQ),{intro:'Ôn hết các cụm đến hạn trong tuần. Nghe và chọn trong 3 giây.',score:(q,ok)=>srsHit(q.id,ok),done:fin})}

/* Nhại: nghe 1 lượt rồi tới khoảng lặng dài gấp SHADOW_X lần câu, lặp n lần */
const SHADOW_X=2;
function shadow(src,n,ui,cb){
 let k=0;const lap=()=>{if(k>=n)return cb();k++;ui(`Lượt ${k}/${n}: nghe`,0);const t=aTok+1;
  play(src,{tick:ui.tick,end:()=>{const dur=(A.duration||2)*1000,t0=performance.now(),me=aTok;ui(`Lượt ${k}/${n}: đến em, đọc to, không cần vội`,1);
   const f=()=>{if(me!==aTok)return;const x=(performance.now()-t0)/(dur*SHADOW_X);if(x>=1){ui.tick&&ui.tick(-1);return lap()}ui.tick&&ui.tick(x*(A.duration||2));ui.bar&&ui.bar(x);play.raf=requestAnimationFrame(f)};f()},fail:()=>{k--;ui('Bấm lại để tiếp tục',0);cb(true)}})};lap()}

/* Block 2: nạp cụm */
function bLearn(el,d,st,fin){
 const p=B(st,'learn',()=>({i:0,h:{},open:{},sh:{},ab:{}})),slow=d.week<=SLOW_WEEKS;
 if(p.i>=d.items.length)p.i=d.items.length-1;
 const it=d.items[p.i],def=it.dictation.accent;let acc=def;
 const opened=()=>p.open[it.id],heard=()=>p.h[it.id]||0;
 draw();
 function draw(){
  const o=opened(),h=heard(),sh=p.sh[it.id]||0,cp=sh||(p.cmp||{})[it.id]||0;
  el.innerHTML=`<p class="mute" style="margin:0">Cụm ${p.i+1}/${d.items.length}</p><div class="prog"><i style="width:${100*Object.keys(p.sh).filter(x=>p.sh[x]).length/d.items.length}%"></i></div>
  <div class="learn"><img src="${F(it.image)}" alt="${o?esc(it.meaning):'Ảnh gợi nghĩa, chữ đang được giấu'}"><div>
  ${!o?`<h2>Nghe và nhìn ảnh</h2><p>${it.kind==='obj'?'Đồ vật trong ảnh đang ở đâu, trong trạng thái nào?':'Người trong ảnh đang làm gì?'} Em nghe đủ 2 lượt thì nút xem chữ mới mở.</p><p><button class="btn big" id="pl">Nghe</button></p><p>Đã nghe trọn: <span class="ears"><i class="${h>0?'f':''}"></i><i class="${h>1?'f':''}"></i></span></p><button class="btn sec auto" id="op" ${h<2&&!GV?'disabled':''}>Hiện mặt chữ</button>`
  :`<div class="smap" id="sm" lang="en">${smap(it['sound_map_'+acc]||it.sound_map,acc)}</div>${LEG}<dl class="facts"><dt>Nghĩa</dt><dd>${esc(it.meaning)}</dd><dt>Cùng nghĩa</dt><dd lang="en">${esc(it.paraphrase)}</dd><dt>Tai cần bắt</dt><dd style="font-weight:400">${ipa(it.focus)}</dd></dl>
  <div class="row acc" role="group" aria-label="So sánh giọng">${['us','uk','au'].map(a=>`<button class="btn sec ${a===acc?'on':''}" data-a="${a}">${ACC[a]}</button>`).join('')}${slow?'<button class="btn sec" id="sl">Chậm 0.85x</button>':''}</div>
  <p class="turn" id="tn" aria-live="polite"></p><div class="prog"><i id="br" style="width:0"></i></div>
  <div class="row">${cp?'':'<button class="btn" id="cp">So sánh 3 giọng</button>'}<button class="btn ${sh?'sec':''}" id="sh" ${cp||GV?'':'disabled'}>${sh?'Nhại thêm 2 lần':'Nhại 2 lần'}</button><button class="btn auto" id="nx" ${sh||GV?'':'disabled'}>${p.i+1<d.items.length?'Cụm tiếp theo':'Xong '+d.items.length+' cụm'}</button></div>`}
  </div></div><div class="keys"><span><span class="kbd">Tab</span> nghe lại</span><span><span class="kbd">Enter</span> ${o?(sh?'cụm tiếp theo':cp?'nhại 2 lần':'so sánh 3 giọng'):'hiện chữ khi đã nghe đủ'}</span>${o?'<span><span class="kbd">1</span> <span class="kbd">2</span> <span class="kbd">3</span> giọng Mỹ, Anh, Úc</span>':''}</div>
  ${p.i?'<p><button class="btn sec" id="bk">Xem lại cụm trước</button></p>':''}`;
  KEYS={};
  if(!o){
   const pl=()=>play(it.audio[def],{end:()=>{p.h[it.id]=heard()+1;save();if(!opened())draw()}});
   const op=()=>{if(heard()<2&&!GV)return note('Em nghe trọn 2 lượt trước đã.');stop();p.open[it.id]=1;(p.ab[it.id]=p.ab[it.id]||{})[def]=1;srsAdd(it.id,true);save();draw();play(it.audio[acc])};
   $('#pl').onclick=pl;$('#op').onclick=op;KEYS={Tab:pl,Enter:()=>heard()<2&&!GV?pl():op()};
  }else{
   const say=a=>{clearTimeout(Q.t);acc=a;$('#sm').innerHTML=smap(it['sound_map_'+a]||it.sound_map,a);$$('.acc [data-a]').forEach(b=>b.classList.toggle('on',b.dataset.a===a));$('#tn').textContent='';play(it.audio[a]);(p.ab[it.id]=p.ab[it.id]||{})[a]=1;if(!cp&&Object.keys(p.ab[it.id]).length>1){(p.cmp=p.cmp||{})[it.id]=1;save();draw()}else save()};
   const cmp=()=>{const L=['us','uk','au'];let k=0;clearTimeout(Q.t);const step=()=>{if(!$('#cp'))return;const a=L[k];$('#sm').innerHTML=smap(it['sound_map_'+a]||it.sound_map,a);$$('.acc [data-a]').forEach(b=>b.classList.toggle('on',b.dataset.a===a));$('#tn').textContent='Đang nghe giọng '+ACC[a];play(it.audio[a],{end:()=>{if(++k<3){Q.t=setTimeout(step,250);return}(p.cmp=p.cmp||{})[it.id]=1;acc=def;save();draw()}})};step()};
   if($('#cp'))$('#cp').onclick=cmp;
   $$('.acc [data-a]').forEach(b=>b.onclick=()=>say(b.dataset.a));if($('#sl'))$('#sl').onclick=()=>play(it.audio[acc],{rate:.85});
   const ui=(t,m)=>{$('#tn').textContent=t;$('#br').style.width=0};ui.bar=x=>{$('#br').style.width=100*x+'%'};
   const doSh=()=>{$('#tn').textContent='';shadow(it.audio[acc],2,ui,er=>{if(er)return;p.sh[it.id]=1;save();draw()})};
   const nx=()=>{if(!p.sh[it.id]&&!GV)return;stop();if(p.i+1<d.items.length){p.i++;save();bLearn(el,d,st,fin)}else fin()};
   $('#sh').onclick=doSh;$('#nx').onclick=nx;KEYS={Tab:()=>say(acc),1:()=>say('us'),2:()=>say('uk'),3:()=>say('au'),Enter:()=>p.sh[it.id]?nx():cp||GV&&!$('#cp')?doSh():cmp()};
  }
  if($('#bk'))$('#bk').onclick=()=>{stop();p.i--;save();bLearn(el,d,st,fin)};
  setView(d.id+'/1/'+it.id+(o?'o':''));
 }
 const n=d.items[p.i+1];if(n){pre(n.audio[n.dictation.accent]);new Image().src=F(n.image)}
}

/* ---------- chấm chép chính tả ---------- */
const nz=s=>s.toLowerCase().replace(/[’`]/g,"'").replace(/[^a-z']/g,'');
const HOMO={hole:'whole',wood:'would',for:'four',to:'too two',an:'',by:'buy bye',in:'inn',towed:'toad',row:'roe',meal:'meel',wood:'would',chair:''};
const REAL=new Set('filling feeling falling working walking watching washing sitting setting seating coffee copy grass glass glasses leave leaves live lives later ladder letter boating boarding riding writing reading wall man men mad map mop desk disk bench beach cleaning leaning climbing packing picking parking pushing pulling putting cutting getting hat hot cart card cat at it a an the of off on in into out some same and tacking talking taking making parked packed piled filled field placed played washed watched towed lined planted painted loaded set sit sat fixing mixing moving wiping whipping weeping selling sailing being been bean lying laying holding folding rows rose raws lights rights dishes files fills copy cup copies chair cheer still steel wearing whether watch wash hand head his is he with front from'.split(' '));
const END=['ing','es','ed','s'];
function stem(w){for(const e of END)if(w.length>e.length+2&&w.endsWith(e))return[w.slice(0,-e.length).replace(/(.)\1$/,'$1').replace(/e$/,''),e==='es'?'s':e];return[w.replace(/(.)\1$/,'$1').replace(/e$/,''),'']}
const ph=w=>w.replace(/^wr/,'r').replace(/^kn/,'n').replace(/^wh/,'w').replace(/ph/g,'f').replace(/igh/g,'i').replace(/eigh/g,'ay').replace(/mb/g,'m').replace(/alk/g,'ok').replace(/c(?=[eiy])/g,'s').replace(/ck|c|q/g,'k').replace(/ea|ee|ie|ei/g,'e').replace(/(.)\1/g,'$1').replace(/e$/,'');
function lev(a,b){const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]!==b[j-1]));p=t}}return d[b.length]}
function judge(g,a){g=nz(g);a=nz(a);
 if(g===a)return{r:'ok'};if(!g)return{r:'bad',m:`bỏ trống “${a}”`};
 if((HOMO[a]||'').split(' ').includes(g))return{r:'soft',m:`“${g}” và “${a}” đọc giống nhau, ở câu này phải viết ${a}`};
 const[sg,eg]=stem(g),[sa,ea]=stem(a);
 if(eg!==ea&&(sg===sa||ph(sg)===ph(sa)))return{r:'bad',m:ea?`thiếu hoặc sai âm cuối -${ea==='s'&&a.endsWith('es')?'es':ea} của “${a}”`:`thừa âm cuối -${eg} ở “${a}”`,end:1};
 if(REAL.has(g))return{r:'bad',m:`nhầm “${a}” thành “${g}”`,near:1};
 if(a.length>3&&ph(g)===ph(a))return{r:'soft',m:`đúng âm, viết đúng là “${a}”`};
 return{r:'bad',m:lev(g,a)<=2&&a.length>3?`gần đúng, từ cần điền là “${a}”`:`từ cần điền là “${a}”`};
}
const FUNC=new Set('a an the is are am at on in into to of for with some someone\'s he\'s she\'s they\'re and beside'.split(' '));

/* Block 3: chép chính tả */
function dictation(el,p,ids,o){
 if(!p.queue){p.queue=ids.slice();p.pos=0;p.r={};p.sh={};save()}
 if(p.pos>=p.queue.length)return sum();
 const id=p.queue[p.pos],it=ITEMS[id],dt=it.dictation,redo=p.pos>=ids.length,ans=[];
 let heard=0,phase=p.phase&&p.phase.pos===p.pos?p.phase:null;
 const html=dt.masked.replace(/\[(.+?)\]/g,(_,w)=>{ans.push(w);return'\u0003'}).split(/(\u0003)/).map(x=>x==='\u0003'?'<input type="text" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Từ còn thiếu">':esc(x)).join('');
 const hd=`<p class="mute" style="margin:0">${redo?`Làm lại câu sai, còn ${p.queue.length-p.pos}`:`Câu ${p.pos+1}/${ids.length}`} · giọng ${ACC[dt.accent]}</p><div class="prog"><i style="width:${100*Math.min(p.pos,ids.length)/ids.length}%"></i></div>`;
 if(phase)return after(phase);
 el.innerHTML=hd+`<div class="card"><p id="ph1"><b>Nghe trọn câu một lần trước khi điền.</b></p><div class="cloze" lang="en" id="cz" style="visibility:hidden">${html}</div><p class="mute">Đã nghe: <span id="hc">0</span> lượt</p>
 <div class="row"><button class="btn auto" id="pl">Nghe câu</button>${o.slow?'<button class="btn sec" id="sl" disabled>Chậm 0.85x</button>':''}<button class="btn" id="ck" disabled>Kiểm tra</button><button class="btn sec" id="sk" disabled>Bỏ qua, em không nghe ra</button></div>
 <div class="keys"><span><span class="kbd">Tab</span> nghe lại</span><span><span class="kbd">Space</span> sang ô sau</span><span><span class="kbd">Enter</span> kiểm tra</span><span><span class="kbd">Shift</span> + <span class="kbd">Enter</span> bỏ qua, mở sau 3 lượt nghe</span></div></div>`;
 const ins=$$('#cz input');
 const pl=(e,rate)=>play(dt.audio,{rate,end:()=>{heard++;if(!$('#hc'))return;$('#hc').textContent=heard;if(heard===1){$('#cz').style.visibility='visible';$('#ph1').innerHTML='Điền các từ còn thiếu.';$('#ck').disabled=false;ins[0].focus()}if(heard>=2&&$('#sl'))$('#sl').disabled=false;if(heard>=3)$('#sk').disabled=false}});
 const chk=()=>{if(!heard)return pl();if(ins.every(x=>!nz(x.value)))return note('Em điền ít nhất một từ, hoặc nghe đủ 3 lượt rồi bấm bỏ qua.');res(ins.map(x=>x.value))};
 const skip=()=>{if(heard<3)return note(`Nghe thêm ${3-heard} lượt nữa mới được bỏ qua.`);res(null)};
 $('#pl').onclick=()=>pl();if($('#sl'))$('#sl').onclick=()=>pl(0,.85);$('#ck').onclick=chk;$('#sk').onclick=skip;
 KEYS={Tab:()=>pl(),Enter:chk,ShiftEnter:skip};
 ins.forEach((x,i)=>{x.addEventListener('keydown',e=>{if(e.key===' '&&!e.ctrlKey){e.preventDefault();(ins[i+1]||ins[0]).focus()}else if(e.key==='Backspace'&&!x.value&&i){e.preventDefault();ins[i-1].focus()}});
  x.addEventListener('input',()=>{if(/[^\x00-\x7f’]/.test(x.value))note('Có dấu tiếng Việt trong ô. Em tắt Unikey rồi gõ lại nhé.')})});
 setView('');
 function res(g){
  const js=ans.map((a,i)=>g?judge(g[i],a):{r:'bad',m:''}),ok=js.every(j=>j.r!=='bad');
  if(!p.r[id])p.r[id]={g:g?g.map(x=>x.trim()):null,ok:ok?1:0,heard,js:js.map(j=>j.r),m:js.filter(j=>j.m).map(j=>j.m)};
  else p.r[id].again=(p.r[id].again||0)+1;
  if(!ok){p.queue.push(id);srsHit(id,false)}else if(S.blind[id]&&(redo||o.fix)){if(o.fix)S.blind[id].fixed=true}
  p.phase={pos:p.pos,g,js,ok,first:!redo&&!p.sh[id]};save();after(p.phase);
 }
 function after(f){
  const words=dt.full.split(' '),bl=[];let k=0;dt.masked.split(' ').forEach((w,i)=>{if(/\[/.test(w)){bl[i]=f.js[k++]}});
  const needTag=!f.ok&&f.tag==null,needSh=!f.shd;
  const msg=f.ok?(f.js.some(j=>j.r==='soft')?`<div class="fb warn">Tai nghe đúng, chỉ sai chính tả nhẹ: ${esc(f.js.filter(j=>j.m).map(j=>j.m).join('; '))}.</div>`:'<div class="fb ok">Đúng hết.</div>'):`<div class="fb bad">${f.g?'Em '+esc(f.js.filter(j=>j.r==='bad').map(j=>j.m).join('; '))+'.':'Em đã bỏ qua câu này.'}</div>`;
  el.innerHTML=hd+`<div class="card">${msg}<div class="cloze kar" lang="en">${words.map((w,i)=>`<span class="${FUNC.has(w.toLowerCase().replace(/[.,]/g,''))?'f':'c'} ${bl[i]&&bl[i].r==='bad'?'g':''}">${esc(w)}</span>`).join(' ')}</div>
  <p>${esc(it.meaning.charAt(0).toUpperCase()+it.meaning.slice(1))}. <span class="mute">${ipa(it.focus)}</span></p>
  ${!f.ok?`<h3>Vì sao em nghe hụt câu này?</h3><div class="tags">${TAGS.map((t,i)=>`<button data-t="${i}" class="${f.tag===i?'on':''}"><span class="kbd">${i+1}</span> ${t}</button>`).join('')}</div>`:''}
  <p class="turn" id="tn" aria-live="polite">${needTag?'':needSh?'Giờ em nhại câu này 3 lần.':''}</p><div class="prog"><i id="br" style="width:0"></i></div>
  <div class="row"><button class="btn sec" id="pl">Nghe lại</button><button class="btn ${needSh?'':'sec'} auto" id="sh" ${needTag?'disabled':''}>Nhại 3 lần</button><button class="btn auto" id="nx" ${(needTag||needSh)&&!GV?'disabled':''}>Câu tiếp theo</button></div>
  <div class="keys"><span><span class="kbd">Tab</span> nghe lại</span>${needTag?'':`<span><span class="kbd">Enter</span> ${needSh?'nhại 3 lần':'câu tiếp theo'}</span>`}${needTag?'<span>Chọn nguyên nhân bằng phím <span class="kbd">1</span> đến <span class="kbd">4</span></span>':''}</div></div>`;
  const sp=$$('.kar span'),tick=t=>sp.forEach((s,i)=>{const w=dt.times[i];s.classList.toggle('on',t>=0&&w&&t>=w[0]-.03&&t<w[1]+.02)});
  const pl=()=>{$('#tn').textContent='';play(dt.audio,{tick})};
  const ui=(t)=>{$('#tn').textContent=t;$('#br').style.width=0};ui.tick=tick;ui.bar=x=>{$('#br').style.width=100*x+'%'};
  const sh=()=>{if(!f.ok&&f.tag==null)return;shadow(dt.audio,3,ui,er=>{if(er)return;f.shd=1;p.sh[id]=1;save();after(f)})};
  const nx=()=>{if(!GV&&(!f.ok&&f.tag==null||!f.shd))return;stop();p.pos++;p.phase=null;save();dictation(el,p,ids,o)};
  const tag=i=>{if(f.tag==null){f.tag=i;p.r[id].tag=p.r[id].tag==null?i:p.r[id].tag;blindAdd(id,i,f.g?f.js.filter(j=>j.r==='bad').map(j=>j.m).join('; '):'bỏ qua')}save();after(f)};
  if(p.sh[id]&&!f.shd){f.shd=1}
  $('#pl').onclick=pl;$('#sh').onclick=sh;$('#nx').onclick=nx;$$('.tags button').forEach(b=>b.onclick=()=>tag(+b.dataset.t));
  KEYS={Tab:pl,Enter:()=>f.shd?nx():sh()};if(!f.ok&&f.tag==null)[0,1,2,3].forEach(i=>KEYS[i+1]=()=>tag(i));
  if(f.shd&&(f.ok||f.tag!=null)){$('#nx').disabled=false;$('#tn').textContent=''}
  setView(o.key+'/'+id);
 }
 function sum(){const n=ids.length,ok=ids.filter(i=>p.r[i]&&p.r[i].ok).length;
  const c=[0,0,0,0];ids.forEach(i=>{const r=p.r[i];if(r&&r.tag!=null)c[r.tag]++});
  el.innerHTML=`<div class="card"><h2>Đúng ngay lần đầu ${ok}/${n} câu</h2>${c.some(Boolean)?`<p>Điểm điếc vừa ghi nhận:</p><ul>${TAGS.map((t,i)=>c[i]?`<li>${t}: ${c[i]} câu</li>`:'').join('')}</ul><p>Những câu này sẽ quay lại trong phần ôn ngày mai.</p>`:'<p>Không có điểm điếc nào hôm nay.</p>'}<button class="btn auto" id="ok">Sang phần tiếp theo</button></div>`;
  $('#ok').onclick=KEYS.Enter=o.done}
}
function bDict(el,d,st,fin){dictation(el,B(st,'dict',()=>({})),d.dict,{slow:d.week<=SLOW_WEEKS,key:d.id+'/2',done:fin})}

/* Block 5 */
function bFinal(el,d,st,fin){runQuiz(el,B(st,'final',()=>({})),d.items.map(i=>imgQ(i,d.items.concat(known()))),{intro:`Nghe lại ${d.items.length} cụm vừa học, chọn đúng ảnh trong 3 giây.`,score:(q,ok)=>{if(!ok)srsHit(q.id,false)},done:fin,next:'Hoàn thành buổi học'})}

/* Part 1 như đề thật: 3 câu mỗi buổi 10 cụm, gắn với cụm hôm đó; Thứ 7 là mini-test */
const P1=d=>d.part1||d.minitest;
function bMini(el,d,st,fin){
 const p=B(st,'mini',()=>({i:0,a:[]})),T=P1(d),N=T.length;KEYS={};
 if(p.i>=T.length)return review();
 el.innerHTML=`<div class="card"><h2>${d.part1?`${N} câu Part 1 từ các cụm hôm nay`:'Mini-test Part 1'}</h2><p>Làm như thi thật: mỗi ảnh nghe bốn câu A, B, C, D <b>một lần duy nhất</b>, không hiện chữ. Sau câu D em có 5 giây để chọn.</p><button class="btn auto" id="st">${p.i?'Làm tiếp':'Bắt đầu'} (câu ${p.i+1}/${N})</button></div>`;$('#st').onclick=KEYS.Enter=ask;
 function ask(){if(p.i>=T.length){$('#main').classList.remove('focus');return review()}$('#main').classList.add('focus');const q=T[p.i];let ch=null,done=false;
  el.innerHTML=`<p class="mute" style="margin:0">Câu ${p.i+1}/${N}</p><div class="clock"><i id="ck"></i></div><img class="photo" src="${F(q.image)}" alt="Ảnh câu ${p.i+1}"><div class="abcd">${'ABCD'.split('').map((c,k)=>`<button data-k="${k}">${c}</button>`).join('')}</div><div class="keys" style="justify-content:center"><span>Chọn bằng phím <span class="kbd">1</span> đến <span class="kbd">4</span> hoặc <span class="kbd">A</span> đến <span class="kbd">D</span></span></div><div id="fb"></div>`;
  const bs=$$('.abcd button'),sel=k=>{ch=k;bs.forEach((b,j)=>b.classList.toggle('on',j===k))};bs.forEach((b,k)=>b.onclick=()=>sel(k));KEYS={};[0,1,2,3].forEach(k=>{KEYS[k+1]=KEYS['abcd'[k]]=KEYS['ABCD'[k]]=()=>sel(k)});
  const say=k=>{bs.forEach((b,j)=>b.classList.toggle('now',j===k));play(q.audio[k],{fail:()=>{$('#fb').innerHTML='<button class="btn" id="rp">Tiếp tục nghe</button>';$('#rp').onclick=()=>{$('#fb').innerHTML='';say(k)}},end:()=>{if(k<3)Q.t=setTimeout(()=>say(k+1),700);else{bs.forEach(b=>b.classList.remove('now'));const t0=performance.now(),f=()=>{const r=1-(performance.now()-t0)/5000;if(!$('#ck'))return;$('#ck').style.transform=`scaleX(${Math.max(0,r)})`;if(r<=0){if(!done){done=true;p.a[p.i]=ch;p.i++;if(ch!==q.answer)srsHit(q.ref,false);save();ask()}return}Q.raf=requestAnimationFrame(f)};f()}}})};
  Q.t=setTimeout(()=>say(0),900)}
 function review(){const ok=T.filter((q,i)=>p.a[i]===q.answer).length;
  el.innerHTML=`<div class="card res">${ring(ok,N)}<div><h2>${ok}/${N} câu Part 1</h2><p>${d.part1?'':ok>=4?'Em đã chạm mốc của tuần '+d.week+'.':'Mốc của tuần '+d.week+(d.week>2?' là 4 đến 5/6.':' là 4/6.')} Em nghe lại từng câu bên dưới để tìm chỗ bị bẫy.${ok<N&&d.part1?' Cụm của câu sai sẽ quay lại trong phần ôn ngày mai.':''}</p></div></div>${T.map((q,i)=>`<div class="card learn"><img src="${F(q.image)}" alt=""><div><h3>Câu ${i+1}: ${p.a[i]===q.answer?'đúng':p.a[i]==null?'chưa chọn':'sai, em chọn '+'ABCD'[p.a[i]]}</h3>${q.options.map((t,k)=>`<p class="row"><button class="btn sec" data-s="${q.audio[k]}">${'ABCD'[k]}</button><span lang="en" style="${k===q.answer?'font-weight:700;color:var(--ok)':k===p.a[i]?'color:var(--bad)':''}">${esc(t)}</span></p>`).join('')}<p>${q.trap?`<b>Bẫy: ${esc(q.trap)}.</b> `:''}${ipa(q.why)}</p></div></div>`).join('')}<button class="btn auto" id="ok">${d.part1?'Sang phần tiếp theo':'Sang quét điểm điếc'}</button>`;
  $$('[data-s]').forEach(b=>b.onclick=()=>play(b.dataset.s));$('#ok').onclick=KEYS.Enter=fin;setView(d.id+'/mini')}
}
function bBlind(el,d,st,fin){
 const p=B(st,'dict',()=>({})),wk=DAYS.filter(x=>x.week===d.week&&x.items);
 const ids=B(st,'ids',()=>{const b=Object.keys(S.blind).filter(i=>ITEMS[i]&&!S.blind[i].fixed).sort((a,c)=>S.blind[c].n-S.blind[a].n).slice(0,20),n=shuf([].concat(...wk.map(x=>x.items.map(i=>i.id).filter(i=>!x.dict.includes(i))))).filter(i=>!b.includes(i));return b.concat(n.slice(0,Math.max(4,12-b.length)))});
 if(!p.go){const nb=ids.filter(i=>S.blind[i]&&!S.blind[i].fixed).length;el.innerHTML=`<div class="card"><h2>${nb?`Quay lại ${nb} câu em từng nghe hụt`:'Tuần này em chưa có điểm điếc nào'}</h2><p>${nb?'Các câu này xếp trước.':''} Sau đó là ${ids.length-nb} câu mới, ghép từ những cụm em đã học. Câu nào làm đúng ngay sẽ được xóa khỏi danh sách điểm điếc.</p><button class="btn auto" id="st">Bắt đầu</button></div>`;$('#st').onclick=KEYS.Enter=()=>{p.go=1;save();bBlind(el,d,st,fin)};return}
 dictation(el,p,ids,{slow:d.week<=SLOW_WEEKS,fix:true,key:d.id+'/2',done:fin});
}
function weekStats(w){const ds=DAYS.filter(x=>x.week===w&&x.type==='learn');return ds.map(x=>{const b=(S.days[x.id]||{b:{}}).b,f=b.final&&b.final.q,t=b.dict&&b.dict.r;return{d:x,fo:f?Object.values(f.first).filter(Boolean).length:null,fn:f?f.list.length:0,dc:t?Object.values(t).filter(r=>r.ok).length:null,dn:t?Object.keys(t).length:0,p1:b.mini&&b.mini.i>=x.part1.length?x.part1.filter((q,i)=>b.mini.a[i]===q.answer).length:null,pn:x.part1.length}})}
function bWeek(el,d,st,fin){
 const T=weekStats(d.week),bl=Object.keys(S.blind).filter(i=>ITEMS[i]),c=[0,0,0,0];bl.forEach(i=>S.blind[i].tags.forEach((n,k)=>c[k]+=n));const mx=Math.max(1,...c),top=c.indexOf(Math.max(...c));
 const adv=['Em học lại phần Nạp cụm mới của các cụm bên dưới trước khi chép chính tả.','Em bấm nhại nhiều hơn và gõ tay theo âm tô cam trên bản đồ âm.','Em mở lại phần Nạp cụm mới và nhại chậm từng chỗ có dấu nối trên bản đồ âm.','Em bấm qua lại ba giọng Mỹ, Anh, Úc ở phần Nạp cụm mới, mỗi cụm ít nhất 3 vòng.'];
 el.innerHTML=`<div class="card"><h2>Kết quả tuần ${d.week}</h2><div class="tw"><table><thead><tr><th>Ngày</th><th>Chép chính tả, đúng lần đầu</th><th>Part 1</th><th>Chốt phản xạ, đúng lần đầu</th></tr></thead><tbody>${T.map(r=>`<tr><td>${r.d.day}. ${esc(r.d.title)}</td><td>${r.dc==null?'Chưa làm':r.dc+'/'+r.dn}</td><td>${r.p1==null?'Chưa làm':r.p1+'/'+r.pn}</td><td>${r.fo==null?'Chưa làm':r.fo+'/'+r.fn}</td></tr>`).join('')}</tbody></table></div></div>
 <div class="card"><h2>Tai em hay hụt ở đâu</h2>${c.some(Boolean)?`<div class="tw"><table>${TAGS.map((t,i)=>`<tr><td style="width:46%">${t}</td><td><div class="prog" style="margin:8px 0"><i style="width:${100*c[i]/mx}%"></i></div></td><td>${c[i]}</td></tr>`).join('')}</table></div><p><b>Việc nên làm:</b> ${adv[top]}</p>`:'<p>Tuần này chưa ghi nhận điểm điếc nào.</p>'}</div>${blindList()}<button class="btn auto" id="ok">Sang nộp bài</button>`;
 bindBlind();$('#ok').onclick=KEYS.Enter=fin;setView(d.id+'/wk');
}
function blindList(){const b=Object.keys(S.blind).filter(i=>ITEMS[i]).sort((a,c)=>(S.blind[a].fixed?1:0)-(S.blind[c].fixed?1:0)||S.blind[c].n-S.blind[a].n);
 return b.length?`<div class="card tw"><table><thead><tr><th></th><th>Câu</th><th>Nguyên nhân</th><th>Số lần</th><th>Tình trạng</th></tr></thead><tbody>${b.map(i=>{const x=S.blind[i];return`<tr><td><button class="btn sec" data-b="${i}">Nghe</button></td><td><span lang="en">${esc(ITEMS[i].dictation.full)}</span><br><span class="mute">${esc(x.how||'')}</span></td><td>${TAGS.filter((_,k)=>x.tags[k]).join('; ')}</td><td>${x.n}</td><td>${x.fixed?'Đã nghe ra':'Còn hụt'}</td></tr>`}).join('')}</tbody></table></div>`:''}
const bindBlind=()=>$$('[data-b]').forEach(b=>b.onclick=()=>play(ITEMS[b.dataset.b].dictation.audio));
function pageBlind(){$('#main').innerHTML=`<h1>Điểm điếc của em</h1><p>Những câu em từng nghe hụt khi chép chính tả. Bấm nghe lại bất cứ lúc nào, hoặc đợi buổi Thứ 7 để quét sạch.</p>${blindList()||'<div class="card"><p>Chưa có câu nào. Danh sách này tự đầy lên khi em chép chính tả.</p></div>'}`;bindBlind();setView('blind')}

/* ---------- nộp bài ---------- */
const fmt=t=>t?new Date(t).toLocaleString('vi-VN',{hour12:false}):'';
function lesson(d){return`TOEIC 300+ Tuần ${d.week} ${d.type==='review'?'Thứ 7 (tổng ôn)':'Ngày '+d.day}${THU?' (NỘP THỬ)':''} – Từ vựng Listening`}
const p1bad=(b,q,i)=>b.mini.a[i]!==q.answer;
function report(d,st){
 const b=st.b,now=Date.now(),qz=(t,x)=>{const q=x&&x.q;if(!q||!q.list.length)return'';const f=Object.values(q.first).filter(Boolean).length;return`<div class="g"><h4>${t}: đúng ngay lần đầu ${f}/${q.list.length}</h4><table><tr><th>Mục</th><th>Kết quả lần đầu</th><th>Phản xạ (giây)</th></tr>${q.list.map((c,i)=>`<tr><td>${esc(c.say)}</td><td>${q.first[i]?'Đúng':'Sai hoặc hết giờ'}</td><td>${q.rt[i]!=null&&q.rt[i]>0?q.rt[i]:q.rt[i]===0?'chọn trước khi loa dứt':''}</td></tr>`).join('')}</table></div>`};
 let h=`<h3>${esc(lesson(d))}</h3><p><b>Học viên:</b> ${esc(S.name)}<br><b>Bắt đầu:</b> ${fmt(st.start)}<br><b>Nộp lúc:</b> ${fmt(now)}<br><b>Thời gian học thật:</b> ${Math.max(1,Math.round(st.active/60000))} phút (không tính lúc rời trang)</p>`+recReport(d,st);
 const D=b.dict&&b.dict.r?Object.keys(b.dict.r):[];
 if(b.mini){const T=P1(d),ok=T.filter((q,i)=>b.mini.a[i]===q.answer).length;h+=`<h4>${d.part1?'Part 1 từ các cụm hôm nay':'Mini-test Part 1'}: ${ok}/${T.length}</h4><table><tr><th>Câu</th><th>Em chọn</th><th>Đáp án</th><th>Loại bẫy</th></tr>${T.map((q,i)=>`<tr><td>${i+1}</td><td>${b.mini.a[i]==null?'Bỏ trống':'ABCD'[b.mini.a[i]]+'. '+esc(q.options[b.mini.a[i]])}</td><td>${'ABCD'[q.answer]}. ${esc(q.options[q.answer])}</td><td>${p1bad(b,q,i)?esc(q.trap||''):''}</td></tr>`).join('')}</table>`}
 if(D.length){h+=`<h4>Chép chính tả: đúng ngay lần đầu ${D.filter(i=>b.dict.r[i].ok).length}/${D.length}</h4><table><tr><th>Câu</th><th>Em điền</th><th>Kết quả</th><th>Lượt nghe</th><th>Nguyên nhân em chọn</th></tr>${D.map(i=>{const r=b.dict.r[i];return`<tr><td>${esc(ITEMS[i].dictation.full)}</td><td>${r.g?esc(r.g.map(x=>x||'(trống)').join(' / ')):'Bỏ qua'}</td><td>${r.ok?'Đúng':'Sai'}${r.m.length?': '+esc(r.m.join('; ')):''}</td><td>${r.heard}</td><td>${r.tag!=null?TAGS[r.tag]:''}</td></tr>`}).join('')}</table>`}
 if(b.book&&b.book.done){const k=(TOEIC.book||{})[d.id]||{};h+=`<h4>Làm sách Hackers (${esc(k.day||'')}, ${esc(k.pages||'')}): ${+b.book.n>0?esc(b.book.ok)+'/'+esc(b.book.n):'đã học, không có điểm'}</h4><p>${esc(k.course||'')}</p><p><b>Câu sai và lý do:</b> ${esc(b.book.w||'(không ghi)')}</p>`}
 h+=qz('Chốt phản xạ cuối buổi',b.final)+qz('Cặp âm dễ nhầm',b.pair)+qz('Ôn cụm đến hạn',b.srs);
 const c=[0,0,0,0],open=Object.keys(S.blind).filter(i=>ITEMS[i]&&!S.blind[i].fixed);Object.values(S.blind).forEach(x=>x.tags.forEach((n,k)=>c[k]+=n));
 h+=`<h4>Điểm điếc cộng dồn tới hôm nay</h4><table>${TAGS.map((t,i)=>`<tr><td>${t}</td><td>${c[i]}</td></tr>`).join('')}</table>${open.length?`<p><b>Câu còn hụt:</b></p><ul>${open.map(i=>`<li>${esc(ITEMS[i].dictation.full)}</li>`).join('')}</ul>`:''}`;
 const f=b.final&&b.final.q;return{h,s:[f&&`Chot phan xa ${Object.values(f.first).filter(Boolean).length}/${f.list.length}`,D.length&&`Chep chinh ta ${D.filter(i=>b.dict.r[i].ok).length}/${D.length}`,b.book&&b.book.done&&(+b.book.n>0?`Sach ${b.book.ok}/${b.book.n}`:'Sach da hoc'),b.mini&&`Part 1 ${P1(d).filter((q,i)=>b.mini.a[i]===q.answer).length}/${P1(d).length}`,`${Math.max(1,Math.round(st.active/60000))} phut`].filter(Boolean).join(', ')};
}
const RCSS=`<style>.rpt{font:13px/1.45 'Source Sans Pro',Arial,sans-serif;color:#111;width:190mm}.rpt h3{font-size:19px;margin:0 0 6px}.rpt h4{font-size:15px;margin:14px 0 4px}.rpt table{width:100%;border-collapse:collapse;font-size:12px}.rpt td,.rpt th{border:1px solid #bbb;padding:3px 6px;text-align:left;color:#111}.rpt tr,.rpt h4,.rpt .g{page-break-inside:avoid}.rpt a.lb{display:inline-block;background:#0f4a56;color:#fff;font-size:15px;font-weight:700;padding:8px 16px;border-radius:6px;text-decoration:none}.rpt .u{font-size:11px;word-break:break-all;margin:4px 0 8px}</style>`;
function lib(){return window.html2pdf?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/html2pdf.min.js';s.onload=ok;s.onerror=()=>no(new Error('không tải được bộ tạo PDF'));document.head.appendChild(s)})}
let busy=false;
const steps=(d,st)=>STEPS[d.type].slice(0,-1).filter((_,i)=>st.ok[i]).length;
function bSubmit(el,d,st,fin,checked){
 const nxt=DAYS[DAYS.indexOf(d)+1],RB=recBlocks(d,st),lack=RB.filter(i=>recMiss(d,st,i).length),again=()=>{if(el.isConnected)bSubmit(el,d,st,null,true)};
 if(!checked)recAudit(d,st).then(n=>{if(n&&el.isConnected&&$('#send')&&!busy){again();note(`Có ${n} đoạn ghi âm không còn trên máy này. Em ghi lại các bài báo thiếu nhé.`)}});
 const q=(st.b.final||{}).q,m=st.b.mini,dc=st.b.dict&&st.b.dict.r?Object.values(st.b.dict.r):[],hit=q?Object.values(q.first).filter(Boolean).length:0;
 const cel=st.done?`<div class="card res fin">${ring(steps(d,st),STEPS[d.type].length-1)}<div><h2>Em đã học xong buổi này</h2><dl>${q?`<div><dt>phản xạ đúng lần đầu</dt><dd>${hit}/${q.list.length}</dd></div>`:''}${dc.length?`<div><dt>chép chính tả</dt><dd>${dc.filter(x=>x.ok).length}/${dc.length}</dd></div>`:''}${m&&m.i?`<div><dt>câu Part 1</dt><dd>${P1(d).filter((x,i)=>m.a[i]===x.answer).length}/${P1(d).length}</dd></div>`:''}<div><dt>học liên tiếp</dt><dd>${streak()} ngày</dd></div><div><dt>lộ trình 16 tuần</dt><dd>${pct(journey().done,journey().n)}</dd></div></dl></div></div>`:'';
 el.innerHTML=cel+`<div class="card"><h2>Nộp bài</h2><p>Học viên: <b>${esc(S.name)||'chưa nhập tên'}</b>. Thời gian học thật: ${Math.max(1,Math.round(st.active/60000))} phút.</p>
 <h3>Bài ghi âm</h3><ul class="rc">${RB.map(i=>{const n=recItems(d,st,i).length,m=recMiss(d,st,i).length;return`<li class="${m?'m':''}"><span><b>${i+1}. ${STEPS[d.type][i][0]}</b>: ${m?`còn thiếu ${m}/${n}`:`đủ ${n}/${n}`}</span><button class="btn ${m?'':'sec'}" data-g="${i}">${m?'Ghi âm ngay':'Nghe hoặc ghi lại'}</button></li>`}).join('')}</ul>
 <p>${lack.length?`${st.link?'<b>Buổi này em đã nộp rồi.</b> Bài ghi âm nằm trên máy đã nộp, em chỉ cần ghi lại nếu muốn nộp bản mới.':`<b>Còn ${lack.length} bài chưa ghi âm đủ nên chưa nộp được.</b>`}`:'Khi nộp, trang gộp tất cả bài ghi âm thành một file và gắn vào PDF.'}</p>
 <p class="tip">Bấm Nộp bài, copy link rồi dán vào ô nộp bài trên sheet bài tập, đúng dòng bài tập của em.</p>
 <div class="row"><button class="btn" id="send" ${lack.length&&!GV?'disabled':''}>${st.link?'Nộp lại':'Nộp bài'}</button><button class="btn sec" id="dl">Tải PDF về máy</button>${lack.length?'':'<button class="btn sec" id="dm">Tải file ghi âm về máy</button>'}</div><div id="msg" aria-live="polite"></div><div id="lk"></div></div>
 ${nxt&&(st.done||GV)?`<div class="card"><h3>Buổi tiếp theo: ${esc(nxt.title)}</h3><p>Nên để sang ngày mai. Trí nhớ cần một đêm để giữ lại các cụm vừa học.</p><a href="#${nxt.id}">Xem buổi tiếp theo</a></div>`:''}`;
 $$('[data-g]').forEach(b=>b.onclick=()=>{window.scrollTo(0,0);recStep(el,d,st,+b.dataset.g,again,true)});
 const say=(c,t)=>{if($('#msg'))$('#msg').innerHTML=`<div class="fb ${c}">${esc(t)}</div>`},show=()=>{if(!st.link||!$('#lk'))return;$('#lk').innerHTML=`<label for="lkv"><b>Link bài làm (PDF, đã có bài ghi âm bên trong)</b></label><div class="row"><input id="lkv" class="txt" readonly value="${esc(st.link)}"><button class="btn" id="cp">Copy link</button></div><p class="tip">Copy link này rồi dán vào ô nộp bài trên sheet bài tập, đúng dòng bài tập của em.</p>`;$('#cp').onclick=()=>{$('#lkv').select();(navigator.clipboard?navigator.clipboard.writeText(st.link):Promise.reject()).then(()=>{$('#cp').textContent='Đã copy'},()=>{document.execCommand('copy');$('#cp').textContent='Đã copy'})}};show();
 const mk=()=>{const r=report(d,st);return lib().then(()=>{const w=html2pdf().set({margin:8,filename:`TOEIC-${d.id}.pdf`,image:{type:'jpeg',quality:.9},html2canvas:{scale:2,scrollX:0,scrollY:0},jsPDF:{unit:'mm',format:'a4'},pagebreak:{mode:['css','avoid-all']},enableLinks:true}).from(RCSS+'<div class="rpt">'+r.h+'</div>');return[w,r.s]})};
 $('#dl').onclick=()=>{say('warn','Đang tạo PDF…');mk().then(([w])=>w.save()).then(()=>{if($('#msg'))$('#msg').innerHTML=''}).catch(e=>say('bad','Chưa tạo được PDF ('+e.message+').'))};
 if($('#dm'))$('#dm').onclick=()=>{say('warn','Đang gộp các bài ghi âm…');recMerge(d,st).then(m=>{const x=document.createElement('a');x.href=URL.createObjectURL(m.blob);x.download=`TOEIC-${d.id}-ghi-am.mp3`;x.click();setTimeout(()=>URL.revokeObjectURL(x.href),9000);if($('#msg'))$('#msg').innerHTML=''}).catch(e=>{if(e.miss)again();say('bad','Chưa gộp được ('+e.message+').')})};
 $('#send').onclick=()=>{if(busy)return;if(GV)return say('warn','Đây là bản xem thử của giáo viên nên không nộp thật.');if(!S.name.trim())return say('bad','Em về trang Lịch học nhập họ tên trước.');
  if(RB.some(i=>recMiss(d,st,i).length))return again();
  busy=true;$('#send').disabled=true;say('warn','Đang gộp các bài ghi âm…');
  recUpload(d,st,t=>say('warn',t)).then(()=>{say('warn','Đang tạo PDF…');return mk()})
  .then(([w,s])=>w.outputPdf('datauristring').then(pdf=>{say('warn','Đang gửi PDF lên Drive của thầy…');const sid=Date.now().toString(36)+Math.random().toString(36).slice(2,10);if(NOP_URL)return nop({kind:'pdf',data:pdf,student:S.name.trim(),lesson:lesson(d).replace(' – Từ vựng Listening',''),summary:s+(st.au?', Ghi am '+mmss(st.au.sec):'')},120000);return sendForm(sid,JSON.stringify({sid,student:S.name.trim(),lesson:lesson(d),pdf,summary:s+(st.au?', Ghi am '+mmss(st.au.sec):'')}))}))
  .then(r=>{if(!r||!r.ok)throw new Error(r&&r.error||'lỗi máy chủ');st.link=r.url;st.linkAt=Date.now();save();if($('#msg')){$('#msg').innerHTML='<div class="fb ok">Đã nộp.</div>';show()}})
  .catch(e=>{if(e.miss)again();say('bad',e.miss?'Chưa nộp được: '+e.message+'.':'Chưa nộp được ('+e.message+'). Em kiểm tra mạng rồi bấm lại, bài ghi âm vẫn còn trong máy. Nếu vẫn lỗi, em tải PDF và file ghi âm về máy rồi gửi thầy.')}).then(()=>{busy=false;if($('#send'))$('#send').disabled=RB.some(i=>recMiss(d,st,i).length)})};
 if(window.GVPREVIEW){$('#dl').hidden=true;if($('#dm'))$('#dm').hidden=true}
 setView(d.id+'/nop');
}
/* gửi một file tới cổng TOEIC, trả về {ok,url} */
async function nop(o,ms){const c=new AbortController(),tm=setTimeout(()=>c.abort(),ms);
 try{const q=await fetch(NOP_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({app:'toeic300'},o)),signal:c.signal}),j=await q.json();if(!j.ok)throw new Error(j.error||'Drive chưa trả link');return j}
 catch(e){throw new Error(e.name==='AbortError'?'gửi quá lâu':e.name==='TypeError'?'mất mạng':e.message)}finally{clearTimeout(tm)}}
/* gửi qua form ẩn, cùng cách với các bài HTML đang dùng */
function sendForm(sid,body){return new Promise((ok,no)=>{let fr=$('#nbframe');if(!fr){fr=document.createElement('iframe');fr.name=fr.id='nbframe';fr.style.display='none';document.body.appendChild(fr)}
 const f=document.createElement('form');f.method='POST';f.action=SUBMIT_URL;f.target='nbframe';f.acceptCharset='UTF-8';f.style.display='none';const i=document.createElement('input');i.type='hidden';i.name='payload';i.value=body;f.appendChild(i);document.body.appendChild(f);
 let end=false;const fin=(d,e)=>{if(end)return;end=true;removeEventListener('message',onm);clearTimeout(t);f.remove();e?no(e):ok(d)};
 function onm(ev){const d=ev.data;if(d&&d.nopbai&&d.nopbai.sid===sid)fin(d.nopbai)}addEventListener('message',onm);
 const t=setTimeout(()=>poll(sid,0).then(d=>fin(d),e=>fin(null,e)),12000);f.submit()})}
function jsonp(sid){return new Promise((ok,no)=>{const cb='_nb'+Math.random().toString(36).slice(2),s=document.createElement('script'),dn=()=>{delete window[cb];s.remove()};const tm=setTimeout(()=>{dn();no(new Error('máy chủ chưa trả lời'))},15000);window[cb]=d=>{clearTimeout(tm);dn();ok(d)};s.onerror=()=>{clearTimeout(tm);dn();no(new Error('mất mạng'))};s.src=SUBMIT_URL+'?nbid='+encodeURIComponent(sid)+'&nbcb='+cb;document.head.appendChild(s)})}
function poll(sid,n){const wait=()=>new Promise(r=>setTimeout(r,2500)).then(()=>poll(sid,n+1));return jsonp(sid).then(d=>{if(d&&d.pending){if(n>=20)throw new Error('máy chủ chưa trả lời');return wait()}return d},e=>{if(n>=20)throw e;return wait()})}

/* ---------- highlight 3 màu: chuột phải vào từ hoặc cụm đã bôi đen ---------- */
const SKIP='input,button,.ring,.fin,.opts,.steps,.abcd,#hlmenu,script,style,#fb,#msg,#tn';
const menu=$('#hlmenu');let hs=null;
function closeMenu(){menu.classList.remove('show');hs=null}
function tn(root){const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest(SKIP)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}),a=[];let o=0,n;while(n=w.nextNode()){a.push({n,s:o,l:n.nodeValue.length});o+=n.nodeValue.length}return a}
function off(root,node,of){let p=0;for(const e of tn(root)){const r=document.createRange();r.setStart(e.n,0);r.setEnd(e.n,e.l);const c=r.comparePoint(node,of);if(c===1)p+=e.l;else{if(c===0&&node===e.n)p+=of;break}}return p}
function applyHL(){const root=$('#main');$$('#main .uh').forEach(s=>{while(s.firstChild)s.parentNode.insertBefore(s.firstChild,s);s.remove()});root.normalize();if(!view)return;
 (S.hl[view]||[]).forEach(h=>{for(const e of tn(root)){const a=Math.max(h.s,e.s)-e.s,b=Math.min(h.e,e.s+e.l)-e.s;if(b<=a)continue;let m=e.n;if(a>0)m=m.splitText(a);if(b-a<m.nodeValue.length)m.splitText(b-a);const sp=document.createElement('span');sp.className='uh c'+h.c;m.parentNode.insertBefore(sp,m);sp.appendChild(m)}})}
document.addEventListener('contextmenu',ev=>{const root=$('#main');if(!view||!root.contains(ev.target)||ev.target.closest(SKIP))return;let s,e;const sel=getSelection();
 if(sel&&!sel.isCollapsed&&root.contains(sel.anchorNode)&&root.contains(sel.focusNode)){const r=sel.getRangeAt(0);s=off(root,r.startContainer,r.startOffset);e=off(root,r.endContainer,r.endOffset)}
 else{let n,o;if(document.caretPositionFromPoint){const c=document.caretPositionFromPoint(ev.clientX,ev.clientY);if(c){n=c.offsetNode;o=c.offset}}else if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(ev.clientX,ev.clientY);if(r){n=r.startContainer;o=r.startOffset}}
  if(!n||n.nodeType!==3||n.parentElement.closest(SKIP))return;const v=n.nodeValue,W=/[\p{L}\p{N}’'\-]/u;let a=Math.min(o,v.length-1);if(!W.test(v[a]||'')&&a>0)a--;if(!W.test(v[a]||''))return;let b=a;while(a>0&&W.test(v[a-1]))a--;while(b<v.length&&W.test(v[b]))b++;s=off(root,n,a);e=off(root,n,b)}
 if(!(e>s))return;ev.preventDefault();hs={k:view,s,e};menu.classList.add('show');menu.style.left=Math.max(6,Math.min(ev.clientX-90,innerWidth-menu.offsetWidth-6))+'px';menu.style.top=Math.max(6,ev.clientY-menu.offsetHeight-10)+'px'});
menu.onmousedown=e=>e.preventDefault();
menu.querySelectorAll('button').forEach(b=>b.onclick=()=>{if(!hs)return;const c=+b.dataset.c,out=[];(S.hl[hs.k]||[]).forEach(h=>{if(h.e<=hs.s||h.s>=hs.e)return out.push(h);if(h.s<hs.s)out.push({s:h.s,e:hs.s,c:h.c});if(h.e>hs.e)out.push({s:hs.e,e:h.e,c:h.c})});if(c)out.push({s:hs.s,e:hs.e,c});S.hl[hs.k]=out;save();getSelection().removeAllRanges();applyHL();closeMenu()});
document.addEventListener('mousedown',e=>{if(!e.target.closest('#hlmenu')&&e.button!==2)closeMenu()});addEventListener('scroll',closeMenu,true);

if(THU){const s=DS(DAYS[0].id);S.name=S.name||'Thầy nộp thử';for(let k=0;k<6;k++)s.ok[k]=1;if(!s.start)s.start=Date.now();s.done=s.done||Date.now();if(!/nop|w1d1a-7/.test(location.hash))history.replaceState(null,'','#w1d1a-7')}
route();
