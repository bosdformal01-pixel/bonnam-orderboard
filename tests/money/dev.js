// 시험용 기기 여러 대: 크롬 창마다 가짜 Firebase(fakefire.js)를 넣고, 저장소는 이 파일이 하나로 들고 있어요. 바깥 인터넷은 모두 막아요.
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),vm=require('vm');
const FAKE=fs.readFileSync(path.join(__dirname,'fakefire.js'),'utf8');
async function start(ROOT,port){
  const srv=http.createServer((q,s)=>{const u=q.url.split('?')[0].split('#')[0]; if(u==='/sw.js'){s.statusCode=404;s.end();return;}
    if(u==='/config.js'){s.setHeader('content-type','text/javascript');s.end('window.BN_FIREBASE={apiKey:"x",projectId:"demo",appId:"x"};');return;}
    let p=path.join(ROOT,u);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){s.statusCode=404;s.end();return;}if(p.endsWith('.html'))s.setHeader('content-type','text/html; charset=utf-8');s.end(d);});});
  await new Promise(r=>srv.listen(port,r));
  const box=vm.createContext({window:{},JSON,Map,Object,Error}); vm.runInContext(FAKE,box); const apply=box.window.__fakeApply;
  let docs=new Map(), ver=0; const devs=[], b=await chromium.launch();
  const all=()=>({ver,all:[...docs]});
  const serve=(dev,q)=>{ if(q.do==='read')return all(); if(q.ver!=null&&q.ver!==ver)return {err:'aborted'}; const m=new Map(docs); try{q.w.forEach(w=>apply(m,w));}catch(e){return {err:e.code||String(e)};} docs=m; ver++; const r=all();
    devs.forEach(d=>{if(d!==dev&&d.pg&&!d.pg.isClosed())d.pg.evaluate(r=>window.__sync&&window.__sync(r),r).catch(()=>{});}); return r; };
  async function device(name,off){
    const ctx=await b.newContext({viewport:{width:1300,height:950},timezoneId:'Asia/Seoul',locale:'ko-KR'}), dev={name,ctx,errs:[],offline:false};
    await ctx.route(/.*/,r=>{const u=r.request().url(); if(u.startsWith(`http://localhost:${port}/`))return r.continue(); if(/firebase-app-compat/.test(u))return r.fulfill({contentType:'text/javascript',body:FAKE}); if(/firebase-/.test(u))return r.fulfill({contentType:'text/javascript',body:''}); return r.abort();});
    await ctx.exposeFunction('__srv',q=>serve(dev,q));
    await ctx.addInitScript(({off,name})=>{ // 날짜를 마음대로: 모든 시계가 off 만큼 밀려요
      const R=Date, k='__off'; window.__dev=name; if(!localStorage.getItem(k))localStorage.setItem(k,String(off)); window.__off=+localStorage.getItem(k); window.__setOff=v=>{window.__off=v; localStorage.setItem(k,String(v));};
      window.Date=class extends R{constructor(...a){if(a.length===0)super(R.now()+window.__off);else super(...a);} static now(){return R.now()+window.__off;}};
      const st=window.setTimeout.bind(window); window.setTimeout=(f,ms,...a)=>f&&f.name==='ledRoll'?0:st(f,ms,...a); /* 기준일 옮기기는 시험이 정한 때만 */ window.__ticks=[]; const si=window.setInterval.bind(window); window.setInterval=(f,ms,...a)=>{if(ms===30000)window.__ticks.push(f); return si(f,ms,...a);}; window.confirm=()=>true;
    },{off,name});
    await ctx.addInitScript({path:path.join(__dirname,'inpage.js')});
    dev.open=async()=>{const pg=await ctx.newPage(); dev.pg=pg; pg.on('pageerror',e=>dev.errs.push(e.message)); await pg.goto(`http://localhost:${port}/index.html#counter`); await pg.waitForFunction(()=>typeof dbReady!=='undefined'&&dbReady&&!firstSnap&&window.T,null,{timeout:15000}); await pg.waitForTimeout(30);};
    dev.reload=async()=>{await dev.pg.close(); await dev.open();}; dev.ev=(f,a)=>dev.pg.evaluate(f,a);
    dev.net=async on=>{dev.offline=!on; await dev.ev(on=>window.__net(on),on);}; dev.close=async()=>{await ctx.close(); devs.splice(devs.indexOf(dev),1);};
    devs.push(dev); await dev.open(); return dev;
  }
  return {device,clear:()=>{docs=new Map(); ver++;},ledger:()=>docs.get('depts/_ledger')||null,orders:()=>[...docs].filter(([p])=>p.startsWith('orders/')).map(([p,d])=>({id:p.slice(7),...d})),stop:async()=>{await b.close(); srv.close();}};
}
module.exports={start};
