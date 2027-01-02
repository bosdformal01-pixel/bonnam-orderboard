// 돈 계산 시험 (2027-01-02): 외상 잔액·마감 요약·매출 달력·판매 순위가 맞는지, 주문판과 따로 계산해서 비교해요.
//   node tests/money.js [폴더] [무작위 동작 수=120] [씨앗=1]
// 1) 전에 틀렸던 경우 하나씩  2) 기기 두 대로 주문·고치기·취소·빠진 주문·예약·입금·맞추기·배달앱·가격 바꾸기를 섞고
//    날짜를 11월부터 넘기면서, 인터넷 끊김·동시 저장까지. 저장소는 가짜(tests/money/fakefire.js)라 실제 주문·장부는 안 건드려요.
const path=require('path'); const {start}=require('./money/dev');
const ROOT=process.argv[2]||path.join(__dirname,'..'), N=+(process.argv[3]||120), SEED=+(process.argv[4]||1), PORT=+(process.env.PORT||8786);
const rng=SEED=>{let s=(SEED*7919)>>>0; const f=()=>{s=(s+0x6D2B79F5)|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296;}; f.i=(a,b)=>a+Math.floor(f()*(b-a+1)); f.p=a=>a[Math.floor(f()*a.length)]; return f;};
const KST=9*3600e3, dayOf=ms=>new Date(ms+KST).toISOString().slice(0,10), dayMs=d=>Date.parse(d+'T00:00:00+09:00'), ym=ms=>dayOf(ms).slice(0,7), addD=(d,n)=>dayOf(dayMs(d)+n*864e5+3600e3);
const A={org:'동구청',name:'총무과'},B={org:'학교',name:'방어진초등학교'},P={org:'개인',name:'홍길동'},C={org:'동구청',name:'관광과'},X={org:'동구청 별관',name:'세무1과'},G={guest:true};
const key=w=>w.org+'|'+w.name, post=k=>k.startsWith('학교|');

// ---------- 1) 전에 틀렸던 경우 ----------
const fails=[], ok=(c,m,x)=>{console.log((c?'성공 ':'실패 ')+m+(c?'':' '+JSON.stringify(x))); if(!c)fails.push(m);};
async function known(s){
 const T00=Date.now(), at=t=>Date.parse(t+'+09:00')-T00, wait=ms=>new Promise(r=>setTimeout(r,ms)), kA=key(A), kB=key(B);
 const run=async(t,n,f)=>{s.clear(); const d=[]; for(let i=0;i<n;i++)d.push(await s.device('가나다'[i],at(t))); try{await f(...d);}catch(e){ok(false,'시험이 멈춤',String(e.message).split('\n')[0]);} const es=d.flatMap(x=>x.errs); if(es.length)ok(false,'페이지 오류',es); for(const x of d)await x.close();};
 const bal=(d,k)=>d.ev(k=>{const c=ledCalc(ledAcc(k)); return c&&c.bal;},k), acc=(d,who,amt)=>d.ev(a=>T.startAcc(a),{who,amt,sign:1}), food={kind:'포장',card:false}, go=async(ds,t)=>{for(const d of ds)await d.ev(v=>T.shift(v),at(t)); await wait(30);};
 await run('2026-11-20T10:00:00',2,async(a,b)=>{ await acc(a,A,0); await wait(30);
   for(let i=0;i<8;i++){await Promise.all([a.ev(i=>T.deposit({k:'동구청|총무과',amt:1000,memo:'가'+i}),i),b.ev(i=>T.deposit({k:'동구청|총무과',amt:1000,memo:'나'+i}),i)]);} await wait(50);
   ok(s.ledger().pays.length===16&&await bal(a,kA)===16000&&await bal(b,kA)===16000,'두 기기에서 같이 적은 입금이 모두 남음',[s.ledger().pays.length,await bal(a,kA)]);
   await a.net(false); await a.ev(()=>T.deposit({k:'동구청|총무과',amt:50000,memo:'끊긴 기기'})); await b.ev(()=>T.deposit({k:'동구청|총무과',amt:30000,memo:'다른 기기'})); const p0=s.ledger().pays.find(p=>p.memo==='나0').id; await b.ev(id=>T.depDel({id,k:'동구청|총무과'}),p0); await a.net(true); await wait(50);
   ok(s.ledger().pays.length===17&&await bal(a,kA)===95000&&await bal(b,kA)===95000,'끊겼던 기기가 나중에 올려도 다른 기기 입금·지우기가 그대로',[s.ledger().pays.map(p=>p.memo),await bal(a,kA),await bal(b,kA)]);
   const id=s.ledger().pays.find(p=>p.memo==='가1').id; await a.net(false); await a.ev(id=>T.depEdit({id,k:'동구청|총무과',amt:2000}),id); await wait(5); await b.ev(id=>T.depEdit({id,k:'동구청|총무과',amt:5000}),id); await a.net(true); await wait(50);
   const v=[await bal(a,kA),await bal(b,kA)]; ok(v[0]===v[1]&&v[0]===99000,'같은 입금을 두 기기에서 고치면 나중에 고친 금액 하나만',v); });
 await run('2026-12-28T10:00:00',2,async(a,b)=>{ await acc(a,A,0); await a.ev(x=>T.addOrder(x),{seed:4,tag:'T0',who:A,...food}); await wait(30); await b.net(false);
   for(let i=1;i<4;i++)await a.ev(i=>T.deposit({k:'동구청|총무과',amt:10000*i,memo:'입금'+i}),i); await a.ev(x=>T.addOrder(x),{seed:9,tag:'T9',who:A,...food}); await wait(20); const want=await bal(a,kA); await go([b],'2027-01-31T10:00:00');
   const early=await b.ev(()=>{ledRoll.force=true; return ledRoll();}); await b.net(true); await wait(50); ok(early===false&&s.ledger().pays.length===3&&!s.ledger().cpDay,'옛 장부만 가진 기기는 기준일을 못 옮기고 입금도 안 지움',[early,s.ledger()]);
   await go([a],'2027-01-31T10:00:00'); const r=await Promise.all([a,b].map(d=>d.ev(()=>{ledRoll.force=true; return ledRoll();}))); await wait(50); const l=s.ledger(), sum=s.orders().reduce((x,o)=>x+o.total,0);
   ok(r.filter(Boolean).length===1&&l.cpDay==='2026-12-01'&&l.pays.length===3&&await bal(a,kA)===want&&await bal(b,kA)===want,'기준일을 옮겨도 잔액 그대로 (한 기기만 옮김)',[r,l.cpDay,want,await bal(a,kA),await bal(b,kA)]);
   await go([a,b],'2027-02-02T10:00:00'); await a.ev(()=>ledRoll()); await wait(50); ok(s.ledger().cpDay==='2027-01-01'&&s.ledger().acc[0].cp.ord===sum&&await bal(b,kA)===want,'한 달 뒤: 지난 주문은 합계로 굳고 잔액 그대로',s.ledger()); });
 await run('2026-11-20T10:00:00',1,async a=>{ for(const [src,fee,disc] of [['배민',0,0],['요기요',2000,0],['쿠팡이츠',3000,1000]]){const t='T'+src; await a.ev(x=>T.appOrder(x),{tag:t,src,no:'N'+src,kind:'배달',fee,total:16000+fee-disc,items:[{name:'햄에그샌드위치',qty:2,price:16000,opts:[]}]}); await wait(20);
   const r=await a.ev(async t=>{const q=i=>document.getElementById(i), o=orders.find(x=>x.memo===t), pick=o=>[o.total,o.fee,o.dept,o.src].join(); editBtn(o).click(); q('due').value='11:00'; const shown=q('totalVal').textContent; q('orderForm').requestSubmit(); await T.wait(()=>!editing); await T.S(10); const n=orders.find(x=>x.id===o.id), one=pick(n); editBtn(n).click(); document.querySelectorAll('#picked .pick .qbtn')[1].click(); q('orderForm').requestSubmit(); await T.wait(()=>!editing); await T.S(10); return {was:pick(o),one,shown,due:n.due,plus:orders.find(x=>x.id===o.id).total-o.total};},t);
   ok(r.was===r.one&&r.due==='11:00'&&r.plus===8000&&r.shown.endsWith((16000+fee-disc).toLocaleString('ko-KR')+'원'),src+' 주문을 고쳐도 앱 금액·배달비 그대로, 하나 더하면 그 값만 늘어남',r);} });
 await run('2026-11-20T23:50:00',1,async a=>{ await a.ev(x=>T.addOrder(x),{seed:1,tag:'T1',who:A,...food}); await wait(20); const t=()=>a.ev(()=>document.querySelector('#sumTop .big').textContent); await a.ev(()=>document.getElementById('sumBtn').click()); const was=await t(); await go([a],'2026-11-21T00:05:00'); await wait(30); const now=await t(); ok(was===now&&/주문 1건/.test(now),'마감 요약을 켜 둔 채 자정이 지나도 어제 매출 그대로',[was,now]); });
 await run('2026-10-20T10:00:00',1,async a=>{ await a.ev(x=>T.resAdd(x),{seed:3,tag:'T1',day:'2026-10-28',due:'12:00',pay:'장부',who:A,kind:'포장'}); await go([a],'2026-10-22T10:00:00'); await acc(a,A,0); await go([a],'2027-01-02T10:00:00'); await wait(20); await a.ev(()=>{ledRoll.force=true; return ledRoll();}); await wait(20); const b0=await bal(a,kA), t=await a.ev(()=>T.cancel({tag:'T1',day:'2026-10-28'})); await wait(20); ok(b0<0&&await bal(a,kA)===b0&&/잔액은 그대로/.test(t),'기준일 전 예약 주문 취소: 잔액이 그대로라고 알려 줌',[b0,t]); });
 await run('2026-12-20T10:00:00',2,async(a,b)=>{ await acc(a,B,0); await a.ev(x=>T.addOrder(x),{seed:4,tag:'T0',who:B,...food}); await wait(20); const dec=await bal(a,kB); await go([a,b],'2027-01-05T10:00:00'); const r=await a.ev(x=>T.addMissing(x),{seed:5,tag:'T1',who:B,...food,day:'2026-12-28',hm:'12:00'}), w='+'+(dec+r.total).toLocaleString('ko-KR')+'원';
   ok(r.line.includes('12월')&&r.line.endsWith(w)&&r.toast.includes('12월 잔액 '+w),'학교: 지난달 빠진 주문은 지난달 쌓인 금액으로 보여 줌',r);
   const o=await a.ev(()=>{openLed(); const t=document.getElementById('ledBody').innerText; closeLed(); return t;}); ok(o.includes('학교 지난달까지 덜 받은 돈은 따로 '+(dec+r.total).toLocaleString('ko-KR')+'원 (1곳)'),'학교: 달이 바뀌어도 지난달 덜 받은 돈이 목록에 보임',o.slice(0,600));
   await b.ev(x=>T.addOrder(x),{seed:4,tag:'T5',who:B,...food}); await wait(20); const s2=await a.ev(x=>T.resAdd(x),{seed:3,tag:'T2',day:'2027-02-03',due:'12:00',pay:'장부',who:B,kind:'포장'}); await wait(20); const sl=await a.ev(()=>ledSlip(resOrders[0])); ok(sl==='+'+s2.total.toLocaleString('ko-KR')+'원','학교: 다음 달 예약 전표엔 다음 달 금액',[sl,s2.total]);
   const keep=await a.ev(async()=>{const q=i=>document.getElementById(i); openLed(); ledView=led.acc[0].k; renderLed(); q('ledPayAmt').value='50,000'; q('ledPayMon').value='2027-01'; q('ledPayMemo').value='계좌'; q('ledPayMemo').focus(); return 1;}); await b.ev(x=>T.addOrder(x),{seed:4,tag:'T3',who:B,...food}); await wait(40);
   const v=await a.ev(()=>['ledPayAmt','ledPayMon','ledPayMemo'].map(i=>document.getElementById(i).value).concat(document.activeElement.id)); ok(v.join()==='50,000,2027-01,계좌,ledPayMemo','입금 적는 중에 새 주문이 와도 금액·고른 달·메모 그대로',v); });
 await run('2026-11-20T10:00:00',1,async a=>{ const r=await a.ev(async()=>{const q=i=>document.getElementById(i), L=(unit,qty)=>({name:'햄에그샌드위치',qty,st:'sandwich',unit,opts:[],note:''}); startEdit({id:'x',day:today(),org:'동구청',dept:'총무과',floor:'2층',kind:'포장',items:[L(5500,1),L(6000,2),L(6000,1)],total:23500}); const v=[draft.items.length,draft.items.reduce((s,i)=>s+i.unit*i.qty,0)]; stopEdit();
   q('deptSearch').value='소회의실'; q('orderForm').requestSubmit(); await T.S(5); const m=q('formMsg').textContent; resetForm(); return [...v,m,draft.dept];});
   ok(r[0]===2&&r[1]===23500,'값이 다른 같은 메뉴는 합치지 않아 금액 그대로',r); ok(/여러 곳/.test(r[2])&&!r[3],'이름이 같은 곳이 둘이면 골라 달라고 함',r); });
}
// ---------- 2) 무작위로 섞기 ----------
async function mix(s,SEED,N,conc){ const r=rng(SEED);
 let sim=Date.parse('2026-11-18T09:30:00+09:00'), base=Date.now(); const off=()=>sim-base; const now=()=>Date.now()+off();
 s.clear(); const devs=await Promise.all(['가','나'].map(n=>s.device(n,off())));
 const orders=new Map(), accs=new Map(), pays=new Map(), bad=[], log=[]; let seq=0, cp=null, opN=0, stop=false; const cnt={};
 const err=(what,x)=>{bad.push({op:opN,at:new Date(now()+KST).toISOString().slice(0,16),what,...x}); console.log('  ✗',opN,what,JSON.stringify(x).slice(0,900));};
 const today=()=>dayOf(now());
 // ---- 기대 계산 (주문판 코드를 안 씀)
 const ledAt=o=>o.res?Math.max(o.created,dayMs(o.day)):o.created;
 const inBook=o=>!o.app&&!o.card&&!o.cash&&!!o.who&&!o.who.guest;
 const cpD=()=>cp||'2026-10-01';
 const frozen=(a,day)=>a.startAt<dayMs(cpD())&&day<cpD(); // 기준일 전 주문은 합계로 굳어 있음 (안내 문구대로)
 function touch(o,del){ cp=(s.ledger()||{}).cpDay||null; // 장부에 들어간 몫: 굳은 날짜가 아니면 새로
   const next=new Map(); for(const [k,a] of accs){ const old=o.led&&o.led.get(k); if(o.created0!=null&&frozen(a,o.day)){if(old&&old.startAt===a.startAt)next.set(k,old); continue;}
     if(!del&&inBook(o)&&key(o.who)===k&&ledAt(o)>a.startAt)next.set(k,{amt:o.total,mon:ym(ledAt(o)),startAt:a.startAt,day:o.day}); }
   o.led=next; o.created0=o.created; }
 const all=new Set(); // 지운 주문도 굳은 몫은 남음
 function expect(){const out={}; for(const [k,a] of accs){const sg=post(k)?1:-1, mon={}, add=(m,v)=>mon[m]=(mon[m]||0)+v; let bal=a.start; if(post(k))add(ym(a.startAt),a.start); const fut=[];
   for(const o of all){ const l=o.led&&o.led.get(k); if(!l||l.startAt!==a.startAt)continue; if(l.day>today()){fut.push(o.tag);continue;} bal+=sg*l.amt; if(post(k))add(l.mon,l.amt); }
   for(const p of pays.values())if(p.k===k&&p.at>a.startAt){bal-=sg*p.amt; if(post(k))add(p.mon,-p.amt);}
   out[k]=post(k)?{bal:mon[ym(now())]||0,mon,fut:fut.sort()}:{bal,fut:fut.sort()};} return out;}
 const won=n=>n.toLocaleString('ko-KR')+'원', sg=n=>n<0?'−'+won(-n):n>0?'+'+won(n):'0원';
 async function settle(){ for(const d of devs){if(d.offline)await d.net(true);} for(const d of devs){await d.ev(()=>T.flush());} await new Promise(x=>setTimeout(x,15)); }
 async function check(full){
   await settle(); let ld=s.ledger(); cp=ld&&ld.cpDay||null;
   // 저장소 주문과 비교
   const docs=s.orders(), by=new Map(docs.map(d=>[d.memo,d]));
   if(by.size!==docs.length)err('같은 주문이 두 번',{n:docs.length,u:by.size});
   for(const o of orders.values()){const d=by.get(o.tag); if(!d){err('주문이 사라짐',{tag:o.tag}); orders.delete(o.tag); continue;} if(d.total!==o.total||d.day!==o.day)err('주문 금액 다름',{tag:o.tag,hist:o.h,want:[o.day,o.total],got:[d.day,d.total,d.fee],items:d.items.map(i=>[i.name,i.qty,i.unit])}), o.total=d.total;}
   for(const d of docs)if(!orders.has(d.memo))err('지운 주문이 남음',{tag:d.memo}), 0;
   const e=expect(), tdy=today(), ms=[...new Set([tdy.slice(0,7),addD(tdy.slice(0,7)+'-01',-2).slice(0,7),addD(tdy,14).slice(0,7)])], days=full?[tdy,addD(tdy,-1),addD(tdy,-r.i(2,20)),addD(tdy,r.i(1,6))]:[tdy,addD(tdy,-1)];
   await Promise.all(devs.map(async d=>{ let g,ok=false,why;
     for(let t=0;t<8&&!ok;t++){ g=await d.ev(a=>T.readAll(a),{days,months:full?ms:[ms[0]],ms:t?20*t:4}); why=null;
       for(const k in e){const x=g.led[k]; if(!x){why=['장부 없음',k];break;} if(x.bal!==e[k].bal){why=['잔액 다름',k,{want:e[k].bal,got:x.bal,doc:(ld.acc.find(a=>a.k===k)||{}).cp,cp,start:accs.get(k),pays:x.pays.length,wantPays:[...pays.values()].filter(p=>p.k===k).length}];break;}
         if(post(k))for(const m of new Set([...Object.keys(x.mon),...Object.keys(e[k].mon)]))if((x.mon[m]||0)!==(e[k].mon[m]||0)){why=['달별 다름',k,{m,want:e[k].mon[m]||0,got:x.mon[m]||0}];break;}
         if(why)break; if(!x.shown.includes(sg(x.bal))){why=['목록 숫자 다름',k,x];break;} if(JSON.stringify(x.fut)!==JSON.stringify(e[k].fut)){why=['예약 목록 다름',k,{want:e[k].fut,got:x.fut}];break;}
         if(!post(k)&&x.n&&x.last!==x.bal){why=['마지막 줄 잔액 다름',k,x];break;} }
       const os=[...orders.values()], S=l=>l.reduce((a,o)=>a+o.total,0), inR=(f,t)=>os.filter(o=>o.day>=f&&o.day<=t);
       if(!why)for(const dd of days){const l=inR(dd,dd), t=g.day[dd].top; const w=dd>tdy?`예약 ${l.length}건 · ${won(S(l))}`:`주문 ${l.length}건 · ${won(S(l))}`; if(!t.startsWith(w)){why=['마감 요약 다름',dd,{want:w,got:t.split('\n')[0]}];break;}
         if(dd<=tdy){const pk=l.filter(o=>o.kind!=='배달'),dl=l.filter(o=>o.kind==='배달'),fee=dl.reduce((a,o)=>a+(o.fee||0),0), w2=`포장 ${pk.length}건 ${won(S(pk))} · 배달 ${dl.length}건 ${won(S(dl))}`+(fee?` (배달비 ${won(fee)} 포함)`:''); if(t.split('\n')[1]!==w2){why=['포장/배달 합계 다름',dd,{want:w2,got:t.split('\n')[1]}];break;}
           const cd=l.filter(o=>o.card&&!o.app); if(cd.length&&!t.includes(`💳 카드 ${cd.length}건 ${won(S(cd))}`)){why=['카드 합계 다름',dd,{n:cd.length,s:S(cd),t}];break;} const cs=l.filter(o=>o.cash&&!o.card); if(cs.length&&!t.includes(`💵 현금 ${cs.length}건 ${won(S(cs))}`)){why=['현금 합계 다름',dd,{n:cs.length,t}];break;}
           const ap=l.filter(o=>o.app); if(ap.length&&!t.includes(`배달앱 ${ap.length}건 ${won(S(ap))}`)){why=['배달앱 합계 다름',dd,{n:ap.length,s:S(ap),t}];break;}
           for(const x of g.day[dd].rows){const o=orders.get(x[0]); if(o&&(x[3]!==o.total||Math.abs(x[2]-x[1])!==o.total||(x[2]>x[1])!==post(key(o.who))&&o.total)){why=['마감 요약 줄 잔액 다름',dd,x];break;}} if(why)break;
         }}
       if(!why)for(const m in g.cal){const l=inR(m+'-01',m+'-31'), past=l.filter(o=>o.day<=tdy), fu=l.filter(o=>o.day>tdy); if(past.length&&m<=tdy.slice(0,7)&&!g.cal[m].t.startsWith(`${+m.slice(5)}월 매출 ${won(S(past))} · 주문 ${past.length}건`)){why=['달력 합계 다름',m,{want:[S(past),past.length],got:g.cal[m].t}];break;} if(fu.length&&!g.cal[m].t.includes(`앞으로 예약 ${fu.length}건 ${won(S(fu))}`)){why=['달력 예약 다름',m,{want:[S(fu),fu.length],got:g.cal[m].t}];break;}}
       if(!why)for(const p in g.rank){const k=g.rank[p], l=inR(k.r.from,k.r.to); if(!k.big.includes(`주문 ${l.length}건 · ${won(S(l))}`)){why=['판매 순위 합계 다름',p,{want:[l.length,S(l)],got:k.big}];break;} const a=k.amt.reduce((x,y)=>x+y[2],0), fd=l.reduce((x,o)=>x+o.food,0); if(a!==fd){why=['순위 메뉴 금액 합 다름',p,{want:fd,got:a}];break;}}
       ok=!why; if(!ok)await new Promise(x=>setTimeout(x,30)); }
     if(!ok){err(why[0],{d:d.name,x:why.slice(1),log:log.slice(-6)}); // 다음 것도 찾게 실제 값에 맞춰 둠
       if(/잔액|달별/.test(why[0])){stop=true;} }
     if(d.errs.length){err('페이지 오류',{d:d.name,e:d.errs.splice(0)});} }));
  return stop?'stop':0; }
 // ---- 동작
 const whoR=()=>r.p([A,A,A,B,B,P,P,C,X,G]);
 const pickO=(f,used)=>{const l=[...orders.values()].filter(o=>f(o)&&!used.has(o.tag)); if(!l.length)return null; const o=l[Math.max(0,l.length-1-Math.floor(r()*Math.min(l.length,25)))]; used.add(o.tag); return o;};
 async function op(d,used){ const k=r(), seed=r.i(1,2e9), td=today(); let nm,tag='T'+(++seq)+'끝';
  const nu=(o)=>{orders.set(o.tag,o); all.add(o); touch(o);};
  if(k<.26){nm='주문'; const who=whoR(),kind=r()<.45?'배달':'포장',card=r()<.12; const x=await d.ev(a=>T.addOrder(a),{seed,tag,who,kind,card}); nu({tag,who,kind,card,day:x.day,created:x.at,food:x.food,fee:x.total-x.food,total:x.total,h:[nm]});}
  else if(k<.34){nm='빠진주문'; const who=whoR(),kind=r()<.45?'배달':'포장',card=r()<.1,day=addD(td,-r.i(0,40)),hm=r()<.3?'':String(r.i(8,20)).padStart(2,'0')+':'+String(r.i(0,59)).padStart(2,'0'); if(day<'2026-11-01')return 0; await d.ev(a=>T.addMissing(a),{seed,tag,who,kind,card,day,hm}).then(x=>{const o={tag,who,kind,card,day,created:dayMs(day)+(hm?(+hm.slice(0,2)*60+ +hm.slice(3)):720)*6e4,food:x.food,fee:x.total-x.food,total:x.total,h:[nm]}; orders.set(tag,o); all.add(o); 
      cp=(s.ledger()||{}).cpDay||null; o.led=new Map(); for(const [kk,a] of accs)if(!frozen(a,day)&&inBook(o)&&key(who)===kk&&ledAt(o)>a.startAt)o.led.set(kk,{amt:o.total,mon:ym(ledAt(o)),startAt:a.startAt,day}); o.created0=o.created;});}
  else if(k<.52){nm='고치기'; const o=pickO(o=>!o.app&&(o.day<=td)&&!(o.res&&o.day===td)&&!((o.card||o.cash)&&o.day<td),used); if(!o)return 0; const toC=r()<.15, who=r()<.25?whoR():null, kind=r()<.25?(o.kind==='배달'?'포장':'배달'):null, card=toC?!o.card:null;
      const vl=r()<.25&&inBook(o)&&accs.has(key(o.who))&&o.led&&o.led.get(key(o.who))&&!frozen(accs.get(key(o.who)),o.day)?key(o.who):null;
      const x=await d.ev(a=>T.editOrder(a),{seed,tag:o.tag,day:o.day,who,kind,card,viaLed:vl}); if(x.wrong)err('고치기 열 때 금액 바뀜',{tag:o.tag,...x.wrong}); if(who)o.who=who; if(kind)o.kind=kind; if(card!=null)o.card=card; o.food=x.food; o.fee=o.kind==='배달'&&x.food>0&&x.food<40000?3500:0; o.total=o.food+o.fee; o.h.push(nm+(vl?'(장부)':'')); touch(o);}
  else if(k<.59){nm='취소'; const o=pickO(o=>!((o.card||o.cash)&&!o.app&&o.day<=td),used); if(!o)return 0; await d.ev(a=>T.cancel(a),{tag:o.tag,day:o.day}); touch(o,true); orders.delete(o.tag);}
  else if(k<.66){nm='예약'; const day=addD(td,r.i(0,12)),pay=r.p(['장부','장부','장부','현금','카드']),who=r.p([A,B,P,X]),kind=r()<.5?'배달':'포장'; const x=await d.ev(a=>T.resAdd(a),{seed,tag,day,due:'12:30',pay,who,kind}); nu({tag,res:true,who:pay==='장부'?who:null,card:pay==='카드',cash:pay==='현금',kind,day,created:x.at,food:x.food,fee:x.total-x.food,total:x.total,h:[nm]});}
  else if(k<.73){nm='예약고치기'; const o=pickO(o=>o.res&&o.day>=td,used); if(!o)return 0; const pay=r()<.4?r.p(['장부','현금','카드']):null,who=r.p([A,B,P,X]),nday=r()<.3?addD(td,r.i(0,12)):null,kind=r()<.2?(o.kind==='배달'?'포장':'배달'):null; const x=await d.ev(a=>T.resEdit(a),{seed,tag:o.tag,nday,pay,who,kind}); if(x.wrong)err('예약 열 때 금액 바뀜',{tag:o.tag,...x.wrong}); if(pay){o.who=pay==='장부'?who:null;o.card=pay==='카드';o.cash=pay==='현금';} if(nday)o.day=nday; if(kind)o.kind=kind; o.food=x.food; o.fee=o.kind==='배달'&&x.food>0&&x.food<40000?3500:0; o.total=o.food+o.fee; o.h.push(nm); touch(o);}
  else if(k<.81){nm='입금'; const ks=[...accs.keys()]; if(!ks.length)return 0; const kk=r.p(ks), amt=r.i(1,300)*1000; let mon=null; if(post(kk)&&r()<.5){mon=ym(now());} const memo='P'+(++seq)+'끝'; const p=await d.ev(a=>T.deposit(a),{k:kk,amt,mon,memo}); if(!p)err('입금 안 적힘',{kk,amt}); else pays.set(p.id,{...p,amt,k:kk,mon:post(kk)?p.mon:null});}
  else if(k<.84){nm='입금고치기'; const l=[...pays.values()].filter(p=>accs.has(p.k)&&p.at>accs.get(p.k).startAt&&!used.has(p.id)); if(!l.length)return 0; const p=r.p(l), amt=r.i(1,300)*1000; used.add(p.id); await d.ev(a=>T.depEdit(a),{id:p.id,k:p.k,amt}); p.amt=amt;}
  else if(k<.86){nm='입금지우기'; const l=[...pays.values()].filter(p=>accs.has(p.k)&&p.at>accs.get(p.k).startAt&&!used.has(p.id)); if(!l.length)return 0; const p=r.p(l); used.add(p.id); await d.ev(a=>T.depDel(a),{id:p.id,k:p.k}); pays.delete(p.id);}
  else if(k<.875){nm='맞추기'; const ks=[...accs.keys()].filter(x=>!used.has(x)); if(!ks.length)return 0; const kk=r.p(ks); used.add(kk); const amt=r.i(0,400)*500,sign=r()<.5?1:-1; const at=await d.ev(a=>T.fixAcc(a),{k:kk,amt,sign}); accs.set(kk,{start:sign*amt,startAt:at}); for(const o of all){if(o.led)o.led.delete(kk); if(orders.has(o.tag)){const c0=o.created0; o.created0=null; const keep=new Map(o.led); touch(o); const v=o.led.get(kk); o.led=keep; if(v)o.led.set(kk,v); o.created0=c0;}}}
  else if(k<.93){nm='배달앱'; const src=r.p(['배민','쿠팡이츠','요기요']), fee=r.p([0,0,2000,3000]), n=r.i(1,3), items=[]; for(let i=0;i<n;i++)items.push({name:r.p(['햄에그샌드위치','닭가슴살 샐러드','아메리카노','치킨텐더','모르는메뉴']),qty:r.i(1,3),price:0,opts:[]}); items.forEach(i=>i.price=i.qty*r.i(20,120)*100); const food=items.reduce((a,i)=>a+Math.round(i.price/i.qty)*i.qty,0), disc=r()<.3?1000:0; await d.ev(a=>T.appOrder(a),{tag,src,no:'N'+seq,items,fee,total:food+fee-disc,kind:r()<.8?'배달':'포장'}); const got=await d.ev(t=>T.wait(()=>orders.find(o=>o.memo===t)).then(o=>({kind:o.kind,at:o.createdAt,day:o.day})),tag); nu({tag,app:src,kind:got.kind,day:got.day,created:got.at,food,fee,total:food+fee-disc,h:[nm]});}
  else if(k<.95&&process.env.APPEDIT){nm='앱주문고치기'; const o=pickO(o=>o.app&&o.day===td,used); if(!o)return 0; const x=await d.ev(a=>T.editOrder(a),{seed,tag:o.tag,day:o.day}); const df=x.food-o.food; o.food=x.food; o.total+=df; o.h.push(nm);}
  else if(k<.965){nm='새로고침'; if(d.offline)return 0; await d.reload();}
  else if(k<.985&&!d.offline){nm='가격바꾸기'; await d.ev(a=>T.price(a),{seed}); await Promise.all(devs.filter(x=>!x.offline).map(x=>x.ev(()=>T.S(10))));}
  else return 0;
  cnt[nm]=(cnt[nm]||0)+1; log.push([opN,d.name+(d.offline?'(끊김)':''),nm,tag].join(' ')); return 1; }
 for(const w of [A,B,P]){const amt=r.i(0,100)*1000,sign=w===B?1:r.p([1,-1]); const at=await devs[0].ev(a=>T.startAcc(a),{who:w,amt,sign}); accs.set(key(w),{start:sign*amt,startAt:at}); await settle();}
 for(opN=1;opN<=N;opN++){
  const used=new Set();
  // 시간 흐르기
  if(opN%8===0||r()<.05){ await settle(); const ld=s.ledger(); cp=ld&&ld.cpDay||null; const h=r()<.5?r.i(24,170):r.i(1,8); sim+=h*3600e3+r.i(1,3599)*1000; const hh=+new Date(now()+KST).toISOString().slice(11,13); if(hh<8||hh>21)sim+=((32-hh)%24)*3600e3; for(const d of devs)await d.ev(v=>T.shift(v),off()); await new Promise(x=>setTimeout(x,10));}
  else {sim+=r.i(1,9)*60e3+r.i(1,59999); for(const d of devs)await d.ev(v=>window.__setOff(v),off());}
  if(opN%25===0){await settle(); for(const d of devs)await d.ev(()=>{ledRoll.force=true; return ledRoll();}); await new Promise(x=>setTimeout(x,15)); const ld=s.ledger(); cp=ld&&ld.cpDay||null;}
  try{
   if(conc){ if(r()<.1){const d=r.p(devs); await d.net(d.offline);} if(r()<.5){const rs=await Promise.allSettled(devs.map(d=>op(d,used))), x=rs.find(y=>y.status==='rejected'); if(x)throw x.reason;} else await op(r.p(devs),used); }
   else {await op(r.p(devs),used); await settle();}
  }catch(e){ if(conc&&/(오늘 주문에|줄|목록에|내역에( 주문)?|예약|입금) 없음/.test(e.message)){cnt.못봄=(cnt.못봄||0)+1; for(const d of devs)await d.ev(()=>{if(typeof editing!=='undefined'&&editing)stopEdit(); closeRes(true); closeSummary(); closeLed(); document.getElementById('resListOverlay').hidden=true;}); continue;} err('동작 실패',{m:String(e.message).split('\n')[0],log:log.slice(-3)}); if(bad.length>12)break; for(const d of devs)if(!d.offline)await d.reload(); }
  if(opN%(conc?10:6)===0){if(await check(opN%30===0)==='stop')break;}
  if(bad.length>15)break;
 }
 if(!stop)await check(true);
 for(const d of devs.slice())await d.close();
 return {bad,ops:opN-1,cnt,cp,day:today()};
}
(async()=>{
 const s=await start(ROOT,PORT), t0=Date.now(), only=process.env.ONLY;
 if(!only||only==='known')await known(s);
 if(!only||only==='mix')for(const conc of [false,true]){const m=await mix(s,SEED+(conc?5000:0),N,conc); ok(!m.bad.length,`무작위 ${m.ops}번 (${conc?'두 기기 동시·끊김':'차례로'}, 씨앗 ${SEED}): ${Object.entries(m.cnt).map(x=>x.join(' ')).join(', ')} · ${m.day}까지, 기준일 ${m.cp||'처음'}`,m.bad.slice(0,2));}
 console.log(fails.length?`\n실패 ${fails.length}가지`:'\n모두 맞아요',Math.round((Date.now()-t0)/1000)+'초'); await s.stop(); process.exit(fails.length?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
