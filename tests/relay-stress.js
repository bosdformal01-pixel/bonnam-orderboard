// 배달앱 전표 험하게 다루기 (2027-01): 배민(새·옛)·쿠팡이츠·요기요·네이버 전표를 수만 장 만들어
//   줄바꿈·긴 이름·수량·옵션·할인·배달비·글자 깨짐·끊김·두 장 붙음·머리글 바뀜을 섞어서 읽어 봐요.
//   node tests/relay-stress.js . 6000        (모양마다 6000장. SEED=아무숫자 로 다른 전표)
// 규칙 두 가지:
//   ① 지금 쓰는 모양(known)은 모두 똑같이 읽고, 경고도 없어야 해요 (괜한 경고 금지)
//   ② 모양이 바뀌거나 깨진 전표는 '똑같이 읽거나' '경고가 뜨거나' 둘 중 하나. 조용히 틀리면 실패예요.
// 글자 읽기만 봐요. 프린터·저장소는 안 써요.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.argv[2]||path.join(__dirname,'..'), N=+(process.argv[3]||3000), PORT=+(process.env.PORT||8795), SEED=+(process.env.SEED||20270101);
const srv=http.createServer((q,s)=>{let p=path.join(ROOT,q.url.split('?')[0].split('#')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.statusCode=404;s.end();return;}s.end(d);});}).listen(PORT);

// ---------- 크롬 안에서 도는 부분 ----------
function lab([kinds,N,SEED]){
  let seed=0; const rnd=()=>{seed=(seed*1103515245+12345)%2147483648; return seed/2147483648;};
  const pick=a=>a[Math.floor(rnd()*a.length)], ri=(a,b)=>a+Math.floor(rnd()*(b-a+1));
  const num=v=>v.toLocaleString("ko-KR"), sp=n=>" ".repeat(Math.max(0,n)), L_=(s,w)=>sp(w-cw(s))+s;
  const ns=s=>String(s).replace(/\s/g,"");
  const cutAt=(s,w)=>{let a="",n=0;for(const c of s){if(n+cw(c)>w)break;a+=c;n+=cw(c);}return [a,s.slice(a.length)];};
  const wrapAt=(s,w)=>{const r=[]; let t=s; do{const [a,b]=cutAt(t,w); r.push(a); t=b;}while(t); return r;}; // 세 줄까지도 넘어가요
  // ---- 주문 만들기: 주문판 메뉴 + 배달앱에만 있는 메뉴 ----
  const BOARD=Object.keys(MENU_IDX).filter(n=>MENU_IDX[n].base>0), OPT=new Map(BOARD.map(n=>[n,(MENU_IDX[n].groups||[]).flatMap(g=>G[g]?G[g].o.map(o=>o[0]):[])]));
  const ODD=[["리뷰이벤트 쿠키",0],["콜라 500ml",2000],["사이다 1.25L",3000],["1+1 아메리카노",3500],["3색 샐러드",9000],["샌드위치 3종 모음",19000],["(신메뉴) 불닭 샌드위치",8800],["제로콜라 355",2000],["[베스트] 복남이샐러드",8500],["배달 전용 도시락",12000]];
  const OO=["치즈 2장 추가","기본 뚱샌드","소스 1+1","맵기 3단계","500ml","수저 2개","양상추 많이","할인 쿠폰 음료","총각김치 추가","계란 1개 추가","샷 2","리뷰 참여할게요"];
  function order(){
    const items=[], n=pick([1,1,2,2,3,4,6]);
    for(let k=0;k<n;k++){
      const odd=rnd()<0.15, [nm,p]=odd?pick(ODD):(b=>[b,MENU_IDX[b].base])(pick(BOARD));
      const src=odd?OO:OPT.get(nm).concat(rnd()<0.3?OO:[]), os=[];
      for(let j=0,J=pick([0,0,1,2,3,5]);j<J&&src.length;j++){const v=pick(src); if(!os.some(o=>o[0]===v))os.push([v,pick([0,0,0,500,700,1000,2500])]);}
      let name=nm; if(!odd&&rnd()<0.15)name="[new] "+name; if(!odd&&rnd()<0.15)name+=" (1인분)";
      items.push({name,q:pick([1,1,1,2,3,10,12]),p,opts:os});
    }
    const food=items.reduce((s,i)=>s+(i.p+i.opts.reduce((t,o)=>t+o[1],0))*i.q,0);
    return {items,food,fee:pick([0,2000,3500]),id:String(ri(1000,9999)),code:Array.from({length:6},()=>pick([..."ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"])).join("")};
  }
  // ---- 앱마다 전표 글자 ----
  const D="-".repeat(42), C="-".repeat(40);
  const MEMO=["요청사항 없음","문 앞에 놔주세요","소스는 따로 2개 주세요","빨리요 (급해요)","양파 빼 주세요 010 아님","수저 3"];
  const F={
    "배민새":(o,x)=>{ // 2026-12 배민주문접수
      const T="T2IP0000"+o.id, L=["[고객용]","               배달 주문전표              ","","             주문번호: "+o.id.split("").join(" "),"","결제방식: 결제완료",D,"배달주소: (지번) 시험시 시험구 시험동 1-1 101호","        (도로명) 시험시 시험구 시험로 1 101호","연락처: 0507-0000-0000",D,"요청사항:","(라이더) 문 앞에 두고 초인종 눌러주세요.","(가게) "+o.memo,"수저포크 O",D,x.head||"주문내역                    수량  금액(원)",D];
      o.items.forEach(it=>{const [a,...b]=wrapAt(it.name,28); L.push(a+sp(30-cw(a))+String(it.q).padStart(2)+L_(num(it.p*it.q),10),...b);
        it.opts.forEach(([v,p])=>{const r=" +"+num(p*it.q), l="└ "+v; if(cw(l)+cw(r)<=42)L.push(l+sp(42-cw(l)-cw(r))+r); else{const [a,b]=cutAt(l,42-cw(r)); L.push(a+sp(42-cw(a)-cw(r))+r,"  "+b);}});});
      const c=o.items.reduce((s,i)=>s+i.q,0), off=x.off||0;
      L.push(D,"주문금액"+L_(String(c),23)+L_(num(o.food),11)); if(off)L.push(D,"할인금액"+L_("-"+num(off),34),"└ 즉시할인"+L_("-"+num(off),32));
      L.push(D,"배달팁"+L_(num(o.fee),36),"└ 기본 배달팁"+L_(num(o.fee),29),D,"총 결제금액"+L_(num(o.food+o.fee-off),31),D,"주문가게: 복남이 샌드 (가게번호: 00000000)","주문번호: "+T,"주문일시: 2027. 1. 1 오후 3:41:56",D,"");
      return {L,no:T,src:"배민"};},
    "배민옛":(o,x)=>{
      const T="T1AB0000"+o.id, L=["배달 주문전표","주문번호 : "+T,D,"배달주소 : 시험시 시험구 시험로 1","안심번호 : 050-1234-5678","안심번호는 주문접수 후 최대 3시간 동안 유","효합니다.",D,"요청사항:","가게 : "+o.memo,"배달 : 문 앞에 놔주세요.",D,x.head||"메뉴"+L_("수량    금액",38),D];
      const ln=(l,q,a)=>{const r=(q!=null?L_(String(q),4):"    ")+L_(a,8); if(cw(l)+cw(r)+1>42)return [l,L_(r,42)]; return [l+sp(42-cw(l)-cw(r))+r];};
      o.items.forEach(it=>{const [a,b]=cutAt(it.name,42); if(b)L.push(a); L.push(...ln(b||a,it.q,num(it.p*it.q))); it.opts.forEach(([v,p])=>L.push(...ln(" └ "+v,null,num(p*it.q))));});
      const c=o.items.reduce((s,i)=>s+i.q,0), off=x.off||0;
      L.push(D,...ln("주문금액",c,num(o.food))); if(off)L.push(D,...ln("할인금액",null,"-"+num(off)));
      L.push(D,...ln("배달팁",null,num(o.fee)),D,...ln("총 결제금액",null,num(o.food+o.fee-off)),D,"");
      return {L,no:T,src:"배민"};},
    "쿠팡이츠":(o,x)=>{
      const ln=(l,q,a)=>{const r=L_(String(q),4)+L_(a,9); return l+sp(Math.max(1,40-cw(l)-cw(r)))+r;}, v=x.lay||"oneline";
      const L=["coupang eats    [고객용]",C,"      "+o.code,"","    사장님 쿠팡이츠로 대박나세요!",C,x.head||"메뉴                       수량     금액",C];
      o.items.forEach(it=>{const k=it.name.lastIndexOf(" ");
        if(cw(it.name)+14<=40||v==="oneline"||k<1)L.push(ln(it.name,it.q,num(it.p*it.q)));
        else if(v==="qtynext")L.push(it.name.slice(0,k),ln(it.name.slice(k+1),it.q,num(it.p*it.q)));
        else L.push(ln(it.name.slice(0,k),it.q,num(it.p*it.q)),it.name.slice(k+1));
        it.opts.forEach(([t,p])=>L.push(ln(" + "+t,it.q,num(p*it.q))));});
      const off=x.off||0; L.push(C,"주문금액"+L_(num(o.food),32)); if(off)L.push("할인금액"+L_("-"+num(off),32),"결제금액"+L_(num(o.food-off),32));
      L.push(C,"요청사항: "+o.memo,"거래일시: 2027-01-01 18:29:00","주문매장: 복남이샌드 동구점 (440641)","");
      return {L,no:o.code,src:"쿠팡이츠"};},
    "요기요":(o,x)=>{
      const row=(l,q,a)=>{const [s,...rest]=wrapAt(l,28); return [s+sp(30-cw(s))+String(q)+(a?L_(a,12-String(q).length):""),...rest];};
      const L=["[고객용]","요기요 요기배달 [실속]",D,"주문번호: #"+o.id,"결제방법: 요기요결제완료",D,"요청사항:","수저, 포크 O","가게 사장님께: "+o.memo,D,"배달주소:","(도로명) 시험시 시험구 시험로 1",D,"연락처: 0504-1234-5678",D,x.head||"메뉴명                      수량      가격",D];
      o.items.forEach(it=>{L.push(...row(it.name,it.q,num(it.p*it.q))); it.opts.forEach(([v,p])=>L.push(...row("- "+v,it.q,p?num(p*it.q):"")));});
      const off=x.off||0; L.push("배달료:"+L_(num(o.fee),35)); if(off)L.push("할인:"+L_("-"+num(off),37));
      L.push("[요기패스X 적용 주문]","표기된 배달료는 요기요가 지원합니다.",D,"합계:"+L_(num(o.food+o.fee-off),37),D,"주문매장: 복남이샌드-울산동구점","주문번호: ToToalswkefl-wekr3k","주문일자: 2027년 01월 01일(금) 오후 07:36",D,"");
      return {L,no:"#"+o.id,src:"요기요",nul:true};},
    "네이버":(o,x)=>{
      const ln=(l,q,a)=>{const r=L_(String(q),4)+L_(a,8); return l+sp(Math.max(1,42-cw(l)-cw(r)))+r;};
      const n=+o.id%90+1, L=["              픽업번호 : "+n,"유형 : 포장주문","주문접수시간 : 2027-01-01 15:47:11",D,x.head||"메뉴"+L_("수량    금액",38),D];
      o.items.forEach(it=>{L.push(ln("new//"+it.name,it.q,num(it.p*it.q))); it.opts.forEach(([v,p])=>L.push(ln("  + "+v,it.q,num(p*it.q))));});
      L.push(D,"합계"+L_(num(o.food),38),D,"일회용수저필요 : 예","요청사항 : "+o.memo,"");
      return {L,no:"픽업 "+n+" (15:47)",src:"네이버"};}
  };
  const shopCopy=o=>{const row=(l,q)=>{const [a,...b]=wrapAt(l,38); return [a+sp(41-cw(a))+String(q),...b];};
    return ["[매장용]","요기요",D,"주문번호: #"+o.id,D,"요청사항:","수저, 포크 O","가게 사장님께: "+o.memo,D,"메뉴명                                수량",D,...o.items.flatMap(it=>[...row(it.name,it.q),...it.opts.flatMap(([v])=>row("- "+v,it.q))]),D,"주문일자: 2027년 01월 01일(금) 오후 07:36","배달시간: 2027년 01월 01일(금) 오후 08:51",""];};
  const CUTS=[[0x1b,0x69],[0x1b,0x6d],[0x1d,0x56,0x01],[0x1d,0x56,0x00],[0x1d,0x56,0x42,0x00],[0x1d,0x56,0x41,0x03]];
  const REALCUT={"배민새":[0x1b,0x69],"배민옛":[0x1b,0x69],"쿠팡이츠":[0x1b,0x69],"요기요":[0x1d,0x56,0x01],"네이버":[0x1d,0x56,0x42,0x00]};
  const map=ksMap();
  function bytes(L,nul,cutb){
    const by=[0x1b,0x40];
    L.forEach(l=>{for(const ch of l){const k=ch.charCodeAt(0); if(k<0x80)by.push(k); else by.push(...(map.get(ch)||[0x3f])); if(nul)by.push(0);} by.push(0x0d,0x0a); if(rnd()<0.15)by.push(0x1b,0x61,0,0x1b,0x45,ri(0,1),0x1d,0x21,0);});
    return by.concat([10,10,10],cutb||[]);
  }
  // 진짜 주문과 읽은 것이 똑같은지: 줄 수, 이름, 수량, 금액, 옵션 글자·금액
  function diff(o,p){
    if(!p)return "전표가 사라짐"; const f=[];
    if(p.items.length!==o.items.length)return "메뉴 "+p.items.length+"/"+o.items.length;
    o.items.forEach((it,k)=>{const y=p.items[k];
      if(ns(y.name)!==ns(it.name.replace(/^\[new\]/,"").trim())&&ns(y.name)!==ns(it.name)&&ns(y.name)!==ns(it.name.replace(/^\[[^\]]*\]/,"")))f.push("이름");
      if(y.qty!==it.q)f.push("수량"); if(y.price!==it.p*it.q)f.push("금액");
      if(y.opts.length!==it.opts.length)f.push("옵션 수"); else if(y.opts.some((t,j)=>ns(t.v)!==ns(it.opts[j][0])))f.push("옵션 이름"); else if(y.opts.some((t,j)=>t.p!==it.opts[j][1]*it.q))f.push("옵션 금액");});
    return [...new Set(f)].join("+");
  }
  const u8=b=>new Uint8Array(b), apps=Object.keys(F);
  // ---- 모양 바꾸기 ----
  const HEADS=["상품명                      수량      금액","품목                        수량      금액","주문 상품                   개수      금액","상품                        수량","주문메뉴                    갯수  결제금액","[주문 정보]","ITEM                         QTY     PRICE"];
  const KIND={
    "그대로":{known:1},
    "할인 줄":{known:1,x:()=>({off:pick([1000,2000,3000])})},
    "쿠팡 이름 나뉨":{known:1,app:"쿠팡이츠",x:()=>({lay:pick(["qtynext","namenext"])})},
    "머리글 바뀜":{x:()=>({head:pick(HEADS)})},
    "머리글 없음":{edit:(L)=>{const i=L.findIndex(l=>/수량/.test(l)&&/메뉴|내역/.test(l)); L.splice(i,1);}},
    "구분선 바뀜":{edit:L=>{const c=pick(["=".repeat(40),"─".repeat(20),"━".repeat(20),"*".repeat(42),"- ".repeat(21),"·".repeat(20),"-".repeat(7),"",". ".repeat(20),"~".repeat(40)]); L.forEach((l,i)=>{if(/^-{20,}$/.test(l))L[i]=c;});}},
    "옵션 표시 바뀜":{edit:L=>{const c=pick(["▶ ","• ","* ","> ","ㄴ ","→ ","ㄴ","- ","+ ","  ","[옵션] ","  ㆍ"]); const re=L.some(l=>/^ ?└/.test(l))?/^ ?└ /:/^요기요/.test(L[1])?/^- /:/^ +\+ /; L.forEach((l,i)=>{if(re.test(l)&&!/배달팁|즉시할인/.test(l))L[i]=l.replace(/^\s*(└|\+|-) /,c);});}},
    "수량 모양 바뀜":{soft:1,menu:(l,r)=>{const f=pick([q=>"x"+q,q=>"X "+q,q=>q+"개",q=>"("+q+")",q=>q+" EA",q=>"×"+q]); return l.replace(/(\s)(\d{1,2})(\s+[+\d,]+)?$/,(m,a,q,b)=>a+f(q)+(b||""));}},
    "금액 모양 바뀜":{menu:l=>{const f=pick([v=>v+"원",v=>"₩"+v,v=>v.replace(/,/g,""),v=>v+" 원",v=>"\\"+v,v=>v.replace(",",".")]); return l.replace(/([\d,]+)$/,(m,v)=>f(v));}},
    "수량·금액 자리 바뀜":{menu:l=>l.replace(/(\d{1,2})(\s+)(\+?[\d,]+)$/,(m,q,s,v)=>v+s+q)},
    "글자 깨짐":{soft:1,by:b=>{for(let k=0,K=pick([1,2,5,20]);k<K;k++)b[ri(2,b.length-9)]=ri(0,255); return b;}},
    "글자 빠짐":{soft:1,by:b=>{for(let k=0,K=pick([1,3,10]);k<K;k++)b.splice(ri(2,b.length-9),ri(1,pick([1,3,40]))); return b;}},
    "중간에 끊김":{by:b=>b.slice(0,ri(20,b.length-20))},
    "앞이 잘림":{by:b=>b.slice(ri(3,b.length-40))},
    "요기요 두 장 (고객용·매장용)":{known:1,app:"요기요",copy:1},
    "줄 하나 빠짐":{soft:1,edit:L=>{const i=L.findIndex(l=>/수량/.test(l)); const e=L.findIndex((l,k)=>k>i&&/^(주문금액|합계|배달료)/.test(l)); L.splice(ri(Math.max(1,i),e),1);}},
  };
  const out={};
  const bump=(k,app,what,ex)=>{const r=out[k]=out[k]||{n:0,same:0,warn:0,soft:0,bad:0,why:{}}; r.n++; r[what]++; if(ex&&what==="bad"){const w=app+": "+ex.why; const e=r.why[w]=r.why[w]||{n:0,ex}; e.n++;}};
  kinds.forEach((k,ki)=>{ seed=(SEED*31+[...k].reduce((h,c)=>(h*33+c.charCodeAt(0))%1e9,7))%2147483648;
    if(k==="두 장 붙음"){ // 자르기 명령만 사이에 두고 잇달아. 같은 앱·다른 앱, 2~4장
      for(let t=0;t<N;t++){const os=Array.from({length:ri(2,4)},()=>{const o=order(), app=pick(apps); o.memo=pick(MEMO); const s=F[app](o,{}); return {o,app,s};});
        const seen=new Set(); if(os.some(x=>{const id=x.s.src+x.s.no; if(seen.has(id))return true; seen.add(id);}))continue;
        const by=os.flatMap(x=>bytes(x.s.L,x.s.nul,rnd()<0.7?REALCUT[x.app]:pick(CUTS))), got=slipsFrom(u8(by));
        os.forEach(x=>{const p=got.find(g=>g.src===x.s.src&&g.no===x.s.no), d=diff(x.o,p); bump(k,x.app,d||!p?"bad":p.check?"bad":"same",{why:(d||"괜한 경고 "+p.check)+" (받은 "+got.length+"/"+os.length+"장)",text:""});});}
      return;}
    const kd=KIND[k];
    for(let t=0;t<N;t++){
      const app=kd.app||apps[t%apps.length], o=order(); o.memo=pick(MEMO);
      const s=F[app](o,kd.x?kd.x():{}); if(kd.edit)kd.edit(s.L);
      if(kd.menu){const a=s.L.findIndex(l=>/수량/.test(l)), e=s.L.findIndex((l,i)=>i>a+1&&/^(-{9,}|배달료)/.test(l)); const sd=seed; for(let i=a+2;i<e;i++){seed=sd; s.L[i]=kd.menu(s.L[i]);}}
      let by=bytes(s.L,s.nul,REALCUT[app]); if(kd.by)by=kd.by(by);
      if(kd.copy){const sh=bytes(shopCopy(o),true,REALCUT[app]); by=rnd()<0.5?by.concat(sh):sh.concat(by);} // 매장용엔 금액이 없어요 (2026-10-22 테스트 출력 그대로)
      let got; try{got=slipsFrom(u8(by)).filter(p=>!p.test);}catch(e){bump(k,app,"bad",{why:"오류 "+e.message,text:escText(u8(by))}); continue;}
      const ok=got.find(p=>!diff(o,p)), warn=got.some(p=>p.check);
      const d=got.length?diff(o,got.slice().sort((a,b)=>b.items.length-a.items.length)[0]):"조용히 버림";
      // 글자만 몇 개 다른 것(한글 한 글자가 다른 한글로 깨짐)과 0원 옵션 한 줄이 통째로 사라진 것은 전표만 봐선 알 수 없어요. 메뉴 수·수량·금액은 꼭 맞아야 해요
      const soft=kd.soft&&d&&/^(이름|옵션 이름|옵션 수|\+)+$/.test(d);
      const what=kd.known?(ok&&!warn&&got.length===1&&ok.no===s.no&&ok.src===s.src?"same":"bad"):ok?"same":warn?"warn":soft?"soft":"bad";
      bump(k,app,what,what==="bad"?{why:d||(warn?"괜한 경고 "+got.map(p=>p.check).join("/").replace(/[\d,]+/g,"#"):"번호·앱 "+got.map(p=>p.src+p.no).join()),text:kd.by?escText(u8(by)):s.L.join("\n"),got:JSON.stringify(got.map(p=>p.items.map(i=>[i.name,i.qty,i.price,i.opts.map(x=>x.v+":"+x.p)]))),truth:JSON.stringify(o.items)}:null);
    }
  });
  return out;
}
const KNOWN=["그대로","할인 줄","쿠팡 이름 나뉨","요기요 두 장 (고객용·매장용)"], ROUGH=["머리글 바뀜","머리글 없음","구분선 바뀜","옵션 표시 바뀜","수량 모양 바뀜","금액 모양 바뀜","수량·금액 자리 바뀜","글자 깨짐","글자 빠짐","중간에 끊김","앞이 잘림","줄 하나 빠짐"];
(async()=>{
  const b=await chromium.launch(), all=(process.env.KINDS?process.env.KINDS.split(","):KNOWN.concat("두 장 붙음",ROUGH)), P=Math.min(4,all.length), res={};
  const groups=Array.from({length:P},(_,i)=>all.filter((_,k)=>k%P===i));
  await Promise.all(groups.map(async g=>{ // 네 창에서 나눠 돌려요
    const pg=await (await b.newContext()).newPage(); await pg.route(/gstatic/,r=>r.abort());
    await pg.goto(`http://localhost:${PORT}/index.html#counter`); await pg.waitForTimeout(500);
    Object.assign(res,await pg.evaluate(lab,[g,N,SEED]));
  }));
  // 두 군데가 한꺼번에 깨지면 합계까지 우연히 못 맞춰 볼 수 있어서, 깨뜨리는 시험 셋만 0.2% 까지 봐줘요
  let bad=0; const LOOSE=["글자 깨짐","글자 빠짐","줄 하나 빠짐"];
  all.forEach(k=>{const r=res[k], no=r.bad>(LOOSE.includes(k)?r.n*.002:0); if(no)bad+=r.bad; console.log(`${no?"실패":"성공"} ${k}: ${r.n}장 · 똑같이 ${r.same} · 경고 ${r.warn} ·${r.soft?" 글자만 다름 "+r.soft+" ·":""} 조용히 틀림 ${r.bad}`);
    Object.entries(r.why).sort((a,b)=>b[1].n-a[1].n).slice(0,+(process.env.SHOW||4)).forEach(([w,e])=>{console.log(`    ${e.n}장 ${w}`); if(process.env.EX)console.log(`      진짜 ${e.ex.truth}\n      읽음 ${e.ex.got}\n`+e.ex.text.split("\n").map(l=>"      | "+l).join("\n"));});});
  console.log(bad?`\n${bad}장을 조용히 틀리게 읽었어요`:"\n모두 성공");
  await b.close(); srv.close(); process.exit(bad?1:0);
})();
