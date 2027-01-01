'use strict';
// Offline integration tests only. Each case gets a fresh Map for storage,
// a simulated transport, local timers and two independent script instances.
// The gameplay helper also constructs an isolated controller from source.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
// Block any accidental use of bare fetch, including by imported helpers.
const previousFetch=globalThis.fetch;
let attempted=0;
globalThis.fetch=()=>{attempted++;throw Error('Live requests are forbidden in this test')};
const root=[path.resolve(__dirname,'..'),process.cwd()]
 .find(d=>fs.existsSync(path.join(d,'src/core/research.js')));
assert(root,'Run against the matching game and server sources');
const read=name=>fs.readFileSync(path.join(root,'src',name+'.js'),'utf8');
const source=['core/traveler-profile','core/research'].map(read).join('\n');
const {make,localRun}=require(path.join(root,'tests/social-integration.cjs'));
const emptyModel={v:1,algorithm:'categorical-v1',minimum:24,heads:[[],[],[],[]]};
const state={config:{era:'tang',seed:654321,place:'local-only town'},role:'artisan',known:true,day:0,
 achievements:[],health:80,food:11,power:3,trust:5,tech:9,coins:12};
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const answer=(value,status=200)=>({status,ok:status===200,text:async()=>JSON.stringify(value)});

// An exclusive, asynchronous lock shared by pages. The two implementations
// below test the queue operations without binding to an actual browser DB.
function lockQueue(){
 let tail=Promise.resolve(),acquisitions=0;
 return {
  request(name,fn){
   acquisitions++;
   const result=tail.then(()=>fn({name}));
   tail=result.catch(()=>{});return result
  },
  async idle(){
   // Complete the simulated database-open event before draining requests.
   await turn();
   for(;;){const pending=tail;await pending;if(pending===tail)return}
  },
  get acquisitions(){return acquisitions}
 }
}
function transactionGuard(lock){
 const database={
  objectStoreNames:{contains:k=>k==='guard'},createObjectStore:k=>assert.equal(k,'guard'),
  transaction(name,mode){
   assert.equal(name,'guard');assert.equal(mode,'readwrite');
   return {objectStore(key){
    assert.equal(key,'guard');
    return {get(){
     const r={};void lock.request('guard',()=>r.onsuccess());return r
    }}
   }}
  }
 };
 return {open(){
  const r={result:database};queueMicrotask(()=>{r.onupgradeneeded?.();r.onsuccess()});return r
 }}
}
function fixture(mode='locks'){
 const lock=lockQueue(),disk=new Map(),received=new Map(),tickets=new Map(),calls=[];
 const forbidden=[];
 let grants=0,revision=0;
 const storage={
  getItem(k){if(test.rejectRead?.(k))throw Error('read denied');return disk.get(k)??null},
  setItem(k,v){if(test.rejectWrite?.(k,v))throw Error('quota');disk.set(k,v)},
  removeItem(k){if(test.rejectWrite?.(k,null))throw Error('denied');disk.delete(k)}
 };
 // There is deliberately no path to the global network implementation.
 // Drop the first acknowledgement only after the stub counted the batch.
 async function transport(url,options){
  const operation=url.split('/').at(-1),body=options.body?JSON.parse(options.body):null;
  calls.push({operation,body});
  if(options.credentials!=='omit'||options.referrerPolicy!=='no-referrer'||options.redirect!=='error'||
     /local-only|yes\.[a-f0-9]{16}|654321|sourceFile|private/.test(options.body||''))forbidden.push(operation);
  await turn();
  if(operation==='model')return answer(emptyModel);
  if(operation==='permit'){
   if(body.v!==1||body.consent!==1||Object.keys(body).sort().join(',')!=='consent,v')forbidden.push('unexpected consent fields');
   const token=(++grants).toString(16).padStart(32,'0');
   return answer({v:1,token})
  }
  if(operation!=='submit'){forbidden.push('unexpected operation');throw Error('unknown simulated operation')}
  if(Object.keys(body).sort().join(',')!=='consent,rows,token,v'||body.v!==1||body.consent!==1||
     body.rows.length<1||body.rows.length>32||!/^([a-f0-9]{32})$/.test(body.token)||
     !body.rows.every(row=>row.length===7&&row.every(Number.isSafeInteger)))forbidden.push('unexpected data fields');
  if(test.denial)return answer({error:test.denial},403);
  const previous=tickets.get(body.token);
  if(previous){
   if(JSON.stringify(body.rows)!==JSON.stringify(previous))forbidden.push('different payload on retry');
   return answer({v:1,accepted:true,duplicate:true})
  }
  tickets.set(body.token,body.rows);
  for(const row of body.rows){
   const key=row.slice(0,-1).join('.');
   received.set(key,(received.get(key)||0)+row[6])
  }
  if(test.loseReceipt){test.loseReceipt=false;throw Error('receipt lost')}
  return answer({v:1,accepted:true})
 }
 function page(activate=true,features={}){
  const navigator={onLine:true},window={fetch:transport,navigator,...features};
  if(mode==='locks')navigator.locks=lock;
  if(mode==='transactions')window.indexedDB=transactionGuard(lock);
  if(mode==='denied')Object.defineProperty(window,'indexedDB',{get(){throw Error('storage unavailable')}});
  const crypto={getRandomValues(a){a[0]=++revision;a[1]=12345;return a}};
  const app=Function('window','localStorage','crypto','setTimeout','clearTimeout','fetch',
   source+'\nreturn Research')(window,storage,crypto,()=>0,()=>{},transport);
  if(activate){app.approve();app.activate()}
  return app
 }
 const test={disk,calls,tickets,received,lock,page,
  check(n){
   assert.deepEqual(forbidden,[]);
   assert.equal(received.size,n,'lost rows');
   assert.equal([...received.values()].reduce((sum,x)=>sum+x,0),n,'duplicate rows')
  }
 };
 return test
}
// 144 distinct valid categories, using the nine live resident occupations.
function add(page,first,count){
 for(let i=first;i<first+count;i++){
  const actor={job:i%9,name:'private name',pose:'bow'};
  page.npc(state,actor,['greet','talk','trade','help'][Math.floor(i/36)%4],
   ['sun','rain','fog','snow'][Math.floor(i/9)%4],10)
 }
}
async function sharing(mode){
 const test=fixture(mode),a=test.page(),b=test.page();
 assert.match(test.disk.get(a.permission),/^yes\.[a-f0-9]{16}$/);
 for(let i=0;i<132;i++)add(i%2?a:b,i,1);
 await Promise.all([a.flush(),b.flush()]);await test.lock.idle();
 assert(test.lock.acquisitions>0);test.check(132);
 assert.equal(a.status().waiting,0);assert.equal(b.status().waiting,0);
 assert.equal(test.tickets.size,5);assert(!test.disk.has(a.queue));
 const next=fixture(mode),p=next.page(),q=next.page();
 add(p,0,50);const first=p.flush();await turn();add(q,50,52);await first;await q.flush();
 next.check(102);assert.equal(q.status().waiting,0);
 console.log('PASS:',mode,'two pages, 132 entries, 102 entries with concurrent additions.')
}
async function recover(mode){
 for(const phase of ['reserve','acknowledge','lost']){
  const t=fixture(mode),p=t.page();
  add(p,0,44);await t.lock.idle();
  if(phase==='lost')t.loseReceipt=true;
  else t.rejectWrite=(key,value)=>key===p.queue&&(phase==='reserve'||!value||!JSON.parse(value).pending);
  await p.flush();assert.equal(p.status().waiting,44);
  t.check(phase==='reserve'?0:32);
  if(phase!=='lost')assert.equal(p.status().stored,false);
  t.rejectWrite=null;const reloaded=t.page();await reloaded.flush();t.check(44);
  assert.equal(reloaded.status().waiting,0);
  if(phase!=='reserve'){
   const [before,after]=t.calls.filter(c=>c.operation==='submit');
   assert.deepEqual(before.body,after.body,'retries must reuse the persisted ticket AND payload')
  }
 }
 const read=fixture(mode),r=read.page();
 add(r,0,4);await read.lock.idle();
 const old=read.disk.get(r.queue);read.rejectRead=key=>key===r.queue;
 add(r,4,1);await read.lock.idle();await r.flush();assert.equal(read.disk.get(r.queue),old);read.check(0);
 read.rejectRead=null;await r.flush();read.check(5);
 const denied=fixture(mode),d=denied.page();add(d,0,4);denied.denial='forbidden';
 await d.flush();assert.equal(d.status().waiting,4);assert.equal(d.status().uncertain,0);
 denied.denial='expired';await d.flush();
 assert.equal(d.status().waiting,0);assert.equal(d.status().uncertain,4);denied.check(0);
 console.log('PASS:',mode,'write failures before/after submission, lost response, read failure, 403 and expired receipt.')
}
async function unavailableStorage(mode){
 const t=fixture(mode),a=t.page(),b=t.page();
 add(a,0,3);await t.lock.idle();
 const previous=t.disk.get(a.permission),buffer=t.disk.get(a.queue);
 t.rejectRead=key=>key===a.permission;
 assert(!a.permitted());assert(!a.active);assert(!a.status().erased);
 assert.equal(a.status().cleanup,'unavailable');
 // Reading failed. Nothing proves the grant disappeared. A second
 // notification must not convert the uncertainty into a success.
 assert(!a.withdraw(true));assert(!a.status().erased);
 assert.equal(t.disk.get(a.permission),previous);assert.equal(t.disk.get(a.queue),buffer);
 const blocked=t.page(false);assert(!blocked.allowed);assert(!blocked.status().erased);
 assert.equal(t.disk.get(a.queue),buffer,'an unreadable grant must not implicitly erase a queue');
 await a.flush();await blocked.flush();assert(!t.calls.length);
 t.rejectRead=null;
 assert(!a.permitted(),'a retired page silently resumed after storage recovery');
 assert(b.withdraw());b.approve();b.activate();add(b,4,1);await t.lock.idle();
 const current=t.disk.get(a.permission),newQueue=t.disk.get(a.queue);
 assert.notEqual(current,previous);assert(!a.withdraw());
 assert.equal(a.status().cleanup,'changed');
 assert.equal(t.disk.get(a.permission),current);assert.equal(t.disk.get(a.queue),newQueue);
 await b.flush();t.check(1);
 // Returning null for a truly absent record is different from a
 // throwing getter. A confirmed external removal may report success.
 const fresh=fixture(mode),c=fresh.page(),d=fresh.page();
 add(c,0,2);await fresh.lock.idle();assert(d.withdraw());
 assert(!c.permitted());assert(c.status().erased);assert.equal(c.status().cleanup,'removed');
 const denied=fixture(mode),p=denied.page();
 add(p,0,2);await denied.lock.idle();
 denied.rejectWrite=()=>true;assert(!p.withdraw());
 assert.equal(p.status().cleanup,'blocked');assert(!p.status().erased);
 assert(!p.withdraw(true));assert(!p.status().erased);
 denied.rejectWrite=null;assert(p.withdraw());
 assert(!denied.disk.has(p.permission)&&!denied.disk.has(p.queue));
 const partial=fixture(mode),q=partial.page();add(q,0,1);await partial.lock.idle();
 partial.rejectRead=key=>key===q.queue;
 assert(!q.withdraw());assert.equal(q.status().cleanup,'unavailable');
 partial.rejectRead=null;assert(q.withdraw());assert(q.status().erased);
 console.log('PASS:',mode,'blocked reads and writes, verified erasure and no stale grant revival.')
}
async function tabVeto(){
 const session=new Map(),sessionStorage={getItem:key=>session.get(key)??null,
  setItem:(key,value)=>session.set(key,value),removeItem:key=>session.delete(key)};
 // Shared storage failed after opt-in. Reloading the same tab must not
 // turn an unverifiable cleanup into permission to send the old batch.
 const t=fixture(),a=t.page(true,{sessionStorage});
 add(a,0,3);await t.lock.idle();const previous=t.disk.get(a.permission);
 t.rejectRead=()=>true;t.rejectWrite=()=>true;
 assert(!a.withdraw());assert(!a.status().erased);assert.equal(session.size,1);
 assert.equal([...session.values()][0],previous);
 t.rejectRead=t.rejectWrite=null;
 const reload=t.page(false,{sessionStorage});reload.activate();await reload.flush();
 assert(!reload.allowed&&!reload.active&&!reload.status().erased);assert.equal(reload.status().waiting,0);
 assert.equal(t.calls.length,0);assert(reload.withdraw());
 assert(!t.disk.has(a.permission)&&!t.disk.has(a.queue));assert.equal(session.size,0);
 // Without a storage event a sibling can receive the stop via a local
 // channel. The only message is an opaque epoch. A delayed message must
 // not delete a later grant or any of its newly accumulated counts.
 const peers=[],messages=[];
 class Channel{
  constructor(name){this.name=name;peers.push(this)}
  postMessage(value){messages.push(value)}
 }
 const features={BroadcastChannel:Channel},shared=fixture();
 const first=shared.page(true,features),second=shared.page(true,features);
 const grant=shared.disk.get(first.permission);let stops=0;
 second.onRevoke(()=>{stops++});add(first,0,2);await shared.lock.idle();
 shared.rejectWrite=()=>true;
 assert(!first.withdraw());assert.deepEqual(messages,[grant]);
 shared.rejectWrite=null;
 peers[1].onmessage({data:grant});await turn();
 assert(!second.allowed&&!second.active);assert(second.status().erased);
 assert.equal(stops,1);assert(!shared.disk.has(first.permission)&&!shared.disk.has(first.queue));
 second.approve();second.activate();add(second,5,1);await shared.lock.idle();
 const replacement=shared.disk.get(second.permission),rows=shared.disk.get(second.queue);
 assert.notEqual(replacement,grant);peers[1].onmessage({data:grant});await turn();
 assert(second.permitted());assert.equal(stops,1);
 assert.equal(shared.disk.get(second.permission),replacement);
 assert.equal(shared.disk.get(second.queue),rows);assert.deepEqual(messages,[grant]);
 await second.flush();shared.check(1);
 console.log('PASS: same-tab veto, local stop relay, delayed messages and new grant isolation.')
}
async function cleanupUI(){
 for(const route of ['panel','background','manual','title']){
  const e=make({consent:false}),a=e.app,r=a.Research;
  e.button('enter');e.button('participate');a.apply('observe');
  assert(a.save('one'));const prior=a.read('one');
  if(route==='manual'){e.button('study');e.button('withdraw')}
  if(route==='background')a.visible(false);
  if(route==='title'){e.button('home');await turn()}
  const old={...e.storage},deny=()=>{throw Error('access denied')};
  Object.assign(e.storage,{getItem:deny,setItem:deny,removeItem:deny});
  if(route==='manual')e.button('withdrawNow');
  else if(route==='background')a.visible(true);
  else e.button('study');
  await turn();
  assert(!r.allowed&&!r.active);assert(!r.status().erased);
  if(route==='title')assert(!a.state);
  else{
   // Our persistent-world branch must never discard an unsaved contact
   // archive just because storage has become inaccessible. Research is
   // already stopped; the in-memory game stays frozen until explicit exit.
   assert(a.state);assert.equal(a.modal,'withdrawRecovery');
   const frozen=e.snapshot();e.press('Escape');e.button('actions');
   assert.equal(a.modal,'withdrawRecovery');assert.deepEqual(e.snapshot(),frozen);
   assert.match(e.content(),/未能保存|未被覆盖|导出/);
  }
  assert.equal(r.status().waiting,0);
  assert.match(e.el('toast').textContent,/不能确认/);
  assert.doesNotMatch(e.el('toast').textContent,/已清空/);
  assert(e.saved.has(r.permission)&&e.saved.has(r.queue),'a simulated denial unexpectedly wrote to disk');
  Object.assign(e.storage,old);
  if(route!=='title'){e.button('home');assert(!a.state,'restored storage allows save and exit')}
  e.button('study');assert.match(e.content(),/重试清理/);e.button('decline');
  await turn();
  assert(!r.allowed&&r.status().erased);assert(!e.saved.has(r.permission)&&!e.saved.has(r.queue));
  assert.deepEqual(a.read('one'),prior,'research cleanup changed an existing game save');
  assert(a.read('auto'));assert.deepEqual(a.verify(a.read('one')),a.verify(prior));
  e.button('enter');assert.equal(a.modal,'study');assert(!a.state)
 }
 console.log('PASS: permission loss on four UI paths, visible warning, successful retry and retained game saves.')
}
async function withdrawal(mode){
 const t=fixture(mode),a=t.page(),b=t.page(),initial=t.disk.get(a.permission);
 // Pending async callbacks in A must not attach to B's new permission.
 add(a,0,6);assert(b.withdraw());b.approve();b.activate();
 const next=t.disk.get(b.permission);
 assert.notEqual(initial,next);await t.lock.idle();await b.flush();t.check(0);
 assert.equal(a.permitted(),false);assert.equal(b.permitted(),true);
 assert.equal(t.disk.get(b.permission),next);
 add(b,6,1);await b.flush();t.check(1);
 // A failed queue removal must never silently resurrect the old batch.
 const blocked=fixture(mode),c=blocked.page();add(c,0,4);await blocked.lock.idle();
 blocked.rejectWrite=k=>k===c.queue;
 assert.equal(c.withdraw(),false);c.approve();c.activate();
 assert(!c.status().persistent);assert.equal(c.status().waiting,0);
 blocked.rejectWrite=null;await c.flush();blocked.check(0);
 const paused=fixture(mode),p=paused.page(false);add(p,0,1);await p.flush();
 assert.equal(paused.calls.length,0);p.approve();await p.flush();assert.equal(paused.calls.length,0);
 p.activate();add(p,0,3);p.withdraw();await paused.lock.idle();await p.flush();
 assert.equal(paused.calls.length,0);assert(!paused.disk.has(p.queue));
 console.log('PASS:',mode,'consent epochs, stale callbacks, withdrawal and isolated recovery.')
}
function events(e,kind){return e.app.Research.review().filter(r=>r.kind===kind)}
function replies(e,kind){return events(e,0).filter(x=>x.values[4]===kind).map(x=>[x.values[5],x.count]).sort((a,b)=>a[0]-b[0])}
function npc(){
 const e=localRun(),a=e.app,ai=a.level.residents,f=a.level.folks[0];
 assert.match(ai.signal('greet',a.cam,'p1'),/太远|走近/);
 assert.equal(events(e,0).length,0);
 assert(ai.signal('greet',a.cam,null));assert.deepEqual(replies(e,0),[[2,1]]);
 ai.signal('greet',a.cam,f);assert.deepEqual(replies(e,0),[[2,2]]);
 for(const kind of ['ask','help','apologize','trade','learn'])ai.signal(kind,a.cam,f);
 for(const [kind,response] of [[4,3],[8,6],[6,1],[3,4],[2,1]])assert.deepEqual(replies(e,kind),[[response,1]]);
 // A prior pointing/helping intent must not be attributed to a refusal.
 for(const preceding of ['ask','help']){
  const scene=localRun(),actor=scene.app.level.folks[0],people=scene.app.level.residents;
  people.signal(preceding,scene.app.cam,actor);
  assert.match(people.signal('follow',scene.app.cam,actor),/不熟/);
  assert.deepEqual(replies(scene,5),[[0,1]])
 }
 const scene=localRun(),{button,press,app}=scene;
 press('KeyQ');button('signal:follow:p0');assert(!app.level.residents.describe('p0').following);
 press('KeyE');button('act:talk:p0');app.frame(2);
 press('KeyQ');button('signal:follow:p0');assert(app.level.residents.describe('p0').following);
 button('signal:follow:p0');assert(!app.level.residents.describe('p0').following);
 assert.deepEqual(replies(scene,5),[[0,1],[2,1],[5,1]]);
 for(const job of [0,3,4,7]){
  const scene=localRun(),a=scene.app,actor=a.level.folks.find(v=>v.job===job);
  assert(actor);const cam={...a.cam,x:actor.x+.44,z:actor.z};
  a.level.residents.signal('ask',cam,actor);
  assert(a.level.residents.signal('bump',cam,actor));
  assert.deepEqual(replies(scene,9),[[job===3?8:7,1]])
 }
 console.log('PASS: out-of-range hints, auto-selection, refusal, acceptance, farewell and four collision responses.')
}
async function score(){
 const {fit}=await import(pathToFileURL(path.join(root,'server/worker/index.js')).href);
 const e=make({consent:false});e.button('enter');e.button('participate');
 const a=e.app,r=a.Research;
 a.apply('work');a.step(3*86400000);
 const first=events(e,1)[0];assert.equal(first.values[2],6);assert.match(first.description,/身份未明/);
 assert(!a.state.known);assert(!events(e,2).length);
 for(const id of ['observe','farm','farm','work','farm','rest']){
  assert(!a.Sim.cost(a.state,id));a.apply(id);const d=a.Sim.liveDuration(id);if(d)a.step(d*86400000)
 }
 const plays=events(e,1);a.apply('wait',3600,true);
 assert.deepEqual(events(e,1),plays,'passive time must not train intentional choices');
 a.step(80*360*86400000);assert(a.state.dead);a.apply('wait',a.Sim.END-a.state.day);
 assert.equal(a.state.day,a.Sim.END);
 const end=events(e,2).filter(r=>r.values[5]===3),points=end.filter(r=>r.values[4]===0);
 assert.equal(points.length,1);assert.equal(points[0].count,1);
 const score=a.Sim.score(a.state),band=[0,1,10,100,1000,1e4,1e5,1e6,1e7,1e8].filter(n=>score.total>=n).length;
 assert.equal(points[0].values[3],band);
 const rows=r.review();e.button('score');e.button('score');a.apply('wait',1);a.openPacket(e.snapshot());
 assert.deepEqual(r.review(),rows,'reviewing or loading a completed run added votes');
 const bins=end.map(({values:[kind,a,b,c,d,e]})=>({kind,a,b,c,d,e,n:24}));
 const model=fit(bins);assert(r.parseModel(model));
 assert(model.heads[2].some(q=>q[2]===5&&q[3]===band));
 // Four checkpoints with twenty achievements still have four score votes.
 const few=fit([0,1,3,4,6,25].map(d=>({kind:2,a:3,b:1,c:4,d,e:3,n:4})));
 assert(!few.heads[2].some(q=>q[2]===0||q[2]===5));
 // A title-screen inspector must close when a different page revokes.
 e.button('home');e.button('study');e.button('dataReview');
 assert.equal(a.modal,'dataReview');assert.match(e.content(),/初识此身/);
 e.saved.delete(r.permission);e.saved.delete(r.queue);
 e.handlers.storage({key:r.permission,newValue:null});
 assert(!r.allowed);assert.notEqual(a.modal,'dataReview');assert.doesNotMatch(e.content(),/初识此身/);
 console.log('PASS: hidden identity, passive calendar, one final score, no replay votes and cross-page inspector closure.')
}
async function run(){
 for(const mode of ['locks','transactions']){
  await sharing(mode);await recover(mode);await withdrawal(mode);await unavailableStorage(mode)
 }
 await tabVeto();await cleanupUI();
 const t=fixture('denied'),p=t.page();add(p,0,1);await p.flush();t.check(1);
 npc();await score()
}
run().then(()=>assert.equal(attempted,0)).catch(e=>{console.error(e.stack);process.exitCode=1})
 .finally(()=>{globalThis.fetch=previousFetch});
