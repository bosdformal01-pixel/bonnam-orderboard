// 백업·되살리기 시험 (2027-01-02): 인터넷이 끊겼거나 저장소가 비었을 때도 좋은 백업이 남는지, 되살리기가 거짓말을 안 하는지 봐요.
//   node tests/backup.js
// 저장소(Firebase)와 백업 폴더는 가짜를 써요. 실제 주문은 건드리지 않아요.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.argv[2]||path.join(__dirname,'..'), PORT=+(process.env.PORT||8792);
const srv=http.createServer((q,s)=>{let p=path.join(ROOT,q.url.split('?')[0].split('#')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.statusCode=404;s.end();return;}s.end(d);});}).listen(PORT);
const fails=[]; const ok=(c,m)=>{console.log((c?"성공 ":"실패 ")+m); if(!c)fails.push(m);};
(async()=>{
  const b=await chromium.launch(), pg=await b.newPage({viewport:{width:1100,height:800}}); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>d.accept());
  await pg.route(/gstatic|googleapis|firebaseapp/,r=>r.abort());
  await pg.goto(`http://localhost:${PORT}/index.html#counter`); await pg.waitForTimeout(600);
  const r=await pg.evaluate(async()=>{
    const out={}, files={}, db={}, dep={}; let net=true, bell=[];
    // 가짜 저장소: 끊기면 그냥 get() 은 이 컴퓨터에 남은 일부만 (진짜 Firestore 처럼), source:"server" 는 오류
    const off=()=>Object.assign(new Error("offline"),{code:"unavailable"});
    const snap=(l)=>({docs:l.map(([id,v])=>({id,data:()=>v,metadata:{},ref:ref(db,id)}))});
    const ref=(t,id)=>({get:async o=>{if(!net&&o&&o.source==="server")throw off(); return {exists:id in t,data:()=>t[id]};},set:v=>net?new Promise(r=>{t[id]=v;r();}):new Promise(()=>{}),update:async u=>{Object.keys(u).forEach(k=>{if(u[k]==="__del")delete t[id][k]; else t[id][k]=u[k];});}});
    const q=(f)=>({where:(k,op,v)=>q(o=>f(o)&&(op==="=="?o[k]===v:op===">="?o[k]>=v:op==="<="?o[k]<=v:op==="<"?o[k]<v:o[k]>v)),get:async o=>{const l=Object.entries(db).filter(([,v])=>f(v)); if(net)return snap(l); if(o&&o.source==="server")throw off(); return snap(l.slice(0,2));},onSnapshot:()=>()=>{}});
    col=Object.assign(q(()=>true),{doc:id=>ref(db,id)}); deptCol={doc:id=>ref(dep,id)}; dbReady=true; subDay=today();
    window.firebase={firestore:{FieldValue:{delete:()=>"__del"}}};
    bkDir={name:"시험",queryPermission:async()=>"granted",entries:async function*(){for(const n of Object.keys(files))yield [n,{kind:"file"}];},removeEntry:async n=>{delete files[n];},
      getFileHandle:async(n,o)=>{if(!(n in files)&&!(o&&o.create))throw Object.assign(new Error("x"),{name:"NotFoundError"}); return {getFile:async()=>({text:async()=>files[n]}),createWritable:async()=>{let t="";return {write:async x=>{t+=x;},close:async()=>{files[n]=t;}};}};}}; bkPerm="ok";
    const day=today(), F="주문판_백업_"+day+".json", J=n=>JSON.parse(files[n]), mk=(i,m)=>Object.assign({day,createdAt:Date.now()+i,no:i+1,org:"동구청",dept:"총무과",kind:"포장",items:[{name:"햄에그샌드위치",qty:1,st:"sandwich",unit:6000,opts:[]}],total:6000,done:{}},m);
    const load=()=>{orders=Object.entries(db).filter(([,o])=>o.day===day).map(([id,o])=>Object.assign({id},o)); bkDepts=Object.entries(dep).map(([id,data])=>({id,data}));}, tick=async()=>{bkLastSig=""; await bkTick();}, got=(o,r,d)=>Object.assign(bkGot,{o,r,d});
    for(let i=0;i<12;i++)db["t"+i]=mk(i,i===3?{from:"relay",src:"배민",addr:"시험로 1",phone:"050",raw:"글"}:{}); dep._ledger={acc:[],pays:[]}; dep._menu={add:[],ch:[],opts:[]};
    const pm=monStart(1).slice(0,7); for(let i=0;i<9;i++)db["p"+i]=mk(i,{day:pm+"-1"+i,from:"relay",addr:"시험로 1",raw:"글"}); bkLS("bn_bkmon",pm); bkLS("bn_bkprune",day);
    // 1) 다 받기 전에는 안 쓰기 → 다 받으면 쓰기
    load(); got(true,true,false); await tick(); out.early=F in files; got(true,true,true); await tick(); out.first=[J(F).orders.length,J(F).depts.length,J(F).orders.some(o=>o.addr)];
    // 2) 몇 건 취소는 보통 일, 통째로 비면 없어지기 전 파일 지키기
    delete db.t0; load(); await tick(); out.cancel=[J(F).orders.length,Object.keys(files).filter(n=>/지키기/.test(n)).length];
    const keep=Object.assign({},db); ["t1","t2","t3","t4","t5","t6","t7"].forEach(k=>delete db[k]); delete dep._ledger; load(); const b0=bellNotes.length; await tick();
    const kn=Object.keys(files).filter(n=>/지키기/.test(n)); out.wipe=[J(F).orders.length,kn.length,kn[0]?J(kn[0]).orders.length:0,kn[0]?J(kn[0]).depts.length:0,bellNotes.length-b0];
    // 3) 되살리기: 저장소에 없는 것만, 체크를 끈 것은 빼고, 끊기면 '모두 있어요' 라고 안 하기
    const wait=async f=>{for(let i=0;i<200&&!f();i++)await new Promise(r=>setTimeout(r,20));}, pick=async()=>{bkReadFile(new File([files[kn[0]]],kn[0])); await wait(()=>bkFile&&(bkFile.missing||bkFile.fail)); renderBk();}, text=()=>$("bkBody").textContent;
    net=false; await pick(); out.offText=[/모두 저장소에 있어요/.test(text()),/맞춰 보지 못했어요/.test(text())];
    net=true; bkFile=null; await pick(); out.miss=bkFile.missing.length; const box=[...document.querySelectorAll('#bkBody input[type=checkbox]')]; out.boxes=box.length; box[0].click(); await bkRestoreOrders(); load(); out.restored=[Object.keys(db).filter(k=>/^t/.test(k)).length,"t1" in db,db.t2.total,"id" in db.t2];
    await bkRestoreLedger(); out.led="_ledger" in dep; const names=[...document.querySelectorAll("#bkBody button")].map(x=>x.textContent); out.btn=["외상 장부","메뉴·가격"].every(t=>names.some(n=>n.includes(t)));
    // 4) 끊겼을 때: 달·전체 백업은 모자란 파일을 안 만들고, 되살리기는 안 멈춰요
    net=false; bkLS("bn_bkmon",""); await bkMonth(pm).catch(()=>{}); await bkFull(true).catch(()=>{}); out.off=[Object.keys(files).filter(n=>/월백업|전체백업/.test(n)).length,bkLS("bn_bkmon")];
    const t0=Date.now(); delete db.t5; bkFile.missing=["t5"]; bkFile.skip.clear(); await bkRestoreOrders(); out.hang=Date.now()-t0<4500;
    net=true; await bkMonth(pm); await bkFull(true); const mf=J("주문판_월백업_"+pm+".json"), ff=J("주문판_전체백업_"+day+".json"); out.month=[mf.orders.length,mf.orders.some(o=>o.addr||o.raw)]; out.full=[ff.orders.length===Object.keys(db).length,ff.orders.filter(o=>o.addr).length];
    // 5) 지난 날 백업 파일에서 배달앱 손님 주소·전화 지우기, 오늘 파일은 그대로, 30일 지난 파일 지우기
    const y=daysAgo(1), yf="주문판_백업_"+y+".json"; files[yf]=JSON.stringify({orders:[mk(1,{id:"a",day:y,from:"relay",addr:"시험로 1",phone:"050",raw:"글"}),mk(2,{id:"b",day:y,phone:"010",memo:"그대로"})],depts:[{id:"_ledger",data:{}}]}); files["주문판_백업_"+daysAgo(40)+".json"]="{}"; files["주문판_지키기_"+daysAgo(40)+"_1200.json"]="{}"; files["남의파일.json"]="x";
    bkLS("bn_bkscrub",y); await tick(); await bkPrune(); const yo=J(yf); out.scrub=[!!(yo.orders[0].addr||yo.orders[0].phone||yo.orders[0].raw),yo.orders[1].phone,yo.orders.length,yo.depts.length,J(F).orders.some(o=>o.addr)]; out.prune=[Object.keys(files).filter(n=>n.includes(daysAgo(40))).length,"남의파일.json" in files];
    // 6) 저장소의 지난 날 손님 주소 지우기: 끊겼으면 '했다'고 안 적고, 연결되면 지워요
    db.old=mk(1,{day:y,from:"relay",addr:"시험로 1",phone:"050",raw:"글"}); localStorage.removeItem("bn_relayclean2"); relayCleaned=""; net=false; relayClean(); await new Promise(r=>setTimeout(r,30)); out.cleanOff=localStorage.getItem("bn_relayclean2"); net=true; relayClean(); await new Promise(r=>setTimeout(r,30)); out.cleanOn=["addr" in db.old,"raw" in db.old,localStorage.getItem("bn_relayclean2")===day,db.t3?!!db.t3.addr:null];
    return out;
  });
  const eq=(a,v,m)=>ok(JSON.stringify(a)===JSON.stringify(v),m+" ("+JSON.stringify(a)+")");
  eq(r.early,false,"주문·장부를 다 받기 전엔 백업 파일을 안 써요"); eq(r.first,[12,2,true],"하루 백업: 오늘 주문 12건 + 문서 2개, 오늘 배달 주소 그대로");
  eq(r.cancel,[11,0],"한 건 취소: 보통대로 덮어써요"); eq(r.wipe,[4,1,11,2,1],"주문 7건·외상 장부가 한꺼번에 없어짐: 없어지기 전 파일을 따로 남기고 🔔 알림");
  eq(r.offText,[false,true],"끊긴 채 되살리기: '모두 있어요' 라고 안 하고 못 맞춰 봤다고 알려요"); eq([r.miss,r.boxes],[7,7],"없어진 주문 7건을 찾아 목록으로");
  eq(r.restored,[10,false,6000,false],"체크를 끈 주문만 빼고 6건 되살림"); eq([r.led,r.btn],[true,true],"외상 장부 되돌리기, 메뉴·가격 되돌리기 단추");
  eq(r.off,[0,""],"끊겼을 때 달·전체 백업: 모자란 파일을 안 만들고 다음에 다시"); eq(r.hang,true,"끊겼을 때 되살리기가 멈추지 않음");
  eq(r.month,[9,false],"달 백업: 그 달 9건, 배달앱 손님 주소 없음"); eq(r.full,[true,1],"전체 백업: 모든 주문, 주소는 오늘 배달 것만");
  eq(r.scrub,[false,"010",2,1,true],"지난 날 백업 파일: 배달앱 손님 주소·전화만 지우고 나머지는 그대로"); eq(r.prune,[0,true],"30일 지난 백업은 지우고 다른 파일은 안 건드림");
  eq(r.cleanOff,null,"끊겼을 때: 손님 주소 지우기를 한 걸로 안 적음"); eq(r.cleanOn,[false,false,true,true],"연결되면 지난 날 것만 지움");
  // 7) 진짜 subscribe() 가 '다 받았다'(bkGot) 표시를 하는지: 빠지면 백업이 조용히 멈춰요 (다른 수정과 합칠 때 빠지지 않게 지켜요)
  const sub=await pg.evaluate(async()=>{
    const cbs=[], q={where:()=>q,onSnapshot:(a,b)=>{cbs.push(typeof a==="function"?a:b); return ()=>{};}}, s={docs:[],metadata:{fromCache:false},docChanges:()=>[]};
    col=deptCol=q; Object.assign(bkGot,{o:true,r:true}); subscribe(); const before=[bkGot.o,bkGot.r]; cbs.forEach(f=>f(s)); return [before,[bkGot.o,bkGot.r]];});
  eq(sub,[[false,false],[true,true]],"주문·예약 목록을 받으면 백업을 시작해요");
  const esc=await pg.evaluate(()=>{const mk=s=>slipBytes({id:"z",day:today(),createdAt:1,no:1,org:"기타",dept:"과"+s,kind:"배달",memo:s,items:[{name:"메뉴"+s,qty:1,unit:1,st:"both",opts:[{g:"a",v:s}],note:s}],total:1,addr:s,phone:s}); const n=x=>[...x].filter(c=>c<32&&c!==10).length; return [n(mk("")),n(mk("\x1bp\x00\x1dV\x00"))];});
  ok(esc[0]===esc[1],"이름에 섞인 프린터 명령 글자는 프린터로 안 보내요 ("+esc+")");
  ok(!errs.length,"화면 오류 없음"+(errs.length?" — "+errs.join(" | "):""));
  await b.close(); srv.close(); console.log(fails.length?"실패 "+fails.length+"개":"모두 성공"); process.exit(fails.length?1:0);
})().catch(e=>{console.error("시험이 멈췄어요:",e.message); process.exit(1);});
