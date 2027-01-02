// 가짜 Firebase (시험용, 화면 안에서 돌아요): 기기마다 '저장소에서 받은 것 + 아직 안 올린 것'을 따로 가져서
// 여러 기기 동시 저장·인터넷 끊김·다시 연결을 흉내 내요. 진짜 저장소에는 닿지 않아요.
(()=>{
  const cp=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x)), srt=x=>Array.isArray(x)?x.map(srt):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,srt(x[k])])):x, same=(a,b)=>JSON.stringify(srt(a))===JSON.stringify(srt(b));
  const op=(t,v)=>({__op:t,v:cp(v)}), val=(old,v)=>{ if(!v||!v.__op)return cp(v); const a=Array.isArray(old)?old.slice():[];
    if(v.__op==="union"){v.v.forEach(x=>{if(!a.some(y=>same(x,y)))a.push(cp(x));}); return a;} if(v.__op==="remove")return a.filter(x=>!v.v.some(y=>same(x,y))); return undefined; };
  // 쓰기 하나: {p:"모음/이름", t:"set"|"merge"|"update"|"del", v}
  const apply=(m,w)=>{ const old=m.get(w.p); if(w.t==="del"){m.delete(w.p);return;} if(w.t==="update"&&!old)throw Object.assign(new Error("없는 문서"),{code:"not-found"});
    const n=w.t==="set"?{}:cp(old)||{}; for(const k in w.v){const x=val(n[k],w.v[k]); if(x===undefined)delete n[k]; else n[k]=x;} m.set(w.p,n); };
  window.__fakeApply=apply;
  if(typeof window.__srv!=="function")return; // Node 쪽에서 apply 만 빌려 쓸 때
  let base=new Map(), ver=0, queue=[], offline=false, view=new Map(), lis=new Set(), sending=false, nid=0;
  const dirty=p=>queue.some(b=>b.w.some(w=>w.p===p));
  const rebuild=()=>{view=new Map(base); queue.forEach(b=>b.w.forEach(w=>{try{apply(view,w);}catch(e){}}));};
  const ok=(x,[f,o,v])=>{const a=x[f]; if(a===undefined)return false; return o==="=="?a===v:o==="in"?v.includes(a):typeof a!==typeof v?false:o===">="?a>=v:o==="<="?a<=v:o===">"?a>v:a<v;};
  const snapDoc=(p,d)=>({id:p.slice(p.indexOf("/")+1),exists:d!==undefined,data:()=>cp(d),ref:docRef(p),metadata:{hasPendingWrites:dirty(p),fromCache:offline}});
  const find=(c,fl)=>[...view].filter(([p,d])=>p.startsWith(c+"/")&&fl.every(f=>ok(d,f)));
  function fire(l,first){
    const cur=new Map(l.find().map(([p,d])=>[p,JSON.stringify(d)+(dirty(p)?"*":"")])), chg=[], strip=s=>s&&s.replace(/\*$/,"");
    cur.forEach((s,p)=>{const o=l.last.get(p); if(o===undefined)chg.push({type:"added",p}); else if(strip(o)!==strip(s))chg.push({type:"modified",p});}); l.last.forEach((s,p)=>{if(!cur.has(p))chg.push({type:"removed",p});});
    const meta=JSON.stringify([...cur.values()].map(s=>s.endsWith("*")))+offline, was=l.meta, before=l.last; l.last=cur; l.meta=meta; if(!first&&!chg.length&&!(l.all&&was!==meta))return;
    if(l.doc){l.cb(snapDoc(l.doc,view.get(l.doc))); return;}
    const docs=[...cur.keys()].map(p=>snapDoc(p,view.get(p)));
    l.cb({docs,size:docs.length,empty:!docs.length,metadata:{fromCache:offline,hasPendingWrites:docs.some(d=>d.metadata.hasPendingWrites)},forEach:f=>docs.forEach(f),
      docChanges:()=>chg.map(c=>({type:c.type,doc:c.type==="removed"?{id:c.p.split("/")[1],data:()=>JSON.parse(strip(before.get(c.p))),metadata:{hasPendingWrites:false}}:snapDoc(c.p,view.get(c.p))}))});
  }
  const fireAll=()=>{rebuild(); [...lis].forEach(l=>{if(lis.has(l)&&l.on)fire(l);});};
  const listen=(l,a,b)=>{const opt=typeof a==="function"?{}:a; Object.assign(l,{cb:typeof a==="function"?a:b,all:!!opt.includeMetadataChanges,last:new Map(),meta:""}); lis.add(l); Promise.resolve().then(()=>{if(lis.has(l)){l.on=true; fire(l,true);}}); return ()=>lis.delete(l);};
  const clean=v=>{const o={}; for(const k in v)if(v[k]!==undefined)o[k]=v[k]&&v[k].__op?v[k]:cp(v[k]); return o;};
  async function send(){ if(sending)return; sending=true;
    while(queue.length&&!offline){const b=queue[0]; let r; try{r=await window.__srv({do:"write",w:b.w});}catch(e){r={err:"internal"};} queue.shift(); if(r.err)b.no(Object.assign(new Error(r.err),{code:r.err})); else {got(r); b.ok();} fireAll();} sending=false; }
  const got=r=>{if(r.ver>ver){ver=r.ver; base=new Map(r.all);}};
  const write=w=>new Promise((ok,no)=>{queue.push({w,ok,no}); Promise.resolve().then(fireAll); send();});
  window.__sync=r=>{if(offline)return; got(r); fireAll();};
  window.__net=async on=>{offline=!on; if(on)got(await window.__srv({do:"read"})); fireAll(); send();};
  const docRef=p=>({id:p.slice(p.indexOf("/")+1),path:p,firestore:fs,update:v=>write([{p,t:"update",v:clean(v)}]),set:(v,o)=>write([{p,t:o&&o.merge?"merge":"set",v:clean(v)}]),delete:()=>write([{p,t:"del"}]),
    get:async()=>snapDoc(p,view.get(p)),onSnapshot:(a,b)=>listen({doc:p,find:()=>view.has(p)?[[p,view.get(p)]]:[]},a,b)});
  const query=(c,fl)=>({where:(f,o,v)=>query(c,fl.concat([[f,o,v]])),get:async()=>{const docs=find(c,fl).map(([p,d])=>snapDoc(p,d)); return {docs,size:docs.length,forEach:f=>docs.forEach(f)};},onSnapshot:(a,b)=>listen({find:()=>find(c,fl)},a,b)});
  const coll=c=>Object.assign(query(c,[]),{doc:id=>docRef(c+"/"+(id||window.__dev+(++nid))),add:async v=>{const r=docRef(c+"/"+window.__dev+Date.now().toString(36)+(++nid)); await r.set(v); return r;}});
  const fs={peek:memo=>([...view].find(([p,d])=>p.startsWith("orders/")&&d.memo===memo)||[])[1],settings(){},enablePersistence:async()=>{},collection:coll,
    waitForPendingWrites:async()=>{while(queue.length)await new Promise(r=>setTimeout(r,2));},
    batch:()=>{const w=[]; return {set(r,v,o){w.push({p:r.path,t:o&&o.merge?"merge":"set",v:clean(v)}); return this;},update(r,v){w.push({p:r.path,t:"update",v:clean(v)}); return this;},delete(r){w.push({p:r.path,t:"del"}); return this;},commit:()=>write(w)};},
    async runTransaction(f){ for(let i=0;i<5;i++){ if(offline)throw Object.assign(new Error("offline"),{code:"unavailable"}); const s=await window.__srv({do:"read"}), m=new Map(s.all), w=[];
      const out=await f({get:async r=>snapDoc(r.path,m.get(r.path)),set(r,v,o){w.push({p:r.path,t:o&&o.merge?"merge":"set",v:clean(v)});},update(r,v){w.push({p:r.path,t:"update",v:clean(v)});},delete(r){w.push({p:r.path,t:"del"});}});
      if(!w.length)return out; const r=await window.__srv({do:"write",w,ver:s.ver}); if(!r.err){got(r); fireAll(); return out;} if(r.err!=="aborted")throw Object.assign(new Error(r.err),{code:r.err}); } throw Object.assign(new Error("aborted"),{code:"aborted"}); }};
  const F=()=>fs; F.FieldValue={arrayUnion:(...v)=>op("union",v),arrayRemove:(...v)=>op("remove",v),delete:()=>op("del")};
  window.__fs=fs; window.firebase={initializeApp(){},auth:()=>({onAuthStateChanged:cb=>window.__net(true).then(()=>cb({email:"test"})),signOut:async()=>{}}),firestore:F};
  window.firebase.auth.GoogleAuthProvider=function(){};
})();
