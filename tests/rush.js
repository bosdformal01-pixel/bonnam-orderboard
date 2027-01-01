// 바쁜 시간 시험 (2027-01-02): 누르거나 적는 중에 새 주문이 와도 잘못 눌리거나 지워지지 않는지, 새로고침 뒤 첫 주문에도 소리가 나는지 봐요.
//   node tests/rush.js
// 저장소(Firebase)는 가짜를 써요. 실제 주문은 건드리지 않아요.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.argv[2]||path.join(__dirname,'..'), PORT=+(process.env.PORT||8790);
const srv=http.createServer((q,s)=>{let p=path.join(ROOT,q.url.split('?')[0].split('#')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.statusCode=404;s.end();return;}s.end(d);});}).listen(PORT);
const fails=[]; const ok=(c,m,x)=>{console.log((c?"성공 ":"실패 ")+m+(x===undefined?"":" ("+JSON.stringify(x)+")")); if(!c)fails.push(m);};
// 가짜 저장소: where/onSnapshot 을 흉내 내고, 기기에 저장된 것 먼저(fromCache) → 저장소 확인(내용 그대로면 확인 소식만) 순서도 흉내 내요
const FAKE=()=>{
  window.DB={docs:new Map(),ls:[],writes:[]};
  const match=(fs,d)=>fs.every(([a,op,v])=>op==="=="?d[a]===v:op==="in"?v.includes(d[a]):op===">="?d[a]>=v:op==="<="?d[a]<=v:op===">"?d[a]>v:false);
  const pack=(l,chs,cache)=>({metadata:{fromCache:cache,hasPendingWrites:false},docs:[...l.cur].map(([id,d])=>({id,data:()=>d,metadata:{hasPendingWrites:false}})),docChanges:()=>chs.map(([type,id,d])=>({type,doc:{id,data:()=>d,metadata:{hasPendingWrites:false}}}))});
  const Q=fs=>({where:(a,op,v)=>Q(fs.concat([[a,op,v]])),get:async()=>({docs:[]}),
    onSnapshot(a,b){const meta=typeof a!=="function"&&!!a.includeMetadataChanges, l={fs,meta,cb:typeof a==="function"?a:b,cur:new Map()}; DB.ls.push(l); setTimeout(()=>DB.first(l),0); return ()=>{DB.ls=DB.ls.filter(x=>x!==l);};}});
  DB.cached=()=>[...DB.docs];  // 기기에 저장된 주문 (시험에서 바꿔요)
  DB.first=l=>{ l.cur=new Map(DB.cached().filter(([,d])=>match(l.fs,d))); l.cb(pack(l,[...l.cur].map(([i,d])=>["added",i,d]),true)); setTimeout(()=>{l.srv=true; DB.sync(l,true);},DB.lag||60); };
  DB.sync=(l,confirm)=>{ const now=new Map([...DB.docs].filter(([,d])=>match(l.fs,d))), ch=[];
    l.cur.forEach((d,i)=>{if(!now.has(i))ch.push(["removed",i,d]);}); now.forEach((d,i)=>{if(!l.cur.has(i))ch.push(["added",i,d]); else if(l.cur.get(i)!==d)ch.push(["modified",i,d]);});
    l.cur=now; if(ch.length||(confirm&&l.meta))l.cb(pack(l,ch,false)); };
  DB.put=(id,d)=>{DB.docs.set(id,d); DB.ls.forEach(l=>l.srv&&DB.sync(l));};
  DB.del=id=>{DB.docs.delete(id); DB.ls.forEach(l=>l.srv&&DB.sync(l));};
  window.useFake=()=>{col=Object.assign(Q([]),{add:async b=>{const id="a"+DB.docs.size; DB.put(id,b); return {id};},
    doc:id=>({update:async u=>{DB.writes.push([id,Object.keys(u).join()]); const o=Object.assign({},DB.docs.get(id)); Object.keys(u).forEach(k=>{if(k.startsWith("done."))o.done=Object.assign({},o.done,{[k.slice(5)]:u[k]}); else o[k]=u[k];}); DB.put(id,o);},delete:async()=>{DB.writes.push([id,"delete"]); DB.del(id);}})}); dbReady=true;};
  window.mk=(no,more)=>Object.assign({day:today(),createdAt:Date.now()-9e5+no*1000,no,org:"동구청",dept:"총무과",floor:"2층",kind:"포장",via:"전화",due:"",memo:"",items:[{name:"햄에그샌드위치",qty:1,st:"sandwich",unit:6000,opts:[],note:""}],total:6000,fee:0,done:{salad:false,sandwich:false}},more);
};
(async()=>{
  const b=await chromium.launch();
  const page=async(m,touch)=>{const c=await b.newContext({viewport:{width:1280,height:800},hasTouch:!!touch}), pg=await c.newPage(); pg.errs=[]; pg.on('pageerror',e=>pg.errs.push(e.message));
    await pg.route(/gstatic|googleapis|firebaseapp/,r=>r.abort()); await pg.addInitScript(FAKE); await pg.goto(`http://localhost:${PORT}/index.html#${m}`); await pg.waitForTimeout(400);
    await pg.evaluate(()=>{useFake(); window.peakOn=false; $("peakOverlay").hidden=true; offUntil=Date.now()+9e6; for(let i=1;i<=6;i++)DB.docs.set("o"+i,mk(i)); subscribe();}); await pg.waitForTimeout(250); return pg;};
  const mid=async(pg,l)=>{await l.scrollIntoViewIfNeeded(); const r=await l.boundingBox(); return [r.x+r.width/2,r.y+r.height/2];};
  const W=(pg,ms)=>pg.waitForTimeout(ms);

  // 태블릿
  const t=await page("sandwich");
  await t.evaluate(()=>{window.rang=[]; playOrderSound=x=>rang.push(x); DB.put("n1",mk(20));}); await W(t,60);
  let r=await t.evaluate(()=>[rang.length,newIds.has("n1")]); ok(r[0]===1&&r[1],"새로고침 뒤 첫 새 주문: 소리와 반짝임",r);
  const card=await t.evaluateHandle(()=>document.querySelector("#board .ticket")); await t.evaluate(()=>DB.put("n2",mk(21))); await W(t,60);
  ok(await t.evaluate(c=>c.isConnected&&document.querySelectorAll("#board .ticket").length===8,card),"새 주문이 와도 안 바뀐 카드는 그대로 (새로 안 그림)");
  let [x,y]=await mid(t,t.locator("#board .donebtn").first()); await t.mouse.move(x,y); await t.mouse.down(); await t.evaluate(()=>DB.put("n3",mk(0,{pin:1}))); await W(t,120); const held=await t.evaluate(()=>document.querySelectorAll("#board .ticket").length); await t.mouse.up(); await W(t,250);
  r=await t.evaluate(()=>[DB.writes.map(w=>w[0]).join(),document.querySelectorAll("#board .ticket").length]); ok(held===8&&r[0]==="o1"&&r[1]===8,"누르는 중에 새 주문이 와도 누른 주문이 완료됨",[held,...r]);
  // 카드가 막 밀려온 자리: 다른 기기에서 첫 카드를 완료하자마자 그 자리를 누름
  await W(t,500); await t.evaluate(()=>{DB.writes=[];}); const [x2,y2]=await mid(t,t.locator("#board .donebtn").first()); await t.evaluate(()=>{const id=sorted(orders.filter(o=>!o.done.sandwich))[0].id; DB.put(id,Object.assign({},DB.docs.get(id),{done:{salad:false,sandwich:true}}));}); await t.mouse.click(x2,y2); await W(t,80);
  r=await t.evaluate(()=>[DB.writes.length,$("toast").textContent]); ok(r[0]===0&&/막 바뀌어서/.test(r[1]),"막 밀려 온 카드는 안 눌림",r);
  await W(t,450); await t.mouse.click(x2,y2); await W(t,80); ok(await t.evaluate(()=>DB.writes.length)===1,"잠깐 뒤에는 바로 눌림");
  r=await t.evaluate(()=>{const a=$("doneBoard").children.length; $("doneWrap").open=true; return a;}); await W(t,80); const dn=await t.evaluate(()=>$("doneBoard").children.length); ok(r===0&&dn===3,"다 만든 주문: 접혀 있으면 안 그리고, 펼치면 나옴",[r,dn]);
  ok(!t.errs.length,"태블릿 오류 없음",t.errs);

  // 카운터
  const c=await page("counter");
  await c.evaluate(()=>{pickDept({org:"동구청",name:"총무과"}); $("memo").value="수저 열 개"; window.y0=$("menuGrid").getBoundingClientRect().top; ["울산광역시 시설관리공단 체육팀","현대중공업 협력사 식당","큰마을 저수지 관리실"].forEach((d,i)=>DB.put("d"+i,mk(40+i,{org:"기타",dept:d,createdAt:Date.now()+i})));}); await W(c,80);
  r=await c.evaluate(()=>[$("menuGrid").getBoundingClientRect().top-y0,$("memo").value,orders.length]); ok(r[0]===0&&r[1]==="수저 열 개"&&r[2]===9,"주문 적는 중 새 주문이 와도 메뉴 칸 자리 그대로",r);
  await c.evaluate(()=>resetForm()); await c.evaluate(()=>render()); ok(await c.evaluate(()=>/협력사 식당/.test($("deptRecent").textContent)),"다 적고 나면 '최근' 줄이 새로워짐");
  const del=c.locator("#orderList .orow button",{hasText:"주문 취소"}).first(); [x,y]=await mid(c,del); await W(c,400); await c.mouse.dblclick(x,y,{delay:20}); await W(c,150);
  r=await c.evaluate(()=>[DB.writes.filter(w=>w[1]==="delete").length,confirmId!=null]); ok(r[0]===0,"주문 취소를 더블클릭해도 안 지워짐",r);
  await W(c,500); [x,y]=await mid(c,c.locator("#orderList .orow button",{hasText:"정말 지울까요"}).first()); await c.mouse.click(x,y); await W(c,120); ok(await c.evaluate(()=>DB.writes.filter(w=>w[1]==="delete").length)===1,"천천히 한 번 더 누르면 지워짐");
  // 기기에는 전화 주문만 있을 때: 모자란 금액을 먼저 보여 주지 않음
  r=await c.evaluate(async()=>{const d=daysAgo(1); DB.docs.set("y1",mk(1,{day:d,total:10000})); DB.docs.set("y2",mk(2,{day:d,total:20000,src:"배민"})); DB.cached=()=>[...DB.docs].filter(([,o])=>!o.src); DB.lag=300;
    $("sumOverlay").hidden=false; const w=ms=>new Promise(r=>setTimeout(r,ms)), see=[]; setSumDay(d); for(let i=0;i<5;i++){await w(100); see.push($("sumTop").textContent.slice(0,16));} closeSummary(); return [...new Set(see)];});
  ok(r.length===2&&/불러오는/.test(r[0])&&/2건 · 30,000/.test(r[1]),"지난 날 요약: 저장소 확인 전에는 모자란 금액을 안 보여 줌",r);
  // Esc 는 맨 위 창부터, 아래 알림 글은 단추를 안 막음
  r=await c.evaluate(()=>{openOpt({name:"햄에그샌드위치",base:6000,st:"sandwich",groups:MENU_IDX["햄에그샌드위치"].groups},null); openPeak("stop"); document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); return [$("peakOverlay").hidden,$("optOverlay").hidden,getComputedStyle($("toast")).pointerEvents];}); ok(r.join()==="true,false,none","Esc 는 맨 위 창만 닫고, 알림 글은 단추를 안 막음",r);
  // 재료 이름 적는 중 다른 기기에서 고침
  await c.evaluate(()=>{$("peakOverlay").hidden=true; $("optOverlay").hidden=true; shopRef={set:async()=>{}}; openShop();}); const inp=c.locator("#shopPlaces .sadd input").nth(1); await inp.click(); await c.keyboard.type("양상추"); r=await c.evaluate(()=>{shop=JSON.parse(JSON.stringify(shop)); renderShop(); const e=document.activeElement; return [e.value,e.dataset.p];}); ok(r.join()==="양상추,hanaro","재료 적는 중 다시 그려도 글자·커서 그대로",r);
  await c.keyboard.press("Enter"); r=await c.evaluate(()=>[shop.places[1].items.some(i=>i.n==="양상추"),[...document.querySelectorAll("#shopPlaces .sadd input")].every(i=>!i.value)]); ok(r.every(Boolean),"더하면 칸이 비워짐",r);
  ok(!c.errs.length,"카운터 오류 없음",c.errs);
  await b.close(); srv.close(); console.log(fails.length?`\n실패 ${fails.length}건`:"\n모두 성공"); process.exit(fails.length?1:0);
})().catch(e=>{console.error(e); process.exit(1);});
