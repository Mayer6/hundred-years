'use strict';
// Optional standalone test. All requests pass directly through the real
// Worker handler. No socket, persistent database or player store is used.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const source=['core/math','core/traveler-profile','core/simulation','core/research',
 'characters/neighborhood-conversation','ui/research-panel'].map(n=>read('src/'+n+'.js')).join('\n');
const build=Function('window','localStorage','crypto','setTimeout','clearTimeout',source+
 '\nreturn {R:Research,T:TravelerProfile,S:Sim,ask:askResident,panel:StudyPanel}');
function d1(memory){
 return {prepare(sql){
  const stmt=memory.prepare(sql);let args=[];
  return {bind(...params){args=params;return this},first(){return stmt.get(...args)},
   run(){return stmt.columns().length?{results:stmt.all(...args)}:{meta:stmt.run(...args)}}}
 },batch(statements){
  memory.exec('BEGIN');
  try{const result=statements.map(s=>s.run());memory.exec('COMMIT');return result}
  catch(error){memory.exec('ROLLBACK');throw error}
 }}
}
const expected=[[0,3,1,0,0,1,4],[1,3,2,0,18,7,4],[2,3,3,2,0,0,4],[2,3,3,2,16,0,4],[3,0,1,0,3,4,4]];
const city='未公开的村落',privateText=/暗号阿南|只在本机|未公开|39182745|portrait\.webp|\.hylook/;
const config=T=>({era:'tang',year:618,mode:'body',role:'artisan',environment:'都城',seed:39182745,avatar:'custom',
 character:{...T.reference(123),name:'暗号阿南',hair:3,coat:4},place:city,system:'翻译乡音 · 只在本机'});
const resident={job:1,pose:'bow',name:'未公开的居民',traits:{age:37},seed:43,x:.1,z:1,id:'p1'};
function sample({R,T,S}){
 const s=S.create(config(T));R.npc(s,resident,'greet','sun',10);
 R.shape(s.config.character);R.shape({...s.config.character,image:'portrait.webp',mesh:'只在本机.hylook'});
 const pre=R.before(s);S.act(s,'plant');R.play(s,'plant',pre)
}
async function run(DatabaseSync){
 const {default:handler,validate}=await import('../server/worker/index.js');
 const data=new DatabaseSync(':memory:'),DB=d1(data);
 const previousClock=Date.now,previousFetch=globalThis.fetch;
 let clock=1767225600000,dropAck=true;
 const calls=[],packets=[],origins=['null','http://localhost:8000','https://mayer6.github.io'];
 const faults=[];
 const total=()=>data.prepare('SELECT coalesce(sum(n),0) AS total FROM evidence').get().total;
 function client(origin,store=new Map(),readOnly=false){
  const events={};
  const storage={
   getItem:k=>store.get(k)??null,setItem(k,v){if(readOnly)throw Error('read only');store.set(k,v)},
   removeItem(k){if(readOnly)throw Error('read only');store.delete(k)}
  };
  const window={navigator:{onLine:false},addEventListener:(k,fn)=>events[k]=fn,
   fetch:async (url,init)=>{
    const {pathname,search}=new URL(url),method=init.method;
    calls.push(pathname);
    try{
     assert(!search);assert.equal(init.credentials,'omit');assert.equal(init.referrerPolicy,'no-referrer');
     assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');
     assert.deepEqual(Object.keys(init.headers||{}),method==='POST'?['Content-Type']:[]);
     assert.doesNotMatch(init.body||'',privateText);
     if(pathname==='/v1/permit')assert.deepEqual(JSON.parse(init.body),{v:1,consent:1});
     else if(pathname==='/v1/submit'){
      const packet=JSON.parse(init.body);packets.push(packet);
      assert.deepEqual(Object.keys(packet).sort(),['consent','rows','token','v']);
      assert.ok(validate(packet));assert.deepEqual(packet.rows,expected);
      assert.ok(packet.rows.every(row=>row.length===7&&row.every(Number.isSafeInteger)))
     }else{assert.equal(pathname,'/v1/model');assert.equal(method,'GET');assert.equal(init.body,undefined)}
     const req=new Request('https://memory.invalid'+pathname,{method,headers:{...init.headers,Origin:origin},body:init.body});
     const reply=await handler.fetch(req,{DB});
     assert.equal(reply.headers.get('Access-Control-Allow-Origin'),origin);
     if(dropAck&&pathname==='/v1/submit'){
      assert.ok(reply.ok);dropAck=false;throw Error('Simulated lost receipt')
     }
     return reply
    }catch(error){if(error.message!=='Simulated lost receipt')faults.push(error);throw error}
   }};
  const page=build(window,storage,webcrypto,()=>1,()=>{});
  return {...page,store,online(){window.navigator.onLine=true;events.online();return page.R.flush()},
   offline(){window.navigator.onLine=false}}
 }
 try{
  Date.now=()=>clock;globalThis.fetch=()=>{throw Error('Live transport is disabled')};
  data.exec(read('server/drizzle/0000_learning.sql').replaceAll('--> statement-breakpoint',''));
  let page=client(origins[0]);
  sample(page);await page.R.flush();assert.equal(page.R.review().length,0);assert.equal(calls.length,0);
  for(let i=0;i<6;i++){
   if(i)page=client(origins[i%3]);
   const {R,store}=page;
   R.approve();sample(page);assert.equal(R.status().waiting,0);
   R.activate();for(let j=0;j<5;j++)sample(page);
   const start=calls.length;await R.flush();
   assert.equal(calls.length,start);assert.deepEqual(R.review().map(row=>row.values),expected);
   assert.doesNotMatch(store.get(R.queue),privateText);
   R.stop();page=client(origins[i%3],store);
   assert.equal(page.R.active,false);page.R.activate();await page.online();
   if(i===0){
    assert.equal(total(),20);assert.equal(page.R.status().waiting,5);
    page.R.stop();page=client(origins[0],store);page.R.activate();await page.online();
    assert.equal(total(),20);assert.deepEqual(packets[0],packets[1])
   }
   assert.deepEqual(faults,[]);assert.equal(total(),20*(i+1));assert(!store.has(R.queue));
   assert.deepEqual(page.R.status().predictions,[0,0,0,0],'cached model should not change mid-window')
  }
  const evidence=data.prepare('SELECT * FROM evidence ORDER BY kind,a,b,c,d,e').all();
  assert.equal(evidence.length,5);assert.ok(evidence.every(row=>row.n===24));
  assert.deepEqual(Object.keys(evidence[0]),['week','kind','a','b','c','d','e','n']);
  assert.doesNotMatch(JSON.stringify(evidence),privateText);
  const {R,T,S,ask}=page,s=S.create(config(T)),baseline=JSON.stringify(s);
  const query=()=>ask({s,f:resident,hour:10,rain:'sun',text:'我该干什么？',stops:[[0,2,'田垄']]}).line;
  assert.match(query(),/试田/);assert.equal(R.forecast(s),null);
  clock+=300001;await R.flush();
  assert.deepEqual(R.status().predictions,[2,3,3,2]);assert.equal(R.greeting(resident,'sun',10,.08),'bow');
  assert.equal(R.forecast(s).name,'植树护土');assert.equal(R.outcome(s,'plant').name,'新增成就');
  assert.equal(R.insight(s).band,'1 至不足 10 分');assert.equal(R.commonAward(s).name,'前人栽树');
  assert.match(R.appearance(s.config.character),/利落短发.*黛紫/);assert.match(query(),/栽几棵树/);
  assert.equal(JSON.stringify(s),baseline);assert.equal(total(),120);
  // An unwritable store keeps a page-local opt-in. Reading a cached model
  // does not require a permit or writing evidence, even on read-only D1.
  data.exec('PRAGMA query_only=ON');
  const reader=client('http://127.0.0.1:5500',new Map(),true),before=calls.length;
  reader.R.approve();reader.R.activate();await reader.online();
  assert.equal(reader.R.status().persistent,false);assert.equal(reader.store.size,0);
  assert.deepEqual(calls.slice(before),['/v1/model']);assert.equal(reader.R.suggestion(s,1),'plant');
  clock+=300001;await reader.R.flush(true);
  assert.equal(reader.R.status().last,'离线暂存');assert.equal(reader.R.suggestion(s,1),'plant');
  assert.equal(total(),120);assert.equal(reader.R.review().length,0);reader.R.withdraw();
  page.offline();sample(page);assert.ok(R.status().waiting);assert.equal(R.withdraw(),true);
  assert.equal(R.status().waiting,0);assert.equal(R.forecast(s),null);assert.match(query(),/试田/);
  assert.equal(page.store.size,0);const stopped=calls.length;await page.online();await R.flush(true);
  assert.equal(calls.length,stopped);assert.equal(total(),120);assert.deepEqual(faults,[]);
  console.log('PASS research journey: four categories, offline persistence, real Worker + SQLite, lost receipt, cache refresh, NPC decisions, read-only fallback and withdrawal.')
 }finally{globalThis.fetch=previousFetch;Date.now=previousClock;data.close()}
}
let DatabaseSync;
try{({DatabaseSync}=require('node:sqlite'))}
catch(error){if(error.code!=='ERR_UNKNOWN_BUILTIN_MODULE'&&error.code!=='MODULE_NOT_FOUND')throw error}
if(!DatabaseSync||!DatabaseSync.prototype||!require('node:sqlite').StatementSync?.prototype.columns){
 console.log('SKIP research journey: node:sqlite with StatementSync.columns() is unavailable. Run separately with Node.js 22.22 or later.')
}else run(DatabaseSync).catch(error=>{console.error(error);process.exitCode=1});
