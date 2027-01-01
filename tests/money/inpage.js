// 화면에서 사람이 누르는 것처럼 (버튼·칸을 직접 누름)
window.T=(()=>{
  const S=ms=>new Promise(r=>setTimeout(r,ms)), q=id=>document.getElementById(id);
  const wait=async(f,ms=6000)=>{const t=performance.now(); for(;;){const v=f(); if(v)return v; if(performance.now()-t>ms)return null; await S(5);}};
  const btn=(root,re)=>[...root.querySelectorAll("button")].find(b=>re.test(b.textContent)&&!b.hidden);
  const mk=seed=>{let s=seed>>>0; const r=()=>{s=(s+0x6D2B79F5)|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296;}; r.i=(a,b)=>a+Math.floor(r()*(b-a+1)); r.p=a=>a[Math.floor(r()*a.length)]; return r;};
  const type=(e,v)=>{e.value=v; e.dispatchEvent(new Event("input",{bubbles:true})); e.dispatchEvent(new Event("change",{bubbles:true}));};
  const G4="단체④ 박스: 샌드위치 + 샐러드 + 과일 + 음료";
  // 옵션 창에서 눌린 것과 값 (가격표 값 또는 바꾼 값)
  const pressed=()=>{const o=[]; document.querySelectorAll("#optGroups .og").forEach(w=>{const g=w.dataset.g; w.querySelectorAll(".chip").forEach(b=>{if(b.getAttribute("aria-pressed")==="true")o.push({g,v:b.firstChild.textContent});});}); return o;};
  const listP=(g,v)=>{const x=G[g].o.find(y=>y[0]===v); return x?x[1]||0:0;};
  async function clickSome(r,n){for(let k=0;k<n;k++){const cs=[...document.querySelectorAll("#optGroups .chip")]; if(!cs.length)return; r.p(cs).click(); await S(0);}}
  async function newItem(r,allowFreeMenu){
    if(allowFreeMenu&&r()<.08){const p=r()<.2?0:r.i(1,300)*100, n="직접메뉴"+r.i(1,5), before=draft.items.reduce((s,i)=>s+i.unit*i.qty,0); q("freeName").value=n; q("freePrice").value=String(p); document.querySelector("[data-free]").click(); return p;}
    const names=MENU.flatMap(c=>c.items.map(x=>x[0])).filter(n=>n!==G4), n=r.p(names), m=MENU_IDX[n];
    openOpt({name:n,base:m.base,st:m.st,groups:m.groups},null);
    if(q("optOverlay").hidden)return m.base; // 옵션 없는 메뉴는 바로 담김
    await clickSome(r,r.i(0,4));
    // 꼭 골라야 하는 칸 채우기
    document.querySelectorAll("#optGroups .og").forEach(()=>{});
    for(let t=0;t<12;t++){const miss=sheet.groups.find(g=>G[g].req&&!sheet.sel[g].size); if(!miss)break; const w=document.querySelector(`#optGroups .og[data-g="${miss}"]`); r.p([...w.querySelectorAll(".chip")]).click();}
    return await finishOpt(r,m.base,[],0);
  }
  // old: 전에 고른 옵션 (그때 값), base: 메뉴 값
  async function finishOpt(r,base,old,oldFree){
    const sel=pressed(); let sum=base;
    let pv=null;
    if(r()<.25&&sel.length){ if(q("povBox").hidden)q("povToggle").click(); await S(0); const rows=[...document.querySelectorAll("#povBox .pr")]; const row=r.p(rows); const nm=row.querySelector(".nm").textContent; if(sel.filter(x=>x.v===nm).length===1){const np=r.i(0,30)*100; const i=row.querySelector("input"); i.focus(); i.value=String(np); i.dispatchEvent(new Event("input")); i.blur(); await S(3); pv={v:nm,p:np};}}
    sel.forEach(x=>{ if(pv&&pv.v===x.v){sum+=pv.p;return;} const o=old.find(y=>y.gid===x.g&&y.v===x.v); sum+=o?(o.p||0):listP(x.g,x.v);});
    let fp=oldFree;
    if(r()<.1){fp=r.i(1,20)*100; type(q("optFree"),"직접추가"+r.i(1,3)); type(q("optFreeP"),String(fp));}
    sum+=fp;
    const qn=r()<.1?r.i(5,40):r.i(1,4); const qe=q("optQty"); qe.value=String(qn); qe.dispatchEvent(new Event("input")); 
    q("optAdd").click(); if(!q("optOverlay").hidden)throw new Error("담기 안 됨: "+q("optMsg").textContent);
    return [sum,qn];
  }
  // 새 메뉴 n줄 담기 → 음식값
  async function fill(r,n){let food=0; const before=draft.items.reduce((s,i)=>s+i.unit*i.qty,0); for(let k=0;k<n;k++){const x=await newItem(r,true); food+=Array.isArray(x)?x[0]*x[1]:x;} return food;}
  const pickBy=(a)=>{ if(a.guest)document.querySelector("#guestBtn")?document.querySelector("#guestBtn").click():pickDept(GUEST); else {const d=allDepts().find(d=>d.org===a.org&&d.name===a.name)||a; pickDept(d);} };
  async function submitForm(){ q("formMsg").textContent=""; q("orderForm").requestSubmit(); await S(0); if(!q("kindOverlay").hidden)throw new Error("포장/배달 창이 뜸"); const ok=await wait(()=>!q("submitBtn").disabled,8000); if(!ok)throw new Error("저장 안 끝남"); if(/err/.test(q("formMsg").className)&&q("formMsg").textContent)throw new Error("폼 오류: "+q("formMsg").textContent); return q("toast").textContent; }
  const savedAt=tag=>{const d=window.__fs&&window.__fs.peek&&window.__fs.peek(tag); return d?d.createdAt:Date.now();}; // 다른 기기의 '맞추기'와 1/1000초 차이로 겹칠 때가 있어 주문에 적힌 시각을 써요
  const feeOf=(kind,food)=>kind==="배달"&&food>0&&food<40000?3500:0;
  async function addOrder({seed,tag,who,kind,card}){const r=mk(seed); resetForm(); pickBy(who); const food=await fill(r,r.i(1,3)); document.querySelector(`[data-kind="${kind}"]`).click(); if(card)q("cardChip").click(); q("memo").value=tag; const shown=q("totalVal").textContent, line=q("ledLine").hidden?"":q("ledLine").textContent; const toast=await submitForm(); return {food,total:food+feeOf(kind,food),shown,line,toast,at:savedAt(tag),day:today()};}
  async function openDay(day){ if(q("sumOverlay").hidden)q("sumBtn").click(); setSumDay(day); await wait(()=>!sumLoading); await S(0);}
  const rowOf=(tag)=>[...document.querySelectorAll("#sumRows .sumrow")].find(r=>new RegExp(tag).test(r.textContent));
  async function addMissing({seed,tag,who,kind,card,day,hm:tm}){const r=mk(seed); await openDay(day); const b=btn(q("sumTop"),/빠진 주문 넣기/); if(!b)throw new Error("빠진 주문 버튼 없음"); b.click(); if(!addDay)throw new Error("넣기 시작 안 됨: "+q("toast").textContent); pickBy(who); const food=await fill(r,r.i(1,2)); document.querySelector(`[data-kind="${kind}"]`).click(); if(card)q("cardChip").click(); q("memo").value=tag; if(tm)type(q("due"),tm); const line=q("ledLine").hidden?"":q("ledLine").textContent; const toast=await submitForm(); closeSummary(); return {food,total:food+feeOf(kind,food),toast,line};}
  async function changeItems(r){ // 지금 담긴 것에서 바꾸기 → 새 음식값
    let food=draft.items.reduce((s,i)=>s+i.unit*i.qty,0); const k=r();
    if(k<.3){const x=await newItem(r,true); food+=Array.isArray(x)?x[0]*x[1]:x;}
    else if(k<.5){const i=r.i(0,draft.items.length-1), it=draft.items[i], n=r.i(1,9); food+=it.unit*(n-it.qty); const e=document.querySelectorAll("#picked .pick .qty")[i]; e.value=String(n); e.onchange();}
    else if(k<.6&&draft.items.length>1){const i=r.i(0,draft.items.length-1), it=draft.items[i]; food-=it.unit*it.qty; for(let n=it.qty;n>0;n--)document.querySelectorAll("#picked .pick")[i].querySelector(".qbtn").click();}
    else if(k<.9){const c=draft.items.map((it,i)=>[it,i]).filter(([it])=>it.groups&&it.groups.length&&it.name!==G4); if(c.length){const [it,i]=r.p(c), u0=it.unit, q0=it.qty, old=(it.opts||[]).filter(o=>o.gid!=="_free"), fr=(it.opts||[]).find(o=>o.gid==="_free"), known=old.every(o=>G[o.gid]&&G[o.gid].o.some(y=>y[0]===o.v)||(G[o.gid]&&G[o.gid].emptyAs===o.v));
        if(known){const base=u0-old.reduce((s,o)=>s+(o.p||0),0)-(fr?fr.p||0:0); document.querySelectorAll("#picked .pick .nm")[i].click(); await clickSome(r,r.i(0,2)); for(let t=0;t<12;t++){const miss=sheet.groups.find(g=>G[g].req&&!sheet.sel[g].size); if(!miss)break; r.p([...document.querySelector(`#optGroups .og[data-g="${miss}"]`).querySelectorAll(".chip")]).click();}
          const [u,n]=await finishOpt(r,base,old,fr?fr.p||0:0); food+=u*n-u0*q0;}}}
    return food;
  }
  async function editOrder({seed,tag,day,who,kind,card,viaLed}){const r=mk(seed);
    const isT=day===today(); let o;
    if(viaLed){ await openLedFor(viaLed); const row=[...document.querySelectorAll("#ledBody .ledhist .h")]; o=((ledOrd.get(viaLed)||{}).list||[]).find(x=>x.memo===tag); if(!o)throw new Error("내역에 주문 없음"); ledEditOrder(ledAcc(viaLed),o);}
    else if(isT&&(r()<.6||orders.some(x=>x.memo===tag&&(x.card||x.cash)))){o=await wait(()=>orders.find(x=>x.memo===tag),1500); if(!o)throw new Error("오늘 주문에 없음 "+tag); editBtn(o).click();}
    else {await openDay(day); await wait(()=>rowOf(tag),1500); o=(isT?orders:sumOrders).find(x=>x.memo===tag); const w=rowOf(tag); if(!w)throw new Error("요약에 줄 없음 "+tag); const b=btn(w,/^고치기$/); if(!b)throw new Error("고치기 버튼 없음"); b.click();}
    if(!editing)throw new Error("고치기 안 열림: "+q("toast").textContent);
    const loaded=draft.items.reduce((s,i)=>s+i.unit*i.qty,0), was=(o.items||[]).reduce((s,i)=>s+i.unit*i.qty,0); const wrong=loaded!==was?{loaded,was,items:o.items,d:draft.items.map(i=>({n:i.name,u:i.unit,q:i.qty}))}:null;
    if(who)pickBy(who); if(kind)document.querySelector(`[data-kind="${kind}"]`).click(); if(card!=null&&card!==draft.card)q("cardChip").click();
    const food=await changeItems(r); const line=q("ledLine").hidden?"":q("ledLine").textContent; const toast=await submitForm(); closeSummary(); if(!q("ledOverlay").hidden)closeLed(); return {food,wrong,line,toast};}
  async function cancel({tag,day}){ const isT=day===today();
    if(day>today()){openResList(); const o=await wait(()=>resOrders.find(x=>x.memo===tag),1500); if(!o)throw new Error("예약 목록에 없음"); const c=()=>[...document.querySelectorAll("#resListBody .rcard")].find(x=>new RegExp(tag).test(x.textContent)); btn(c(),/예약 취소/).click(); await S(0); btn(c(),/한 번 더/).click(); await wait(()=>!busy.size); q("resListClose").click(); return q("toast").textContent;}
    await openDay(day); await wait(()=>rowOf(tag),1500); if(!rowOf(tag))throw new Error("취소할 줄 없음 "+tag); btn(rowOf(tag),/주문 취소/).click(); await S(0); btn(rowOf(tag),/한 번 더/).click(); await S(0); await wait(()=>!busy.size); await S(0); const t=q("toast").textContent; closeSummary(); return t;}
  const payPick=(pay,who)=>{ if(pay==="장부"){const nm=who.name; type(q("resPay"),nm); const b=[...q("resPayList").querySelectorAll("button")].find(b=>b.firstChild.textContent===nm&&[...payChoices()].some(c=>c.t===nm&&c.v.startsWith("장부|"+who.org))); if(!b)throw new Error("결제 목록에 없음 "+nm); setPay("장부|"+who.org+"|"+who.name);} else setPay(pay); };
  async function resAdd({seed,tag,day,due,pay,who,kind}){const r=mk(seed); q("resBtn").click(); if(!resMode)throw new Error("예약 창 안 열림"); q("resDate").value=day; q("resTime").value=due; payPick(pay,who); const food=await fill(r,r.i(1,3)); document.querySelector(`[data-kind="${kind}"]`).click(); q("memo").value=tag; const toast=await submitForm(); if(resMode)throw new Error("예약 저장 안 됨 "+q("formMsg").textContent); return {food,total:food+feeOf(kind,food),at:savedAt(tag),toast};}
  async function resEdit({seed,tag,day,nday,due,pay,who,kind}){const r=mk(seed); const o=await wait(()=>resOrders.find(x=>x.memo===tag)||orders.find(x=>x.memo===tag),1500); if(!o)throw new Error("예약 없음 "+tag); openRes(o); if(!resMode)throw new Error("예약 고치기 안 열림"); const loaded=draft.items.reduce((s,i)=>s+i.unit*i.qty,0), was=o.items.reduce((s,i)=>s+i.unit*i.qty,0); const wrong=loaded!==was?{loaded,was}:null;
    if(nday)q("resDate").value=nday; if(due)q("resTime").value=due; if(pay)payPick(pay,who); if(kind)document.querySelector(`[data-kind="${kind}"]`).click(); const food=await changeItems(r); await submitForm(); if(resMode)throw new Error("예약 저장 안 됨 "+q("formMsg").textContent); return {food,wrong};}
  async function openLedFor(k){openLed(); const a=ledAcc(k); if(!a)throw new Error("장부 없음 "+k); const b=[...document.querySelectorAll("#ledBody .ledrow")].find(b=>b.querySelector(".n").textContent===a.name); b.click(); await wait(()=>ledCalc(ledAcc(k))); renderLed();}
  async function deposit({k,amt,mon,memo}){await openLedFor(k); type(q("ledPayAmt"),String(amt)); if(mon&&q("ledPayMon")){q("ledPayMon").value=mon; if(q("ledPayMon").value!==mon)throw new Error("달 없음 "+mon);} q("ledPayMemo").value=memo; btn(q("ledBody"),/^입금 적기$/).click(); await S(0); closeLed(); const p=led.pays.find(p=>p.memo===memo); return p||null;}
  async function depEdit({id,k,amt,mon}){await openLedFor(k); const p=led.pays.find(p=>p.id===id); if(!p)throw new Error("입금 없음"); const row=[...document.querySelectorAll("#ledBody .ledhist .h")].find(r=>r.textContent.includes(p.memo)); btn(row,/고치기/).click(); type(q("ledPayEdAmt"),String(amt)); if(mon&&q("ledPayEdMon")){q("ledPayEdMon").value=mon; q("ledPayEdMon").onchange();} btn(q("ledPayEdit"),/고친 내용 저장/).click(); await S(0); closeLed();}
  async function depDel({id,k}){await openLedFor(k); const p=led.pays.find(p=>p.id===id); if(!p)throw new Error("입금 없음"); const row=[...document.querySelectorAll("#ledBody .ledhist .h")].find(r=>r.textContent.includes(p.memo)); btn(row,/✕/).click(); await S(0); closeLed();}
  async function startAcc({who,amt,sign}){openLed(); const s=q("ledSearch"); type(s,who.name); const b=await wait(()=>[...document.querySelectorAll("#ledBody .chips .chip")].find(x=>x.textContent===((who.org&&who.org!=="기타"?who.org+" ":"")+who.name)||(who.org==="개인"&&/일반인\(개인\)으로/.test(x.textContent))),500); if(!b)throw new Error("장부 시작 단추 없음 "+who.name); b.click(); const ab=[...document.querySelectorAll("#ledBody [data-sg]")].find(x=>+x.dataset.sg===sign); ab.click(); type(q("ledStartAmt"),String(amt)); btn(q("ledBody"),/^시작하기$/).click(); await S(0); closeLed(); const a=ledAcc(who.org+"|"+who.name); return a&&a.startAt;}
  async function fixAcc({k,amt,sign}){await openLedFor(k); const d=[...document.querySelectorAll("#ledBody details")].pop(); d.open=true; [...d.querySelectorAll("[data-sg]")].find(x=>+x.dataset.sg===sign).click(); type(q("ledFixAmt"),String(amt)); btn(d,/이 금액으로 맞추기/).click(); await S(0); closeLed(); return ledAcc(k).startAt;}
  async function appOrder({tag,src,no,items,fee,total,kind}){await addAppOrder({src,no,kind,addr:"",phone:"",memo:tag,due:"",items,fee,total,menuSum:0,cnt:0,warn:[],check:"",raw:""});}
  const won2n=s=>{const m=String(s).replace(/−/g,"-").match(/(-)?\s*([\d,]+)원/); return m?(m[1]?-1:1)*Number(m[2].replace(/,/g,"")):null;};
  // 화면 숫자 읽기
  async function readAll({days,months,ms}){const out={led:{},cal:{},day:{},rank:{}};
    openLed(); await wait(()=>led.acc.every(a=>ledCalc(a)),8000); renderLed();
    out.cpDay=led.cpDay; out.today=today(); out.offn=window.__off;
    out.owe=(document.querySelector("#ledBody > .s")||{}).textContent;
    led.acc.forEach(a=>{const c=ledCalc(a); const rows=[...document.querySelectorAll("#ledBody .ledrow")].filter(b=>b.querySelector(".n").textContent===a.name); out.led[a.k]={startAt:a.startAt,start:a.start,shown:rows.map(r=>r.querySelector(".b").textContent),bal:c&&c.bal,mon:c&&c.months?Object.fromEntries(c.months.map(m=>[m.m,m.left])):null,fut:c&&c.fut.map(o=>o.memo).sort(),n:c&&c.ev.length,last:c&&c.ev.length?c.ev[c.ev.length-1].after:null,pays:led.pays.filter(p=>p.k===a.k).map(p=>[p.id,p.amt,p.mon||""])};});
    closeLed();
    for(const m of months){ if(q("sumOverlay").hidden)q("sumBtn").click(); openCal(m); await wait(()=>calOrders); await S(ms); out.cal[m]={t:q("calSum").textContent,d:[...document.querySelectorAll("#calGrid .cd")].map(b=>b.getAttribute("aria-label"))};}
    for(const d of days){await openDay(d); if(d!==today())await S(ms); out.day[d]={top:[...document.querySelectorAll("#sumTop > div")].map(x=>x.textContent).join("\n"),dept:q("deptWrap").hidden?"":q("deptSum").innerText};
      out.day[d].rows=[...document.querySelectorAll("#sumRows .sumrow.hasled:not(.payrow)")].map(r=>{const o=r.querySelector(".led .o"), n=r.querySelector(".led .n"); return [((r.textContent.match(/메모: (T\d+끝)/)||[])[1]),won2n(o.textContent),won2n(n.textContent),won2n(r.querySelector(".amt").textContent)];});}
    for(const p of ["w0","w1","m0","m1"]){openRank(p); await wait(()=>rankOrders); await S(ms); if(!rankAll&&!q("rankMore").hidden)q("rankMore").click(); out.rank[p]={r:rankRange,big:document.querySelector("#rankSum .big").textContent,amt:[...document.querySelectorAll("#rankList .rkrow")].map(x=>[x.querySelector(".nm").textContent,+x.querySelector(".ct").textContent.replace(/\D/g,""),+x.querySelector(".am").textContent.replace(/\D/g,"")])};}
    closeSummary(); return out;}
  const price=({seed})=>{const r=mk(seed); const n=r.p(MENU.flatMap(c=>c.items.map(x=>x[0]))), p=r.i(20,120)*100; if(r()<.6)return meSave(c=>meSetPrice(c,n,p),'값').then(()=>1); const k=r.p(Object.keys(ME_BASE.o)), j=k.indexOf('|'), g=k.slice(0,j), v=k.slice(j+1), pp=r.i(1,30)*100; return meSave(c=>{let e=c.opts.find(x=>x.g===g&&x.v===v); if(!e){e={g,v}; c.opts.push(e);} meOld(e,meOptP(c,e,ME_BASE.o[k]),pp); e.p=pp; e.b=ME_BASE.o[k];},'옵션값').then(()=>1);};
  return {price,S,wait,mk,addOrder,addMissing,editOrder,cancel,resAdd,resEdit,deposit,depEdit,depDel,startAcc,fixAcc,appOrder,readAll,openDay,
    shift:v=>{window.__setOff(v); window.__ticks.forEach(f=>{try{f();}catch(e){console.error(e);}});}, flush:()=>window.__fs.waitForPendingWrites()};
})();
