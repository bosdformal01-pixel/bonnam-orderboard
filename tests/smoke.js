// 주문판 기본 시험 (안정성 2026-11-04): 세 화면이 오류 없이 열리는지, 인터넷이 끊겨도 주문 넣기가 멈추지 않는지 봐요.
//   node tests/smoke.js
// 저장소(Firebase)는 가짜를 써요. 실제 주문은 건드리지 않아요.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.argv[2]||path.join(__dirname,'..'), PORT=+(process.env.PORT||8780);
const srv=http.createServer((q,s)=>{let p=path.join(ROOT,q.url.split('?')[0].split('#')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.statusCode=404;s.end();return;}s.end(d);});}).listen(PORT);
const fails=[]; const ok=(c,m)=>{console.log((c?"성공 ":"실패 ")+m); if(!c)fails.push(m);};
(async()=>{
  const b=await chromium.launch();
  for(const m of ["counter","salad","sandwich"]){
    const pg=await b.newPage({viewport:{width:1100,height:800}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(/gstatic|googleapis|firebaseapp/,r=>r.abort());
    await pg.goto(`http://localhost:${PORT}/index.html#${m}`); await pg.waitForTimeout(800);
    ok(!errs.length, `#${m} 화면 열기`+(errs.length?" — "+errs.join(" | "):""));
    if(m!=="counter"){
      // 태블릿 카드 (2026-12-23): 주문 메뉴 전체가 우리 바 칸(위) → 옆 바 칸 순서로, 바 색으로 나뉘어 보여요
      const tk=await pg.evaluate(st=>{
        const it=(menu,options)=>scanItem({menu,qty:1,options:options||[]}).item, sal=MENU.find(c=>c.cat==="샐러드").items[0][0], san=MENU.find(c=>c.cat==="샌드위치").items[0][0];
        const drink=MENU.find(c=>c.cat==="커피").items[0][0], set=MENU.find(c=>c.cat==="세트 (반반)").items[0][0];
        const mk=(id,items,more)=>Object.assign({id,day:today(),createdAt:Date.now(),no:1,org:"동구청",dept:"총무과",kind:"포장",items,total:1,done:{}},more);
        orders=[mk("all",[it(san),it(drink),it(sal),it(set)]),mk("sal",[it(sal)]),mk("san",[it(san)]),mk("dr",[it(drink)]),mk("free",[{name:"직접 쓴 메뉴",qty:2,unit:1000,st:"both",opts:[],note:"따로"}])];
        renderStation(st); const cards=[...document.querySelectorAll("#board .ticket")];
        const parts=c=>[...c.querySelectorAll(".part")].map(p=>(p.classList.contains("salad")?"샐":"샌")+(p.classList.contains("mine")?"*":"")).join(" ");
        const by=n=>cards[n], count=(c,n)=>c.innerText.split(n).length-1;
        const all=by(0), col=[...all.querySelectorAll(".ph")].map(h=>getComputedStyle(h).backgroundColor);
        const setIt=orders[0].items[3];
        return {n:cards.length,parts:cards.map(parts),names:[sal,san,drink,set].map(n=>count(all,n)),sal,san,drink,set,twoCol:col.length===2&&col[0]!==col[1],
          free:[cards[cards.length-1].innerText.split("직접 쓴 메뉴").length-1,cards[cards.length-1].innerText.split("따로").length-1],setHalf:[/샐러드 반쪽/.test(all.innerText),/샌드위치 반쪽/.test(all.innerText)]};
      },m);
      ok(tk.names.every(n=>n>0)&&tk.setHalf.every(Boolean)&&tk.twoCol&&tk.parts[0]===(m==="salad"?"샐* 샌":"샌* 샐"),`#${m}: 카드에 주문 메뉴 전체, 샐러드·샌드위치 칸 색 다름 (`+JSON.stringify(tk)+")");
      ok(m==="salad"?tk.parts.join("|")==="샐* 샌|샐*|샌|샐* 샌":tk.parts.join("|")==="샌* 샐|샌*|샌*|샌* 샐",`#${m}: 뜨는 주문은 예전 그대로 (${tk.parts.join(" | ")})`);
      ok(tk.free.join()==="1,1",`#${m}: 두 곳 다 만드는 직접 쓴 메뉴·요청은 한 번만`);
    }
    if(m==="counter"){
      // 메뉴·가격 고치기 (2026-12-23): 가짜 저장소로 가격 비움 → 새 가격 → 새 메뉴 → 빼기까지
      const me=await pg.evaluate(async()=>{
        const out={}, clone=x=>JSON.parse(JSON.stringify(x)); let doc=null;
        const ref={onSnapshot:()=>()=>{}}; ref.firestore={runTransaction:async f=>f({get:async()=>({exists:!!doc,data:()=>clone(doc)}),set:(r,v)=>{doc=clone(v);}})}; meRef=ref;
        const find=(sel,t)=>[...document.querySelectorAll(sel)].find(e=>e.textContent.includes(t)), wait=()=>new Promise(r=>setTimeout(r,30));
        const row=t=>[...document.querySelectorAll("#meBody .merow")].find(r=>r.querySelector("b").textContent===t);
        const put=async(t,v)=>{const r=row(t), i=r.querySelector("input"); i.value=v; i.dispatchEvent(new Event("input")); const b=r.querySelector(".linkbtn.strong"); b.click(); await wait(); const b2=row(t)&&row(t).querySelector(".linkbtn.sure"); if(b2){out.sure=(out.sure||0)+1; b2.click(); await wait();}};
        const open=n=>{const m=MENU_IDX[n]; openOpt({name:n,base:m.base,st:m.st,groups:m.groups},null);}, chip=t=>[...document.querySelectorAll("#optGroups .chip")].find(b=>b.firstChild.textContent===t);
        // 1) 처음엔 옵션 가격이 비어 있고, 고르면 가격 칸이 저절로 열려요. 미리 눌린 옵션과 메뉴 가격은 그대로
        open("햄에그샌드위치"); out.pre=[...document.querySelectorAll('#optGroups .chip[aria-pressed="true"]')].map(b=>b.textContent); chip("치즈 1장 추가").click();
        out.blank=[unitPrice(),!$("povBox").hidden,chip("치즈 1장 추가").textContent];
        const pi=$("povBox").querySelector("input"); pi.value="700"; pi.oninput(); out.pov=unitPrice(); $("optClose").click();
        // 전 가격으로 받은 주문을 고치기로 열면 그때 가격 그대로
        const old={name:"햄에그샌드위치",qty:1,st:"sandwich",unit:6700,opts:[{gid:"bmSandTop",g:"토핑 더하기",v:"치즈 1장 추가",p:700}],note:""};
        const re=()=>{resetForm(); draft.items=[rebuildItem(clone(old))]; openOpt({name:old.name,base:draft.items[0].base,st:"sandwich",groups:draft.items[0].groups},0); const u=unitPrice(); commitItem(); const r=[u,draft.items[0].unit]; resetForm(); return r;};
        out.old1=re();
        // 2) 옵션 새 가격
        $("meBtn").click(); find("#meBody .metabs .chip","옵션 가격").click(); $("meSearch").value="치즈 1장"; $("meSearch").dispatchEvent(new Event("input"));
        const n0=meBlankN(); await put("치즈 1장 추가","800"); out.left=n0-meBlankN(); out.opt=G.bmSandTop.o.find(o=>o[0]==="치즈 1장 추가")[1]; out.keepOther=G.bmTender.o.find(o=>o[0]==="치즈 1장 추가").length;
        out.old2=re();
        // 3) 메뉴 가격: 0 하나 빠뜨리면 한 번 더 물어봄, 2인세트 차액도 같이
        find("#meBody .metabs .chip","메뉴").click(); $("meSearch").value="햄에그"; $("meSearch").dispatchEvent(new Event("input"));
        await put("햄에그샌드위치","650"); out.s1=MENU_IDX["햄에그샌드위치"].base; await put("햄에그샌드위치","6500"); out.price=MENU_IDX["햄에그샌드위치"].base;
        out.half=[G.halfSand.o[0],G.halfSand.o.find(o=>o[0]==="바질아보카도 샌드위치")[1]]; out.old3=re();
        // 4) 새 메뉴 → 찾기·배달앱 이름·샐러드바 음료·이름 겹침
        meQ=""; $("meNewBtn") ? $("meNewBtn").click() : 0; const cat=find(".menew .chip","주스·음료"); cat.click(); $("meNewName").value="시험바나나주스"; $("meNewName").oninput(); $("meNewPrice").value="4500"; $("meNewPrice").oninput(); find(".menew .submit","이 메뉴 넣기").click(); await wait();
        $("menuSearch").value="ㅅㅎㅂㄴㄴ"; renderMenu(); out.found=$("menuGrid").textContent; out.app=appMenuName("시험 바나나주스"); out.drink=DRINK_SET.has("시험바나나주스"); $("menuSearch").value="";
        out.dup=await meSave(c=>{if(c.add.some(a=>norm(a.n)==="시험바나나주스"))throw new Error("dup");},"겹침");
        // 5) 빼기 → 목록엔 없고 이름은 앎 → 다시 넣기
        renderMe(); $("meSearch").value="시험바나나"; $("meSearch").dispatchEvent(new Event("input")); row("시험바나나주스").querySelector(".danger").click(); await wait(); row("시험바나나주스").querySelector(".sure").click(); await wait();
        out.off=[menuMatches("시험바나나").length,!!MENU_IDX["시험바나나주스"]]; [...document.querySelectorAll("#meBody details .linkbtn")].find(b=>b.textContent==="다시 넣기").click(); await wait(); out.on=menuMatches("시험바나나").length;
        // 6) 전 가격으로 모두 되돌리기 (새로 넣은 800원은 그대로)
        find("#meBody .metabs .chip","옵션 가격").click(); $("meUseOld").click(); $("meUseOld").click(); await wait(); out.back=[ME_BLANK.size,G.bmTender.o.find(o=>o[0]==="치즈 1장 추가")[1],G.bmSandTop.o.find(o=>o[0]==="치즈 1장 추가")[1]];
        // 7) 새로고침해도 (이 기기에 남긴 목록) 같은 값, 처음 메뉴 파일 가격이 나중에 바뀌면 파일 가격
        out.cache=JSON.parse(localStorage.getItem("bn_menu")).useOld; const c2=clone(doc); c2.ch[0].b=5000; meApply(meNorm(c2)); out.code=MENU_IDX["햄에그샌드위치"].base;
        out.log=doc.log.length; mePend.clear(); closeMe(); localStorage.removeItem("bn_menu"); meRef=null; meApply(meNorm({useOld:1})); out.same=G.bmSandTop.o.find(o=>o[0]==="치즈 1장 추가")[1]; resetForm(); return out;
      });
      ok(me.pre.join()==="통밀식빵,기본 뚱샌드"&&me.blank[0]===6000&&me.blank[1]&&/가격 없음/.test(me.blank[2])&&me.pov===6700,"옵션 가격 비움: 0원 계산, 가격 칸 저절로 열림, 미리 눌린 옵션 그대로 ("+JSON.stringify(me)+")");
      ok([me.old1,me.old2,me.old3].every(x=>x[0]===6700&&x[1]===6700),"전 가격으로 받은 주문은 고쳐도 그때 가격 그대로");
      ok(me.left===1&&me.opt===800&&me.keepOther===1&&me.sure===2&&me.price===6500&&me.half[0][0]==="햄에그 샌드위치"&&!me.half[0][1]&&me.half[1]===1500,"옵션·메뉴 새 가격, 반값 아래는 한 번 더 확인, 2인세트 차액");
      ok(/시험바나나주스/.test(me.found)&&me.app==="시험바나나주스"&&me.drink&&me.dup===false&&me.off.join()==="0,true"&&me.on===1,"새 메뉴 넣기·빼기·다시 넣기");
      ok(me.back.join()==="0,500,800"&&me.cache===1&&me.code===6000&&me.same===700,"빈 옵션 전 가격으로 되돌리기");
      ok(await pg.evaluate(()=>!!document.getElementById("orderForm")&&!!document.getElementById("bkBtn")&&MENU.length>0),"카운터: 주문 칸·메뉴·백업 버튼 있음");
      // 저장소가 대답하지 않을 때(인터넷 끊김) 주문 넣기가 3초 안에 끝나는지
      const r=await pg.evaluate(async()=>{
        col={add:()=>new Promise(()=>{}),doc:()=>({update:()=>new Promise(()=>{})}),where:()=>({onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        pickDept(GUEST); draft.items.push({name:MENU[0].items[0][0],unit:MENU[0].items[0][1]||1000,qty:1,opts:[],st:"sandwich",note:""}); draft.kindSet=true;
        const t=Date.now(); $("orderForm").requestSubmit();
        for(let i=0;i<40&&$("submitBtn").disabled!==false||i<2;i++)await new Promise(r=>setTimeout(r,100));
        return {ms:Date.now()-t,toast:$("toast").textContent,enabled:!$("submitBtn").disabled};
      });
      ok(r.enabled&&r.ms<4000&&/이 컴퓨터에 먼저 저장/.test(r.toast),"끊김: 주문 넣기가 멈추지 않음 ("+r.ms+"ms, '"+r.toast+"')");
      // 예약 주문 결제 (2026-11-09): 장부/카드/현금을 꼭 고르고, 장부면 고른 과로 저장돼 외상 잔액에 잡혀요
      const rv=await pg.evaluate(async()=>{
        const got=[]; col={add:async b=>{got.push(b);return {id:"t"};},doc:()=>({update:async()=>{}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        const fill=()=>{$("resDate").value=daysAgo(-2); $("resTime").value="12:00"; draft.items.push({name:MENU[0].items[0][0],unit:5000,qty:3,opts:[],st:"sandwich",note:""}); draft.kindSet=true;};
        openRes(); fill(); await saveRes(); const noPay=$("formMsg").textContent;
        const vs=payChoices().map(c=>c.v), hasAll=vs.includes("현금")&&vs.includes("카드")&&vs.includes("장부|동구청|총무과");
        // 초성 'ㅊㅁ' 를 치면 총무과가 나와요
        $("resPay").value="ㅊㅁ"; $("resPay").dispatchEvent(new Event("input"));
        const hit=[...$("resPayList").querySelectorAll("button")].find(b=>b.firstChild.textContent==="총무과"); if(hit)hit.click();
        await saveRes(); const bk=got[0]||{};
        openRes(); fill(); setPay("현금"); $("resWho").value="OO웨딩홀"; await saveRes(); const cs=got[1]||{};
        return {noPay,hasAll,bk:[bk.org,bk.dept,bk.pay,ledCounts(bk)],cs:[cs.dept,cs.pay,ledCounts(cs)],n:got.length};
      });
      ok(/결제를 골라/.test(rv.noPay)&&rv.hasAll,"예약: 결제 칸에 현금·카드·장부(과)가 다 있고, 안 고르면 저장 안 됨, 초성으로 찾기");
      ok(rv.n===2&&rv.bk.join()==="동구청,총무과,장부,true"&&rv.cs.join()==="OO웨딩홀,현금,false","예약: 장부는 과 잔액에, 현금은 장부 밖 ("+JSON.stringify(rv)+")");
      // ＋ 빠진 주문 넣기 (2026-12-16): 마감 요약에서 지난 날을 골라 그날 주문으로 넣어요 (나간 주문, 태블릿엔 안 떠요)
      const ma=await pg.evaluate(async()=>{
        const got=[]; col={add:async b=>{got.push(b);return {id:"m"+got.length};},doc:()=>({update:async()=>{}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        const day=daysAgo(2); resetForm(); draft.items.push({name:"반쯤 받던 주문",unit:1000,qty:1,opts:[],st:"sandwich",note:""}); renderPicked();
        $("sumOverlay").hidden=false; setSumDay(day); sumLoading=false; sumOrders=[{id:"p1",day,no:5,createdAt:dayMs(day)+9*3600e3,org:"동구청",dept:"총무과",items:[],total:8000,out:true}]; renderSummary();
        const btn=[...document.querySelectorAll("#sumTop button")].find(b=>/빠진 주문 넣기/.test(b.textContent)); if(!btn)return {err:"버튼 없음"};
        btn.click(); await new Promise(r=>setTimeout(r,50));
        const title=$("fTitle").textContent, lbl=$("editLbl").textContent, closed=$("sumOverlay").hidden, empty=!draft.items.length;
        pickDept(allDepts().find(d=>d.name==="총무과")); draft.items.push({name:MENU[0].items[0][0],unit:7000,qty:1,opts:[],st:"sandwich",note:""}); draft.kindSet=true; $("due").value="13:20";
        $("orderForm").requestSubmit(); for(let i=0;i<30&&!got.length;i++)await new Promise(r=>setTimeout(r,100)); await new Promise(r=>setTimeout(r,100));
        const b=got[0]||{}, t=new Date(b.createdAt||0);
        const r={title,lbl,closed,empty,day:b.day===day,no:b.no,out:b.out,done:b.done&&b.done.salad&&b.done.sandwich,late:b.late,at:t.getHours()+":"+t.getMinutes(),led:ledCounts(b),
          back:!$("sumOverlay").hidden&&sumDay===day,restored:draft.items.length===1&&draft.items[0].name==="반쯤 받던 주문",form:$("fTitle").textContent,bar:$("editBar").hidden,toast:$("toast").textContent};
        closeSummary(); resetForm(); return r;
      });
      ok(!ma.err&&/빠진 주문 넣기/.test(ma.title)&&/빠진 주문/.test(ma.lbl)&&ma.closed&&ma.empty,"빠진 주문: 마감 요약 버튼 → 그날 빠진 주문 넣는 칸 ("+JSON.stringify(ma)+")");
      ok(ma.day&&ma.no===6&&ma.out&&ma.done&&ma.late&&ma.at==="13:20"&&ma.led,"빠진 주문: 그날 날짜·시간·다음 번호로, 나간 주문으로, 장부(외상 잔액)에 들어가게 저장");
      ok(ma.back&&ma.restored&&ma.form==="새 주문 받기"&&ma.bar&&/빠진 주문을 넣었어요/.test(ma.toast),"빠진 주문: 넣으면 그날 마감 요약으로 돌아가고, 받던 주문은 다시 불러옴");
      // 마감 요약 주문 취소 (2026-12-16): 지난 날 주문도 두 번 눌러 지워요
      const mc=await pg.evaluate(async()=>{
        const dels=[]; col={add:async()=>({id:"x"}),doc:id=>({update:async()=>{},delete:async()=>{dels.push(id); sumOrders=sumOrders.filter(o=>o.id!==id); renderSummary();}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        const day=daysAgo(1); $("sumOverlay").hidden=false; setSumDay(day); sumLoading=false;
        sumOrders=[{id:"c1",day,no:1,createdAt:dayMs(day)+10*3600e3,org:"동구청",dept:"관광과",items:[{name:"햄에그샌드위치",qty:1,st:"sandwich",unit:6000,opts:[]}],total:6000,out:true,outAt:dayMs(day)+11*3600e3,logged:true}]; renderSummary();
        const btn=()=>[...document.querySelectorAll("#sumRows button")].find(b=>/주문 취소|정말 지울까요/.test(b.textContent));
        if(!btn())return {err:"버튼 없음"};
        btn().click(); await new Promise(r=>setTimeout(r,50)); const one=dels.length, ask=btn()&&btn().textContent;
        btn().click(); for(let i=0;i<20&&!dels.length;i++)await new Promise(r=>setTimeout(r,50)); await new Promise(r=>setTimeout(r,50));
        const r={one,ask,dels,left:sumOrders.length,toast:$("toast").textContent}; closeSummary(); return r;
      });
      ok(!mc.err&&mc.one===0&&/한 번 더/.test(mc.ask)&&mc.dels.join()==="c1"&&mc.left===0&&/주문을 취소했어요/.test(mc.toast)&&/장부에서도/.test(mc.toast),"마감 요약: 지난 날 주문도 두 번 눌러 취소 ("+JSON.stringify(mc)+")");
      // 마감 요약 영수증 (2026-12-23): 지난 날 주문도 그날 날짜·번호·메뉴로 영수증을 뽑아요
      const mp=await pg.evaluate(async()=>{
        const ups=[], sent=[], keep=[serPort,portWrite]; col={add:async()=>({id:"x"}),doc:id=>({update:async u=>{ups.push([id,Object.keys(u).join()]);},delete:async()=>{}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        const day=daysAgo(9), base={day,org:"학교",dept:"울산생활과학고등학교",kind:"배달",out:true,items:[{name:"햄에그샌드위치",qty:3,st:"sandwich",unit:6000,opts:[]}],total:18000};
        $("sumOverlay").hidden=false; setSumDay(day); sumLoading=false;
        sumOrders=[{...base,id:"s1",no:7,createdAt:dayMs(day)+10*3600e3,outAt:dayMs(day)+11*3600e3,due:"11:00"},{...base,id:"s2",no:8,createdAt:dayMs(day)-86400e3,resAt:dayMs(day)-86400e3,reserved:true,due:"12:30",outAt:dayMs(day)+15*3600e3},{...base,id:"s3",no:0,org:"",createdAt:dayMs(day)-3*86400e3,reserved:true,card:true,pay:"카드",due:"12:00",outAt:dayMs(day)+15*3600e3}]; renderSummary();
        const bs=[...document.querySelectorAll("#sumRows .sumprint")]; if(bs.length!==3)return {err:"버튼 "+bs.length+"개"};
        serPort={}; portWrite=async(p,b)=>{sent.push(new TextDecoder("euc-kr").decode(b));};
        const nb=document.querySelector("#sumRows .sumnb"), fold=!!nb&&!nb.open&&/카드·현금 주문 1건/.test(nb.textContent)&&nb.contains(bs[2])&&nb.querySelectorAll("button").length===1;
        bs.forEach(b=>b.click()); for(let i=0;i<100&&ups.length<3;i++)await new Promise(r=>setTimeout(r,50));
        [serPort,portWrite]=keep; const ymd=day.replace(/-/g,"");
        const r={n:sent.length,ups,fold,card:sent[2]&&sent[2].includes(day+" 12:00:00")&&/결제 +카드/.test(sent[2]),call:sent[0]&&sent[0].includes(ymd+"-00-0007")&&sent[0].includes(day+" 10:00:00")&&/햄에그샌드위치/.test(sent[0])&&/18,000/.test(sent[0])&&/울산생활과학고등학교/.test(sent[0].replace(/[^가-힣]/g,"")),
          res:sent[1]&&sent[1].includes(ymd+"-00-0008")&&sent[1].includes(day+" 12:30:00")&&slipAt({reserved:true,day,due:"09:20"})===dayMs(day)+(9*60+20)*60000};
        pq.log=[]; closeSummary(); return r;
      });
      ok(!mp.err&&mp.n===3&&mp.fold&&mp.card&&mp.call&&mp.res&&mp.ups.map(u=>u.join(":")).join()==="s1:printedAt,s2:printedAt,s3:printedAt","마감 요약: 지난 날 주문 영수증을 그날 날짜로 뽑기, 예약·카드 주문도 ("+JSON.stringify(mp)+")");
      // 전화번호 칸 (2026-11-11): 4개면 뒷자리 그대로, 7개면 앞에 052, 8개면 앞에 010 붙여 전체 번호로
      const pf=await pg.evaluate(async()=>{
        const cases=[["1234","1234"],["12345678","010-1234-5678"],["1234-5678","010-1234-5678"],["01012345678","010-1234-5678"],["010-1234-5678","010-1234-5678"],["1234567","052-123-4567"],["234-5678","052-234-5678"],["0522345678","052-234-5678"],["052-123-4567","052-123-4567"],["",""]];
        const bad=cases.filter(([i,o])=>phoneFull(i)!==o).map(([i,o])=>i+"→"+phoneFull(i)+"(원래 "+o+")");
        if(typeof resMode!=="undefined"&&resMode)closeRes&&closeRes();
        const got=[]; col={add:async b=>{got.push(b);return {id:"p"};},doc:()=>({update:async()=>{}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        const save=async v=>{resetForm(); pickDept(GUEST); draft.items.push({name:MENU[0].items[0][0],unit:5000,qty:1,opts:[],st:"sandwich",note:""}); setKind("배달"); draft.kindSet=true; $("phone4").value=v; $("orderForm").requestSubmit(); for(let i=0;i<30&&got.length<want;i++)await new Promise(r=>setTimeout(r,100));};
        let want=1; await save("98765432"); want=2; await save("4321");
        return {bad,a:got[0]&&[got[0].phone,got[0].phone4],b:got[1]&&[got[1].phone,got[1].phone4]};
      });
      ok(!pf.bad.length&&pf.a&&pf.a.join()==="010-9876-5432,5432"&&pf.b&&pf.b.join()===",4321","전화번호: 8자리면 010 붙여 저장, 4자리면 뒷자리만 ("+JSON.stringify(pf)+")");
      // 전표에 요청사항 안 찍기 (2026-11-13): 주문 메모·메뉴별 요청은 화면에만
      const sl=await pg.evaluate(()=>{
        const o={id:"s",day:today(),createdAt:Date.now(),no:7,org:"동구청",dept:"총무과",kind:"배달",due:"12:00",memo:"수저 10개 메모시험",items:[{name:MENU[0].items[0][0],qty:1,unit:5000,st:"sandwich",opts:[],note:"소스 따로 노트시험"}],total:5000,fee:0,done:{}};
        const t=escText(slipBytes(o)), h=slipNode(o).textContent;
        return {bytes:/메모시험|노트시험|요청/.test(t), html:/메모시험|노트시험|요청/.test(h), name:t.includes(MENU[0].items[0][0])};
      });
      ok(!sl.bytes&&!sl.html&&sl.name,"전표: 요청사항(주문 메모·메뉴별 요청)은 안 찍고 메뉴는 찍음 ("+JSON.stringify(sl)+")");
      // 메뉴 총 개수 (2026-12-04): 주문 칸 합계 줄과 카운터 카드에 "총 N개"
      const qc=await pg.evaluate(()=>{
        resetForm(); const nm=MENU[0].items[0][0], nm2=MENU[0].items[1][0];
        draft.items.push({name:nm,unit:5000,qty:9,opts:[],st:"sandwich",note:""},{name:nm2,unit:5000,qty:4,opts:[],st:"sandwich",note:""}); renderPicked();
        const tv=$("totalVal").textContent;
        const o={id:"q",day:today(),createdAt:Date.now(),no:8,org:"동구청",dept:"총무과",kind:"포장",due:"12:00",items:[{name:nm,qty:9,unit:5000,st:"sandwich",opts:[]},{name:nm2,qty:4,unit:5000,st:"sandwich",opts:[]}],total:65000,fee:0,done:{}};
        const one={...o,items:[{name:nm,qty:1,unit:5000,st:"sandwich",opts:[]}]};
        const r=makingRow(o).textContent, r1=makingRow(one).textContent, rd=readyCard(o).textContent, ou=outRow(o).textContent;
        resetForm(); return {tv,many:r.includes("(총 13개)")&&rd.includes("(총 13개)")&&ou.includes("(총 13개)"),one:!r1.includes("총 1개")};
      });
      ok(/^총 13개 · 65,000원$/.test(qc.tv)&&qc.many&&qc.one,"메뉴 총 개수: 합계 줄과 카운터 카드에 '총 N개' ("+JSON.stringify(qc)+")");
      // 2인세트 반반 샌드위치 (2026-12-11): 가게 샌드위치 전부, 고른 샌드위치 옵션이 붙고 샌드위치바에만 보여요
      const hs=await pg.evaluate(()=>{
        resetForm(); const sw=MENU.find(c=>c.cat==="샌드위치").items.length;
        openOpt({name:"2인세트",base:14500,st:"both",groups:["halfSand"]},null);
        const chips=()=>[...document.querySelectorAll('#optGroups .og[data-g=halfSand] .chip')];
        const def=chips()[0].getAttribute("aria-pressed")==="true"&&G.halfSand.o[0][0]==="햄에그 샌드위치";
        chips()[G.halfSand.o.findIndex(x=>x[0]==="베이컨에그 샌드위치")].click();
        [...document.querySelectorAll('#optGroups .og[data-g=bmSandTop] .chip')].find(b=>b.textContent.startsWith("치즈 1장")).click();
        $("optAdd").click(); const it=draft.items[0];
        const o={id:"h",day:today(),createdAt:Date.now(),no:9,org:"동구청",dept:"총무과",kind:"포장",due:"12:00",items:[it],total:it.unit,fee:0,done:{}};
        const t=escText(slipBytes(o));
        openOpt({name:it.name,base:it.base,st:it.st,groups:it.groups},0); const back=[...sheet.sel.bmSandTop].length===1&&sheet.groups.includes("offCrab");
        chips()[G.halfSand.o.findIndex(x=>x[0]==="베이컨에그 샌드위치")].click(); const none=sheet.groups.join()==="halfSand";
        $("optClose").click(); resetForm();
        return {n:G.halfSand.o.length,sw,def,unit:it.unit,sand:barOpts(it,"sandwich").map(o=>o.v).join(),salad:barOpts(it,"salad").length,slip:t.includes("치즈 1장 추가")&&!t.includes("통밀식빵"),back,none};
      });
      ok(hs.n===hs.sw+2&&hs.def&&hs.unit===15700&&hs.sand==="베이컨에그 샌드위치,치즈 1장 추가"&&!hs.salad&&hs.slip&&hs.back&&hs.none,"2인세트: 샌드위치 전부 고르기, 고른 샌드위치 옵션은 샌드위치바에만 ("+JSON.stringify(hs)+")");
      // 전표 QR (2026-12-30): 끄면 전과 똑같고, 켜면 주문판 전표·배달앱 전표의 자르기 앞에 한 번씩. 로고 그림 속 '자르기처럼 보이는 숫자'에는 안 끼움
      const qr=await pg.evaluate(()=>{
        const it=scanItem({menu:MENU.find(c=>c.cat==="샌드위치").items[0][0],qty:1,options:[]}).item, o={id:"qr",day:today(),createdAt:Date.now(),no:1,org:"동구청",dept:"총무과",kind:"포장",items:[it],total:it.unit,fee:0,done:{}};
        const hex=a=>[...a].map(x=>x.toString(16).padStart(2,"0")).join(""), cnt=a=>hex(a).split("1d763003").length-1, U=a=>new Uint8Array(a), out={}, keep=slipQ;
        const cut=[0x1d,0x56,0x42,0], logo=[0x1d,0x76,0x30,0,2,0,4,0, 0x1d,0x56,0x42,0,0x1d,0x56,0x42,0], a=[0x1b,0x40,0x41,0x0a,...logo,0x42,0x0a,0x1b,0x64,3,...cut,0x1b,0x40,0x43,0x0a,...cut];
        slipQ=false; const off=slipBytes(o); out.off=cnt(off)===0&&hex(relayQr(U(a)))===hex(a)&&!slipNode(o).querySelector("svg");
        slipQ=true; const on=slipBytes(o); out.board=cnt(on)===1&&on[on.length-3]===0x56&&escText(on).includes("네이버 주문")&&escText(on).includes("인스타그램")&&slipNode(o).querySelectorAll("svg").length===2;
        const r=relayQr(U(a)), strip=hex(qrBlock())+"1b6404"; out.app=cnt(r)===2&&hex(r).split(strip).join("")===hex(a);
        const p1=relayQr(U(a.slice(0,14))), p2=relayQr(U(a.slice(14))); out.halves=cnt(p1)===0&&cnt(p2)===2&&(hex(p1)+hex(p2)).split(strip).join("")===hex(a)&&relay.skip===0;
        slipQ=false; $("slipQBtn").click(); out.guard=slipQ===slipQReady; if(slipQ)$("slipQBtn").click(); // 견본 주소면 안 켜짐
        slipQ=keep; return out;
      });
      ok(qr.off&&qr.board&&qr.app&&qr.halves&&qr.guard,"전표 QR: 끄면 그대로, 켜면 모든 전표 자르기 앞에 한 번씩 ("+JSON.stringify(qr)+")");
      // 외상 잔액 영수증 (2026-11-26): 이름·지금 잔액·최근 내역, 요청사항은 안 찍음. 학교(후불)는 이번 달 쌓인 금액
      const lr=await pg.evaluate(()=>{
        const now=Date.now(), H=3600e3, keep=led;
        led={acc:[{k:"개인|시험손님",org:"개인",name:"시험손님",floor:"",start:87200,startAt:now-9*24*H},{k:"학교|시험학교",org:"학교",name:"시험학교",floor:"",start:0,startAt:now-2*H}],
          pays:[{id:"p1",k:"개인|시험손님",amt:50000,at:now-2*24*H,memo:"계좌이체"}],cpDay:null};
        const mk=(id,k,org,dept,ago,total)=>({id,day:today(),createdAt:now-ago*H,org,dept,kind:"포장",items:[{name:"햄에그샌드위치",qty:2,unit:7000,opts:[],note:"노트시험"}],total,fee:0,done:{}});
        ledOrd.set("개인|시험손님",{from:"",list:[mk("o1","","개인","시험손님",5*24,14000)]});
        ledOrd.set("학교|시험학교",{from:"",list:[mk("o2","","학교","시험학교",1,14000)]});
        const t=k=>{const a=ledAcc(k); return escText(ledRcptBytes(ledRcpt(a,ledCalc(a))));};
        const p=t("개인|시험손님"), s=t("학교|시험학교"); led=keep;
        return {p:/시험손님/.test(p)&&/지금 잔액\s+\+123,200원/.test(p)&&/-14,000원\s+잔액 \+73,200원/.test(p)&&/입금 · 계좌이체/.test(p)&&!/노트시험|요청/.test(p),
          s:/쌓인 금액\s+\+14,000원/.test(s), cut:p.includes("[ 외상 잔액 ]")};
      });
      ok(lr.p&&lr.s&&lr.cut,"잔액 영수증: 이름·잔액·내역 찍고 요청사항 뺌, 학교는 쌓인 금액 ("+JSON.stringify(lr)+")");
      // 달콤 샌드 (2026-11-24, 이름은 2026-11-25): 안 고르면 '달콤 에그', 단호박·감자 고르면 '달콤 단호박'·'달콤 감자' (+500). 옵션 줄엔 안 찍음
      const dk=await pg.evaluate(()=>{
        resetForm(); const groups=MENU_IDX["달콤 샌드위치"].groups; openOpt({name:"달콤 샌드위치",base:7000,st:"sandwich",groups},null);
        const first=[...$("optGroups").querySelectorAll(".og")][0], on=[...first.querySelectorAll(".chip")].filter(b=>b.getAttribute("aria-pressed")==="true").map(b=>b.firstChild.textContent);
        $("optAdd").click(); const egg=draft.items[draft.items.length-1];
        openOpt({name:"달콤 샌드위치",base:7000,st:"sandwich",groups},null);
        [...$("optGroups").querySelectorAll(".og")][0].querySelectorAll(".chip")[1].click(); $("optAdd").click(); const pk=draft.items[draft.items.length-1];
        const pkTxt=itemsText({items:[pk]}), pkIdx=draft.items.indexOf(pk);
        // 담은 '달콤 단호박'을 눌러 감자로 바꾸면 이름도 '달콤 감자'
        const it=draft.items[pkIdx]; openOpt({name:it.name,base:it.base,st:it.st,groups:it.groups},pkIdx);
        [...$("optGroups").querySelectorAll(".og")][0].querySelectorAll(".chip")[2].click(); $("optAdd").click();
        const ch=draft.items[pkIdx], rb=rebuildItem(ch);
        const slip=escText(slipBytes({id:"d",day:today(),createdAt:Date.now(),no:3,org:"동구청",dept:"총무과",kind:"포장",items:[egg,ch],total:14500,fee:0,done:{}}));
        return {g0:first.dataset.g,on,eggTxt:itemsText({items:[egg]}),eggUnit:egg.unit,pkTxt,pkUnit:pk.unit,chTxt:itemsText({items:[ch]}),chUnit:ch.unit,rbGroups:rb.groups.length,picked:$("picked")?$("picked").textContent.includes("달콤 감자"):null,slipEgg:slip.includes("달콤 에그"),slipGam:slip.includes("달콤 감자"),slipSand:/달콤 샌드위치|\(감자\)/.test(slip)};
      });
      ok(dk.g0==="dalkomType"&&dk.on.join()==="에그"&&dk.eggUnit===7000&&dk.eggTxt==="달콤 에그 1"&&dk.pkUnit===7500&&/^달콤 단호박 1/.test(dk.pkTxt)&&!/\(단호박\)/.test(dk.pkTxt)&&/^달콤 감자 1/.test(dk.chTxt)&&dk.chUnit===7500&&dk.rbGroups>0&&dk.slipEgg&&dk.slipGam&&!dk.slipSand,"달콤 샌드: 안 고르면 달콤 에그, 단호박·감자는 이름으로 +500, 고치면 이름도 바뀜 ("+JSON.stringify(dk)+")");
      // 딸기우유 (2026-12-23): 주스·음료에서 혼자 고르는 메뉴, 3,500원, 샌드위치바
      const sm=await pg.evaluate(()=>{const m=MENU_IDX["딸기우유"]; return m?{base:m.base,st:m.st,app:appMenuName("딸기우유")}:null;});
      ok(sm&&sm.base===3500&&sm.st==="sandwich"&&sm.app==="딸기우유","딸기우유: 3,500원, 샌드위치바 ("+JSON.stringify(sm)+")");
      // 단체⑤ (2026-11-26): 샌드위치 반개 + 샐러드 + 과일 + 음료, 10,000원부터, 샌드위치 종류엔 값 안 붙음, 두 곳 다
      const g5=await pg.evaluate(()=>{
        resetForm(); const n="단체⑤ 박스: 샌드위치 반개 + 샐러드 + 과일 + 음료", m=MENU_IDX[n]; if(!m)return {none:1};
        openOpt({name:n,base:m.base,st:m.st,groups:m.groups},null); $("optAdd").click(); const miss=$("optMsg").textContent;
        const ogs=[...$("optGroups").querySelectorAll(".og")]; const sand=ogs[0].querySelectorAll(".chip"), dr=ogs[1].querySelectorAll(".chip");
        sand[0].click(); dr[0].click(); $("optAdd").click(); const it=draft.items[draft.items.length-1];
        return {st:m.st,price:m.base,groups:m.groups,miss,unit:it&&it.unit,name:it&&it.name,txt:it&&itemsText({items:[it]})};
      });
      ok(g5.st==="both"&&g5.price===10000&&g5.groups.join()==="grpSand5,grpDrink"&&/샌드위치 반개/.test(g5.miss)&&g5.unit===11000&&/깻잎불고기/.test(g5.txt),"단체⑤: 10,000원부터, 샌드위치 값 안 붙고 음료만 더함, 두 곳 다 ("+JSON.stringify(g5)+")");
      // 만드는 중 배달지 찾기 (2026-11-24): 초성·글자로 찾고, 찾는 칸은 다시 그려도 그대로
      const mk=await pg.evaluate(()=>{
        const mkO=(id,org,dept,floor)=>({id,day:today(),createdAt:Date.now(),no:1,org,dept,floor,kind:"배달",items:[{name:MENU[0].items[0][0],qty:1,unit:5000,st:"sandwich",opts:[]}],total:5000,done:{}});
        orders=[mkO("a","동구청","총무과","3층"),mkO("b","동구청","안전총괄과","4층"),mkO("c","보건소","건강증진과","2층")]; kindF="";
        renderCounter(); const inp=document.querySelector("#orderList .mksearch"), head=inp&&inp.closest(".sec");
        const rows=()=>[...document.querySelectorAll("#orderList .orow .d")].map(x=>x.textContent);
        inp.focus(); inp.value="ㅊㅁ"; inp.dispatchEvent(new Event("input")); const r1=rows();
        renderCounter(); const keep=document.activeElement===inp&&inp.isConnected;
        inp.value="4층"; inp.dispatchEvent(new Event("input")); const r2=rows();
        inp.value="ㅋㅋㅋ"; inp.dispatchEvent(new Event("input")); const none=rows().length, note=!!document.querySelector("#orderList .mknote");
        inp.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"})); const r3=rows();
        return {head:head&&head.textContent,r1,keep,r2,none,note,r3:r3.length};
      });
      ok(mk.head==="만드는 중 3건"&&mk.r1.length===1&&/총무과/.test(mk.r1[0])&&mk.keep&&mk.r2.length===1&&/안전총괄과/.test(mk.r2[0])&&mk.none===0&&!mk.note&&mk.r3===3,"만드는 중: 배달지 찾기 (초성·층, 다시 그려도 칸 유지) ("+JSON.stringify(mk)+")");
      // 지난 날 주문 고치기 (2026-12-01): 마감 요약 '어제'에서 고치기 → 빠뜨린 메뉴 넣고 저장, 날짜·완료는 그대로, 그날 요약으로 돌아옴
      const pe=await pg.evaluate(async()=>{
        const wait=ms=>new Promise(r=>setTimeout(r,ms)), ups=[], y=daysAgo(1);
        col={add:async()=>({id:"x"}),doc:id=>({update:async u=>{ups.push([id,u]);}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        orders=[]; resetForm();
        const old={id:"y1",day:y,createdAt:Date.now()-86400000,no:5,org:"동구청",dept:"총무과",floor:"3층",kind:"포장",items:[{name:"햄에그샌드위치",qty:1,unit:7000,st:"sandwich",opts:[],note:""}],total:7000,fee:0,done:{salad:false,sandwich:true},out:true,outAt:Date.now()-86000000};
        $("sumOverlay").hidden=false; setSumDay(y); sumOrders=[old]; sumLoading=false; renderSummary();
        const btn=[...document.querySelectorAll("#sumRows .sumedit")][0]; if(!btn)return {nobtn:1};
        btn.click(); const who=$("editWho").textContent, closed=$("sumOverlay").hidden, title=$("fTitle").textContent;
        draft.items.push({name:"치킨텐더샌드위치",qty:1,unit:8000,st:"sandwich",opts:[],note:""}); renderPicked();
        $("orderForm").requestSubmit(); for(let i=0;i<30&&!ups.length;i++)await wait(100); await wait(100);
        const u=ups[0]&&ups[0][1]||{};
        return {who,closed,title,id:ups[0]&&ups[0][0],day:"day" in u,created:"createdAt" in u,total:u.total,names:(u.items||[]).map(i=>i.name),done:u.done,out:"out" in u,back:!$("sumOverlay").hidden&&sumDay===y,editing,toast:$("toast").textContent};
      });
      ok(pe.closed&&/주문 고치기/.test(pe.title)&&/총무과/.test(pe.who)&&/월 .*일 주문/.test(pe.who)&&pe.id==="y1"&&!pe.day&&!pe.created&&pe.total===15000&&pe.names.join()==="햄에그샌드위치,치킨텐더샌드위치"&&pe.done&&pe.done.sandwich===true&&!pe.out&&pe.back&&pe.editing===null,
        "지난 날 주문 고치기: 마감 요약에서 고치기 → 메뉴 더해 저장, 날짜·완료 그대로, 그날 요약으로 ("+JSON.stringify(pe)+")");
      // 외상 잔액 내역 '고치기' (2026-12-28): 주문 줄은 주문 고치기 → 저장하면 보던 내역으로, 예약은 예약 창, 입금은 그 자리에서 금액·메모·몇 월 치
      const le=await pg.evaluate(async()=>{
        const wait=ms=>new Promise(r=>setTimeout(r,ms)), ups=[], H=3600e3, now=Date.now(), y=daysAgo(1), keep=led, keepDept=deptCol, keepCf=window.confirm, asked=[]; let doc=null;
        window.confirm=m=>{asked.push(m); return true;};
        const mk=(id,org,dept,day,at,more)=>Object.assign({id,day,createdAt:at,no:1,org,dept,floor:"",kind:"포장",items:[{name:"햄에그샌드위치",qty:1,unit:7000,st:"sandwich",opts:[],note:""}],total:7000,fee:0,done:{salad:true,sandwich:true},out:true},more);
        const old=mk("e1","동구청","총무과",y,now-24*H), fut=mk("e2","동구청","총무과",daysAgo(-3),now-H,{reserved:true,due:"10:00",pay:"장부",out:false});
        col={add:async()=>({id:"x"}),doc:id=>({update:async u=>{ups.push([id,u]); if(id==="e1"){Object.assign(old,u); ledRefresh();}}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        // 바뀐 줄만 빼고 넣는 저장 (2027-01-02 ledPut) 흉내
        const keepFb=window.firebase; window.firebase={firestore:{FieldValue:{arrayUnion:(...v)=>({add:v}),arrayRemove:(...v)=>({rm:v})}}};
        const ledRef={firestore:{batch:()=>{const w=[]; return {set:(r,v)=>w.push(v),commit:async()=>w.forEach(v=>["acc","pays"].forEach(f=>{if(!v[f])return; doc[f]=v[f].rm?doc[f].filter(x=>!v[f].rm.some(y=>JSON.stringify(x)===JSON.stringify(y))):doc[f].concat(v[f].add);}))};}}}; deptCol={doc:()=>ledRef};
        orders=[]; resOrders=[fut]; resetForm(); $("sumOverlay").hidden=true;
        led={acc:[{k:"동구청|총무과",org:"동구청",name:"총무과",floor:"",start:100000,startAt:now-9*24*H},{k:"학교|시험학교",org:"학교",name:"시험학교",floor:"",start:0,startAt:now-70*24*H}],
          pays:[{id:"p1",k:"동구청|총무과",amt:450000,at:now-2*24*H,memo:"계좌이체"},{id:"p2",k:"학교|시험학교",amt:30000,at:now-2*H,memo:"",mon:ymOf(now)}],cpDay:null};
        doc={acc:led.acc.slice(),pays:led.pays.slice()}; ledRaw={acc:led.acc.slice(),pays:led.pays.slice()};
        ledOrd.set("동구청|총무과",{from:"",list:[old,fut]}); ledOrd.set("학교|시험학교",{from:"",list:[]});
        const keepW=ledWatch; ledWatch=()=>{};
        openLed(); ledView="동구청|총무과"; renderLed();
        const row=t=>[...document.querySelectorAll("#ledBody .ledhist.ed .h")].find(r=>r.textContent.includes(t)), btn=t=>row(t).querySelector(".e"), big=()=>document.querySelector("#ledBody .ledbig").textContent, r={};
        r.n=[...document.querySelectorAll("#ledBody .ledhist.ed .e")].length; r.bal0=big();
        // 1) 지난 날 주문
        [...document.querySelectorAll("#ledBody .ledhist.ed .h")].find(x=>/^\d+\/\d+ \d+:\d+포장/.test(x.textContent)).querySelector(".e").click();
        r.edit=[editing,$("ledOverlay").hidden,$("fTitle").textContent];
        openLed(); ledView="동구청|총무과"; renderLed(); btn("예약").click(); r.guard=[editing,resMode,$("ledOverlay").hidden]; closeLed(); // 고치는 중엔 다른 걸 못 열어요
        draft.items[0].qty=2; renderPicked(); $("orderForm").requestSubmit(); for(let i=0;i<30&&!ups.length;i++)await wait(100); await wait(100);
        r.saved=ups[0]&&[ups[0][0],ups[0][1].total]; r.back=[!$("ledOverlay").hidden,ledView,editing]; r.bal1=big();
        // 2) 예약: 예약 창 → 닫으면 내역으로
        btn("예약").click(); r.res=[resMode,resEditing,$("ledOverlay").hidden]; closeRes(false); r.resBack=[resMode,!$("ledOverlay").hidden,ledView];
        // 3) 입금 금액·메모, 적는 중 다시 그려도 그대로
        btn("입금").click(); const a=$("ledPayEdAmt"); r.pre=a.value; a.value="400000"; a.oninput(); ledRefresh(); r.keep=[$("ledPayEdAmt").value,document.activeElement===$("ledPayEdAmt")];
        const m=$("ledPayEdMemo"); m.value="현금"; m.oninput(); document.querySelector("#ledPayEdit .strong").click(); await wait(50);
        const p=doc.pays.find(x=>x.id==="p1"); r.pay=[p.amt,p.memo,p.at===now-2*24*H,doc.pays.length,doc.acc.length]; r.bal2=big(); r.ask=asked.slice(-1)[0]; r.closed=!$("ledPayEdit");
        // 4) 학교(후불): 다른 달 치로
        ledView="학교|시험학교"; renderLed(); btn("입금").click(); const s=$("ledPayEdMon"), first=s.options[0].value; s.value=first; s.onchange(); document.querySelector("#ledPayEdit .strong").click(); await wait(50);
        r.mon=[doc.pays.find(x=>x.id==="p2").mon===first,first!==ymOf(now),doc.pays.find(x=>x.id==="p2").amt];
        closeLed(); led=keep; deptCol=keepDept; window.firebase=keepFb; ledRaw={acc:[],pays:[]}; ledWatch=keepW; window.confirm=keepCf; orders=[]; resOrders=[]; resetForm(); return r;
      });
      ok(le.n===3&&le.bal0==="+543,000원"&&le.edit.join()==="e1,true,주문 고치기"&&le.guard.join()==="e1,false,false"&&le.saved&&le.saved.join()==="e1,14000"&&le.back.join()==="true,동구청|총무과,"&&le.bal1==="+536,000원","외상 잔액 내역: 주문 고치기 → 저장하면 보던 내역으로, 잔액도 바뀜 ("+JSON.stringify(le)+")");
      ok(le.res.join()==="true,e2,true"&&le.resBack.join()==="false,true,동구청|총무과","외상 잔액 내역: 예약은 예약 창에서 고치고 돌아옴");
      ok(le.pre==="450,000"&&le.keep.join()==="400,000,true"&&le.pay.join()==="400000,현금,true,2,2"&&le.bal2==="+486,000원"&&/450,000원 → 400,000원/.test(le.ask)&&le.closed&&le.mon.join()==="true,true,30000","외상 잔액 내역: 입금 금액·메모·몇 월 치 고치기, 다시 그려도 적던 것 그대로");
      // 개인으로 올린 동구의회·희망돌봄과를 동구청 장부로 (2026-12-30): 잔액·입금·예전 주문 그대로, 다른 개인은 안 건드림, 저장소의 최신 장부로 저장
      const mv=await pg.evaluate(async()=>{
        const wait=ms=>new Promise(r=>setTimeout(r,ms)), clone=x=>JSON.parse(JSON.stringify(x)), now=Date.now(), H=3600e3, keep=led, keepDept=deptCol, keepCol=col, keepC=customDepts, r={}; let sets=0;
        const ac=(org,name,start)=>({k:org+"|"+name,org,name,floor:"",start,startAt:now-5*H});
        const cache={acc:[ac("개인","동구의회",300000),ac("개인","희망돌봄과",-20000),ac("개인","홍길동",50000),ac("개인","생과고",10000),ac("동구청","총무과",1000)],pays:[{id:"a",k:"개인|동구의회",amt:100000,at:now-4*H,memo:""}],cpDay:null};
        const server=clone(cache); server.pays.push({id:"b",k:"개인|희망돌봄과",amt:70000,at:now-H,memo:"새 입금"}); let doc=server; // 이 기기엔 아직 없는 입금
        const o=(id,org,dept,total)=>({id,day:today(),createdAt:now-2*H,no:1,org,dept,floor:"",kind:"포장",items:[],total});
        const all=[o("o1","개인","동구의회",30000),o("o2","동구청","동구의회",5000),o("o3","개인","희망돌봄과",8000),o("o4","개인","홍길동",7000)];
        const q=f=>({where:(a,op,v)=>q(op==="=="?x=>f(x)&&x[a]===v:op==="in"?x=>f(x)&&v.includes(x[a]):x=>f(x)&&x[a]>=v),onSnapshot:(a,b)=>{const cb=typeof a==="function"?a:b; setTimeout(()=>cb({docs:all.filter(f).map(x=>({id:x.id,data:()=>x}))}),0); return ()=>{};},get:async()=>({docs:[]})});
        col=q(()=>true); const ref={set:async()=>{sets++;}}; ref.firestore={runTransaction:async f=>f({get:async()=>({exists:true,data:()=>clone(doc)}),set:(x,v)=>{sets++; doc=clone(v);}})}; deptCol={doc:()=>ref,add:async()=>({id:"d"})};
        customDepts=[{_id:"1",org:"개인",name:"동구의회"},{_id:"2",org:"개인",name:"희망돌봄과"},{_id:"3",org:"개인",name:"홍길동"}];
        ledMigrated=false; ledFromSnap({docs:[{id:"_ledger",data:()=>clone(cache)}]}); r.now=led.acc.map(a=>a.k).join(); await wait(60);
        r.saved=doc.acc.map(a=>a.k+":"+a.start).join(); r.pays=doc.pays.map(p=>p.id+":"+p.k+":"+p.amt).join(); r.sets=sets;
        ledFromSnap({docs:[{id:"_ledger",data:()=>clone(doc)}]}); await wait(60); r.again=sets;
        const bal=k=>ledCalc(ledAcc(k)).bal; r.bal=[bal("동구청|동구의회"),bal("동구청|희망돌봄과"),bal("개인|홍길동")];
        r.find=["동구의회","희망돌봄","ㅎㅁㄷㅂ"].map(t=>matchDepts(t).filter(d=>/동구의회|희망돌봄과/.test(d.name)).map(d=>d.org+" "+d.name).join("+")); r.person=matchDepts("홍길동").map(d=>d.org).join();
        r.label=[deptLabel(all[0]),deptLabel(all[3])]; pickDept({org:"개인",name:"희망돌봄과"}); r.pick=draft.dept.org+"|"+draft.dept.name; resetForm();
        r.post=ledPost(ledAcc("동구청|동구의회"));
        led=keep; deptCol=keepDept; col=keepCol; customDepts=keepC; ledMigrated=false; ledWatching.clear(); ledOrd.clear(); return r;
      });
      const K="동구청|동구의회,동구청|희망돌봄과,개인|홍길동,개인|생과고,동구청|총무과";
      ok(mv.now===K&&mv.saved==="동구청|동구의회:300000,동구청|희망돌봄과:-20000,개인|홍길동:50000,개인|생과고:10000,동구청|총무과:1000"&&mv.pays==="a:동구청|동구의회:100000,b:동구청|희망돌봄과:70000"&&mv.sets===1&&mv.again===1,"개인 → 동구청 장부: 두 곳만 옮기고, 다른 기기에서 넣은 입금도 안 잃고, 한 번만 저장 ("+JSON.stringify(mv)+")");
      ok(mv.bal.join()==="365000,42000,43000"&&!mv.post,"개인 → 동구청 장부: 예전(개인)·새(동구청) 주문 다 세어 잔액 그대로");
      ok(mv.find.join()==="동구청 동구의회,동구청 희망돌봄과,동구청 희망돌봄과"&&mv.person==="개인"&&mv.label.join()==="동구청 동구의회,개인 홍길동"&&mv.pick==="동구청|희망돌봄과","개인 → 동구청 장부: 과 찾기에 한 번만, 주문·전표엔 동구청으로");
      // 예약 목록에서 전표 뽑기 (2026-12-03): 🖨 전표 버튼, 오늘 아닌 예약은 전표에 날짜도
      const rp=await pg.evaluate(async()=>{
        const wait=ms=>new Promise(r=>setTimeout(r,ms)), out=[], d=daysAgo(-3);
        col={add:async()=>({id:"x"}),doc:()=>({update:async()=>{}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        serPort={fake:1}; serBlocked=false; relay.on=false; const keep=serSend; serSend=async b=>{out.push(escText(b)); return "ok";};
        const o={id:"r1",day:d,reserved:true,resAt:Date.now(),createdAt:Date.now(),no:0,org:"",dept:"미포교회",kind:"배달",due:"10:00",items:[{name:"햄에그샌드위치",qty:20,unit:7000,st:"sandwich",opts:[]}],total:140000,fee:0,done:{}};
        const keepAll=resAll; resAll=()=>[o]; $("resListOverlay").hidden=false; renderResList();
        const b=[...document.querySelectorAll("#resListBody button")].find(x=>/전표/.test(x.textContent));
        if(b)b.click(); for(let i=0;i<20&&!out.length;i++)await wait(100);
        resAll=keepAll; $("resListOverlay").hidden=true; serSend=keep;
        return {btn:!!b,printed:out.length,date:out[0]&&out[0].includes(dayMD(d)+" 10:00 까지"),dept:out[0]&&out[0].includes("미포교회")};
      });
      ok(rp.btn&&rp.printed===1&&rp.date&&rp.dept,"예약 목록: 🖨 전표 버튼으로 뽑고, 전표에 예약 날짜 ("+JSON.stringify(rp)+")");
      // 전표 줄 (2026-11-30): 뽑는 중에 누른 전표도 차례대로, 같은 주문 두 번 누름은 한 장, 한 과 3분 안에 3장째는 확인 창
      const pq2=await pg.evaluate(async()=>{
        const wait=ms=>new Promise(r=>setTimeout(r,ms)), out=[];
        col={add:async()=>({id:"x"}),doc:()=>({update:async()=>{}}),where:()=>({where:()=>({onSnapshot:()=>()=>{}}),onSnapshot:()=>()=>{},get:async()=>({docs:[]})})};
        serPort={fake:1}; serBlocked=false; relay.on=false;
        serSend=async b=>{const t=escText(b); out.push((t.match(/시험과\d|안전총괄과/)||["?"])[0]+"#"+(t.match(/메뉴번호(\d+)/)||[0,"?"])[1]); await wait(150); return "ok";};
        const mkO=(id,dept,n)=>({id,day:today(),createdAt:Date.now(),no:n,org:"동구청",dept,kind:"배달",items:[{name:"메뉴번호"+n,qty:1,unit:5000,st:"sandwich",opts:[]}],total:5000,fee:0,done:{}});
        orders=[mkO("q1","시험과1",1),mkO("q2","시험과2",2),mkO("q3","시험과3",3),mkO("a1","안전총괄과",11),mkO("a2","안전총괄과",12),mkO("a3","안전총괄과",13),mkO("a4","안전총괄과",14)];
        pq.log=[]; pq.held=[];
        const O=id=>orders.find(o=>o.id===id);
        // 1) 뽑는 중에 잇달아 누르기 + 같은 주문 두 번
        printSlip(O("q1")); printSlip(O("q1")); printSlip(O("q2")); printSlip(O("q3")); const badge=$("pqBadge").textContent;
        for(let i=0;i<40&&pq.jobs.length;i++)await wait(100);
        const seq=out.slice();
        // 2) 안전총괄과 4장: 2장은 바로, 3장째는 멈추고 확인 창
        out.length=0; printSlip(O("a1")); printSlip(O("a2")); printSlip(O("a3"));
        for(let i=0;i<40&&pq.jobs.length;i++)await wait(100);
        const held=pq.held.length, shown=!$("pqWarn").hidden, title=$("pqWarn").textContent, before=out.slice();
        $("pqGo").click(); await wait(400); const afterOne=out.slice();      // 한 번 눌러선 안 나와요
        $("pqGo").click(); for(let i=0;i<40&&(pq.jobs.length||out.length<3);i++)await wait(100);
        const afterTwo=out.slice(), closed=$("pqWarn").hidden;
        // 3) 4장째도 확인 창 → '안 뽑기'면 안 나와요
        printSlip(O("a4")); const held4=pq.held.length; $("pqNo").click(); await wait(300);
        return {badge,seq,held,shown,title,before,afterOne,afterTwo,closed,held4,final:out.slice(),left:pq.held.length,bh:$("pqBadge").hidden};
      });
      ok(pq2.seq.join()==="시험과1#1,시험과2#2,시험과3#3"&&/뒤에 2장/.test(pq2.badge),"전표 줄: 뽑는 중에 누른 전표도 순서대로 나오고, 같은 주문 두 번 누름은 한 장 ("+JSON.stringify(pq2.seq)+" / "+pq2.badge+")");
      ok(pq2.held===1&&pq2.shown&&/안전총괄과.*3장째/.test(pq2.title)&&pq2.before.join()==="안전총괄과#11,안전총괄과#12"&&pq2.afterOne.length===2&&pq2.afterTwo.join()==="안전총괄과#11,안전총괄과#12,안전총괄과#13"&&pq2.closed,
        "전표 줄: 한 과 3분 안에 3장째는 확인 창, 두 번 눌러야 나옴 ("+JSON.stringify(pq2)+")");
      ok(pq2.held4===1&&pq2.final.length===3&&pq2.left===0&&pq2.bh,"전표 줄: 4장째도 확인 창, '안 뽑기'면 안 나옴");
    }
    await pg.close();
  }
  await b.close(); srv.close();
  console.log(fails.length?`\n실패 ${fails.length}건`:"\n모두 성공"); process.exit(fails.length?1:0);
})();
