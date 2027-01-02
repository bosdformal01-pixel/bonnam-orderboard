// 배달앱 주문이 조용히 사라지지 않는지 (2027-01): 두 장 붙음·끊김·로그인 전·저장 실패·그림 전표·바로 끄기 같은 일을 실제 받는 길(relayGot)로 돌려 봐요.
//   node tests/relay-miss.js        (진짜 프린터·저장소는 안 써요. 시나리오마다 새 창, 한꺼번에 돌려서 15초쯤)
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.argv[2]||path.join(__dirname,'..'), PORT=+(process.env.PORT||8798);
const srv=http.createServer((q,s)=>{let p=path.join(ROOT,q.url.split('?')[0].split('#')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.statusCode=404;s.end();return;}s.end(d);});}).listen(PORT);

function setup(){ // 가짜 COM4 + 가짜 저장소 (저장한 주문은 0.15초 뒤에 목록에 떠요)
  window.com4=[]; window.adds=0;
  const port={writable:null,readable:null,open:async function(){if(window.printerDead)throw new DOMException("x","NetworkError"); this.writable=new WritableStream({write(c){window.com4.push(...c);}});},close:async function(){this.writable=null;}};
  relay.on=true; relay.tx=port; serPort=port; relay.last=0; orders=[]; let n=0;
  window.store={add:async body=>{if(window.addFail)throw new Error("x"); window.adds++; const id="t"+(++n); setTimeout(()=>{orders=orders.concat(Object.assign({id},JSON.parse(JSON.stringify(body)))); render();},150); await sleep(200); return {id};},
    doc:id=>({update:async u=>{orders=orders.map(o=>o.id===id?Object.assign({},o,u):o); render();}}),where:()=>({get:async()=>({docs:[]}),onSnapshot:()=>()=>{}})};
  col=window.store;
  const num=v=>v.toLocaleString("ko-KR"), L=(s,w)=>" ".repeat(Math.max(0,w-cw(s)))+s, D="-".repeat(40);
  window.enc=(t,cut)=>{const m=ksMap(), b=[0x1b,0x40]; for(const c of t){if(c==="\n"){b.push(13,10);continue;} const k=c.charCodeAt(0); if(k<128)b.push(k); else b.push(...(m.get(c)||[63]));} return b.concat(cut||[0x1b,0x69]);};
  window.cp=(no,items,memo)=>["coupang eats    [고객용]",D,"      "+no,"","    사장님 쿠팡이츠로 대박나세요!",D,"메뉴                       수량     금액",D,...items.map(([n,q,p])=>n+" ".repeat(27-cw(n))+L(String(q),4)+L(num(p*q),9)),D,"주문금액"+L(num(items.reduce((s,i)=>s+i[1]*i[2],0)),32),D,"요청사항: "+(memo||"수저포크X"),"거래일시: 2027-01-01 18:29:00",""].join("\n");
  window.feed=async b=>{for(let i=0;i<b.length;i+=64)relayGot(new Uint8Array(b.slice(i,i+64)));};
  window.until=async(f,ms)=>{for(let t=0;t<(ms||9000);t+=100){if(f())return true; await sleep(100);} return false;};
  window.miss=()=>$("relayMiss").hidden?"":$("relayMiss").innerText;
  window.MA=[["햄에그샌드위치",2,6500],["아메리카노",1,3000]]; window.MB=[["복남이샐러드",1,8500]];
  window.sum=()=>orders.map(o=>o.src+":"+o.appNo+":#"+o.no+":"+o.items.map(i=>i.name+"*"+i.qty).join("+")+(o.check?"!":"")).join(" / ");
}
const CASES={
  "쿠팡이츠 두 장이 붙어 옴 → 주문 둘, 번호 다름, 종이는 그대로":async()=>{const b=enc(cp("AAA111",MA)).concat(enc(cp("BBB222",MB))); await feed(b); await until(()=>orders.length>1); await sleep(600);
    return [sum(),com4.length===b.length,miss()].join("|")==="쿠팡이츠:AAA111:#1:햄에그샌드위치*2+아메리카노*1 / 쿠팡이츠:BBB222:#2:복남이샐러드*1|true|"||[sum(),com4.length,miss()];},
  "전표가 3초 끊겼다 이어짐 → 온전한 주문 하나":async()=>{const b=enc(cp("AAA111",MA)), k=b.length>>1; await feed(b.slice(0,k)); await sleep(3000); await feed(b.slice(k)); await until(()=>orders.length); await sleep(3000);
    return sum()==="쿠팡이츠:AAA111:#1:햄에그샌드위치*2+아메리카노*1"||sum();},
  "자르기 명령이 없는 전표도 들어옴":async()=>{await feed(enc(cp("AAA111",MA),[10])); await until(()=>orders.length); return sum()==="쿠팡이츠:AAA111:#1:햄에그샌드위치*2+아메리카노*1"||sum();},
  "전표가 영영 끊김 → 경고가 남고, 다시 뽑으면 고쳐짐":async()=>{const b=enc(cp("AAA111",MA)), k=Math.floor(b.length*.66); await feed(b.slice(0,k)); await until(()=>orders.length,14000); await sleep(300); const s1=sum(), m1=miss(), old=$("toast").textContent;
    await sleep(4000); const still=miss(); await feed(b); await until(()=>!orders[0].check); await sleep(200);
    return (/!$/.test(s1)&&/AAA111.*종이 전표/.test(m1)&&still===m1&&sum()==="쿠팡이츠:AAA111:#1:햄에그샌드위치*2+아메리카노*1"&&miss()===""&&!!orders[0].editedAt)||[s1,m1,sum(),miss()];},
  "새로고침 직후 (로그인 전) 온 주문 → 로그인하면 들어감":async()=>{col=null; await feed(enc(cp("AAA111",MA))); await sleep(4000); col=store; await until(()=>orders.length); return sum().startsWith("쿠팡이츠:AAA111:#1")||sum();},
  "로그인이 오래 안 됨 → 경고, 그래도 안 버림":async()=>{col=null; await feed(enc(cp("AAA111",MA))); await until(()=>miss(),13000); const m=miss(); col=store; await until(()=>orders.length); return (/로그인/.test(m)&&adds===1)||[m,adds];},
  "오늘 주문 목록이 늦게 옴 → 번호 이어지고 같은 전표는 또 안 들어감":async()=>{dbReady=true; firstSnap=true; await feed(enc(cp("AAA111",MA)).concat(enc(cp("BBB222",MB)))); await sleep(2500);
    orders=[{id:"old",no:7,src:"쿠팡이츠",appNo:"AAA111",from:"relay",total:16000,sig:slipSig({items:MA.map(([name,qty])=>({name,qty}))}),items:[],createdAt:Date.now(),done:{}}]; firstSnap=false; await until(()=>orders.length>1); await sleep(600);
    return (adds===1&&orders[1].appNo==="BBB222"&&orders[1].no===8)||[adds,sum()];},
  "저장 실패 → 경고가 남음":async()=>{addFail=true; await feed(enc(cp("AAA111",MA))); await until(()=>miss()); const m=miss(); await sleep(4000); const bell=bellNotes.some(n=>/AAA111/.test(n.text)); $("relayMiss").querySelector("button").click(); return (/AAA111.*직접 넣어/.test(m)&&bell&&miss()==="")||[m,bell,miss()];},
  "그림으로만 된 전표 → 경고, 주문은 안 만듦":async()=>{await feed([0x1b,0x40,0x1d,0x76,0x30,0,48,0,40,0,...Array(1920).fill(0x1b),0x1b,0x69]); await until(()=>miss()); return (/그림/.test(miss())&&adds===0)||[miss(),adds];},
  "읽다가 오류 → 그래도 '전표 확인 필요'로 들어옴":async()=>{const keep=window.parseSlip; window.parseSlip=()=>{throw new Error("x");}; await feed(enc(cp("AAA111",MA))); await until(()=>orders.length); window.parseSlip=keep; return (/전표 확인 필요/.test(sum())&&/오류/.test(miss()))||[sum(),miss()];},
  "받자마자 받기를 끔 → 그래도 들어옴":async()=>{await feed(enc(cp("AAA111",MA))); await relayStop(false); await until(()=>orders.length,3000); return sum().startsWith("쿠팡이츠:AAA111")||sum();},
  "프린터가 안 됨 → 경고가 남음 (주문판엔 들어옴)":async()=>{printerDead=true; await feed(enc(cp("AAA111",MA))); await until(()=>orders.length); const ok=orders.length===1; await until(()=>miss(),28000); return (ok&&/종이로 안 나왔어요/.test(miss()))||[sum(),miss()];},
  "네이버 머리글이 바뀜 → 버리지 않음":async()=>{await feed(enc(["              픽업번호 : 3","유형 : 포장주문","주문접수시간 : 2027-01-01 15:47:11","-".repeat(42),"ITEM                       QTY     PRICE","-".repeat(42),"new//햄에그샌드위치            2  13,000","-".repeat(42),"합계                              13,000",""].join("\n"),[0x1d,0x56,0x42,0])); await until(()=>orders.length); await sleep(300);
    return (/^네이버:픽업 3 \(15:47\):#1:햄에그샌드위치\*2!$/.test(sum())&&/모양이 바뀐/.test(miss()))||[sum(),miss()];},
  "같은 전표 다시 뽑기 → 한 번만 / 같은 번호 다른 주문 → 안 버리고 경고":async()=>{await feed(enc(cp("AAA111",MA))); await until(()=>orders.length); await feed(enc(cp("AAA111",MA))); await sleep(2500); const n1=orders.length; await feed(enc(cp("AAA111",MB))); await until(()=>orders.length>1); await sleep(200);
    return (n1===1&&orders.length===2&&/같은 번호/.test(orders[1].check)&&orders[1].no===2)||[n1,sum()];},
  "취소 전표 → 새 주문으로 안 넣고 알려 줌":async()=>{await feed(enc(cp("AAA111",MA))); await until(()=>orders.length); await feed(enc("coupang eats    [주문취소]\n"+cp("AAA111",MA).split("\n").slice(1).join("\n"))); await until(()=>miss()); return (orders.length===1&&/AAA111.*취소/.test(miss()))||[sum(),miss()];},
  "요청에 다른 앱 이름이 있어도 앱을 안 헷갈림":async()=>{await feed(enc("배달 주문전표\n주문번호 : T1AB00001234\n"+"-".repeat(42)+"\n요청사항:\n가게 : 쿠팡이츠보다 여기가 좋아요 요기요 메뉴 수량 확인\n"+"-".repeat(42)+"\n메뉴                          수량    금액\n"+"-".repeat(42)+"\n햄에그샌드위치                   2  13,000\n"+"-".repeat(42)+"\n주문금액                         2  13,000\n")); await until(()=>orders.length);
    return sum()==="배민:T1AB00001234:#1:햄에그샌드위치*2"||sum();},
  "QR·돈통 명령 속 숫자를 자르기로 안 봄":async()=>{const t=enc(cp("AAA111",MA)), k=200, qr=[0x1d,0x28,0x6b,7,0,49,80,48,0x1b,0x69,0x1d,0x56], b=t.slice(0,-2); let at=b.lastIndexOf(10,b.length-60)+1; const c=b.slice(0,at).concat(qr,[0x1b,0x70,0,0x32,0xfa],b.slice(at),[0x1b,0x69]); await feed(c); await until(()=>orders.length); await sleep(500);
    return sum()==="쿠팡이츠:AAA111:#1:햄에그샌드위치*2+아메리카노*1"||sum();}
};
(async()=>{
  const b=await chromium.launch(), only=process.env.ONLY, list=Object.entries(CASES).filter(([k])=>!only||k.includes(only)); let bad=0;
  await Promise.all(list.map(async([name,f])=>{
    const pg=await (await b.newContext({viewport:{width:1100,height:900}})).newPage(), errs=[]; pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(/gstatic/,r=>r.abort()); await pg.goto(`http://localhost:${PORT}/index.html#counter`); await pg.waitForTimeout(500); await pg.evaluate(setup);
    let r; try{r=await pg.evaluate(f);}catch(e){r=String(e.message).slice(0,300);}
    if(errs.length)r=["페이지 오류",errs,r];
    if(r!==true)bad++; console.log((r===true?"성공 ":"실패 ")+name+(r===true?"":"\n    "+JSON.stringify(r)));
    if(process.env.SHOT&&only){await pg.screenshot({path:process.env.SHOT});}
  }));
  console.log(bad?`\n${bad}개 실패`:`\n${list.length}개 모두 성공`); await b.close(); srv.close(); process.exit(bad?1:0);
})();
