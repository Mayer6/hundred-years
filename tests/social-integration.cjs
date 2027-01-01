'use strict';
// Integration of the real browser controller, keyboard, HUD, save preview,
// event handlers and simulation in memory. WebGL rendering and storage are
// the only substantial stand-ins. No files, sockets or live saves are written.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const read=file=>fs.readFileSync(path.join(root,file+'.js'),'utf8');
const modules=['core/math','core/research','core/traveler-profile','core/npc-costumes','core/local-avatar','graphics/outfit-budget','ui/avatar-library','ui/workbench','ui/research-panel','characters/cropped-hair','characters/natural-head','characters/traveler-body','characters/traveler-gear','characters/traveler-head','graphics/real-materials','graphics/traveler-materials','graphics/character-stage','ui/traveler-view','scenes/avenue-life','scenes/capital-dressing','scenes/market-lanes','core/history','core/counsel','core/chronicle','core/court','core/population','core/contact-world','core/society','ui/geography','ui/population','ui/world-panel','scenes/changan','scenes/wards','scenes/monuments','scenes/quarter','ui/city','core/simulation','core/resident-data','core/branch-state','ui/cover','ui/journeys','audio/resident-voice','ui/neighbors','ui/inquiry','ui/portrait-view',
  'characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/generations','characters/recollections','characters/carry-props','characters/neighborhood-conversation','characters/facial-rig','characters/world-model','characters/residents','characters/lost-property','characters/traffic','characters/pursuit',
  'characters/humans','characters/attire','characters/dialogue','scenes/carriage','scenes/parcel','scenes/pouch','scenes/town','scenes/landmarks','scenes/rooms',
  'scenes/harbor','scenes/wilderness','scenes/world'];
const scripts=modules.map(read).join('\n')+`
 const {innerWidth,innerHeight,matchMedia}=window;
 const Stream={loaded:()=>true,request:()=>true,initial:()=>[],nearby:()=>[],ensure:async()=>{}};
 paint=()=>{};
 function renderer(){
  return {mesh(key,build){
    if(['valley','field','townGround'].includes(key))build({box(){},tri(){},quad(){},beam(){}});
    if(window.ready&&key.startsWith('actor:portrait:'))return {key,delta:true,done:[1,1,1,1,1,1]};
    return {key}
  },clear(){},render(camera,scene,time,hour,day,quality){window.view={camera,quality,travelers:scene.filter(o=>o.traveler),actors:scene.filter(o=>o.actorId),sceneKeys:scene.map(o=>o.mesh.key)}}}
 }
`+read('game');
const nil=()=>{},clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
function make({hash='',saved=new Map(),consent=true,width=1600,height=900,coarse=false,ready=false,quota=Infinity}={}){
 const elements=new Map(),handlers={},style={},ctx=new Proxy({},{get:(o,k)=>o[k]||nil});
 const el=id=>{
  if(!elements.has(id)){
   const flags=new Set();
   const e={id,hidden:false,innerHTML:'',textContent:'',title:'',style:{},dataset:{},getContext:()=>ctx,
    width:640,height:480,querySelectorAll:()=>[],setAttribute:nil,firstChild:{setAttribute:nil},
    replaceChildren(){this.innerHTML=''},focus:nil,addEventListener:nil,
    classList:{toggle:(k,on)=>on?flags.add(k):flags.delete(k),add:k=>flags.add(k),remove:k=>flags.delete(k),contains:k=>flags.has(k)}};
   elements.set(id,e)
  }
  return elements.get(id)
 };
 // One monotonic clock drives both event handlers and RAF. Advancing it
 // alone also models an input or visibility change between two frames.
 let wall=1000;
 const perf={now:()=>wall};
 const advanceWall=ms=>{
  if(!Number.isFinite(ms)||ms<0)throw Error('Invalid virtual duration');
  wall+=ms;return wall
 };
 const document={hidden:false,createElement:()=>({click(){elements.set('lastFile',this.download)}}),getElementById:el,querySelectorAll:()=>[],addEventListener:(k,h)=>handlers[k]=h};
 const window={innerWidth:width,innerHeight:height,ready,matchMedia:()=>({matches:coarse}),addEventListener:(k,h)=>handlers[k]=h};
 if(consent&&!saved.has('hundred-years/research/consent-v1'))saved.set('hundred-years/research/consent-v1','yes.01020304a1b2c3d4');
 const storage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>{
  const total=quota===Infinity?0:[...saved.entries()].filter(([name])=>name!==k).reduce((sum,[name,value])=>sum+Buffer.byteLength(name+value),Buffer.byteLength(k+v));
  if(total>quota)throw Error('QuotaExceededError');
  saved.set(k,v)
 },removeItem:k=>saved.delete(k)};
 const app=Function('performance','advanceWall','location','document','window','localStorage','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','crypto',
  scripts+`
  return {Sim,TravelerView,TravelerProfile,NPCCostumes,LocalAvatar,AvatarLibrary,Research,Workbench,StudyPanel,checkConfig,Chronicle,PalaceChronicle,DroughtInquiry,archiveMaxBytes,archiveText,contactDirty,worldPanel,get society(){return society},residentJob,validPursuitParty,command,packet,verify,fingerprint,previewLoad,openPacket,save,read,write,apply,nearest,refreshNearby,sampleJourneys,
    get state(){return state},get level(){return level},get cam(){return cam},get modal(){return modal},get demo(){return demo},
    get nav(){return nav},get person(){return conversation},get goal(){return goal},get ops(){return ops},get t(){return elapsed},
    get hour(){return hour},get busy(){return busy},get speed(){return speed},
    get wall(){return performance.now()},elapse:advanceWall,
    step(ms=50){loopOnce(advanceWall(ms))},
    start(seed=618729,environment='都城',at={},h=9,contact=false){enterGame(Sim.create({...custom,seed,environment,role:'artisan',...(contact?{worldVersion:1,contextVersion:1}:{})}),[],at,'本地正本',h,{speed:0})},
    frame(n=1,dt=.05){for(let i=0;i<n;i++)loopOnce(advanceWall(1000*dt))},
    go(x,z,yaw=0){Object.assign(cam,{x,z,yaw,vx:0,vz:0,feet:0,vy:0});refreshNearby()}
  };`)(perf,advanceWall,{hash,protocol:'file:'},document,window,storage,nil,nil,nil,nil,{getRandomValues:v=>{v[0]=618729;return v}});
 app.visible=on=>{
  if(document.hidden===!on)return;
  document.hidden=!on;handlers.visibilitychange()
 };
 const key=(code,down=true)=>handlers[down?'keydown':'keyup']({code,preventDefault:nil,repeat:false});
 const button=label=>handlers.click({target:{closest:()=>({dataset:{do:label},disabled:false})}});
 function press(code){key(code);key(code,false)}
 const upload=async p=>el('upload').onchange({target:{value:'memory',files:[{text:async()=>JSON.stringify(p),size:JSON.stringify(p).length}]}});
 const snapshot=()=>clone(app.packet());
 const content=()=>el('content').innerHTML+el('pBottom').innerHTML;
 return {app,el,key,press,button,snapshot,content,upload,handlers,storage,saved,view:()=>window.view}
}
const findings=[],cases=[];
async function check(name,fn){
 try{await fn();cases.push({name,result:'pass'})}
 catch(e){findings.push({name,detail:String(e.message).slice(0,375),at:e.stack.split('\n').find(line=>line.includes('social-integration'))});
  cases.push({name,result:'FAIL'})}
}
const assertEquivalent=(app,initial)=>{
 const live=app.packet();
 assert.equal(live.digest,initial.digest,'Economic digest changed');
 assert.deepEqual(live.events,initial.events,'An ambient action created a history event');
 assert.deepEqual(app.verify(live),app.state,'History diverged');
 assert.deepEqual(app.Sim.score(app.state),app.Sim.score(app.verify(initial)))
};
function fitCurrentCheck(app,p){
 // Recompute the ordinary consistency field to isolate semantic validation
 // from transmission errors and exercise the same input as a legacy packet.
 const copy=clone(p);delete copy.check;copy.check=app.fingerprint(copy);return copy
}
const person=(app,id)=>app.level.folks.find(f=>f.id===id);
function localRun(){
 const env=make(),{app}=env;
 app.start();app.frame(1);
 return env
}
function runPursuit(){
 const env=make(),{app,button}=env;app.start();
 button('tour:8');app.frame();assert.equal(app.level.pursuit.status().phase,'running');
 return env
}
function makeMismatched(env,role,legacy){
 const {app,snapshot}=env;
 if(role==='guard')env.press('KeyR');
 const p=snapshot(),q=p.pursuit,used=new Set([q.owner,q.runner,...q.guards,...q.witnesses]);
 const wrong=app.level.folks.find(f=>!['p0','p5'].includes(f.id)&&!used.has(f.id)&&
    (role==='runner'||role==='witness'?f.job===3:role==='minor'?f.job===6:role==='guard'?f.job!==3:f.job!==0)).id;
 if(role==='guard')q.guards[0]=wrong;
 else if(role==='witness')q.witnesses[0]=wrong;
 else if(role==='minor')q.runner=wrong;
 else q[role]=wrong;
 if(legacy){delete p.check;return p}
 return fitCurrentCheck(app,p)
}
async function audit(){
 await check('Q lists the street, E opens the weaver, Z and Escape preserve context',()=>{
  const {app,press,button,content,snapshot}=localRun(),base=snapshot();
  press('KeyQ');assert.equal(app.modal,'neighbors');assert.match(content(),/北市追踪/);
  assert.match(content(),/signal:greet:p0/);button('close');press('KeyE');
  assert.equal(app.person.id,'p0');assert.equal(app.modal,'actions');
  press('KeyZ');press('Escape');assert.equal(app.person.id,'p0');press('Escape');
  assert.equal(app.modal,'');assertEquivalent(app,base)
 });
 await check('R escalation, cooldown, apology and immediate release',()=>{
  const {app,el,press,button,snapshot}=localRun(),base=snapshot(),ai=app.level.residents;
  press('KeyR');assert.equal(ai.stats().alert,1);assert(ai.stats().responding);
  press('KeyR');assert.equal(ai.stats().alert,1,'Repeated key bypassed cooldown');
  app.frame(29);press('KeyR');app.frame();assert.equal(ai.stats().alert,2);
  assert(['flee','fear'].includes(person(app,'p0').intent));
  press('KeyQ');assert.equal(app.modal,'neighbors');button('signal:apologize:p0');
  assert.equal(ai.stats().alert,0);assert.equal(ai.describe('p0').activity,'接受赔礼');
  assert.equal(person(app,'p0').pose,'bow');
  app.frame(8);assert(el('pulse').hidden);assertEquivalent(app,base)
 });
 await check('Companion trust gate, local save, reload, departure',()=>{
  const {app,el,button,press,snapshot,content}=localRun(),base=snapshot();
  press('KeyQ');button('signal:follow:p0');assert(!app.level.residents.describe('p0').following);
  assert.match(el('bark').innerHTML,/不熟/);assertEquivalent(app,base);
  press('KeyE');button('act:talk:p0');app.frame(2);
  const afterTalk=snapshot();assert.equal(app.Sim.relation(app.state,'p0').visits,1);
  press('KeyQ');button('signal:follow:p0');assert(app.level.residents.describe('p0').following);
  button('save:one');const saved=app.read('one');assert.deepEqual(app.verify(saved),app.state);
  button('signal:follow:p0');assert(!app.level.residents.describe('p0').following);
  button('load:one');assert.equal(app.modal,'confirm');button('applyLoad');
  assert(app.level.residents.describe('p0').following);press('KeyQ');assert.match(content(),/结束同行/);
  button('signal:follow:p0');assert(!app.level.residents.describe('p0').following);
  assertEquivalent(app,afterTalk)
 });
 await check('East Street pouch via real E, Q, claim, manual save and reload',()=>{
  const {app,button,press,content,snapshot}=localRun();
  // launchTour checkpoints the current ordinary journey before switching.
  const old=snapshot();
  button('tour:7');app.frame();assert(app.demo);const base=snapshot();
  assert.equal(app.level.lost.status().phase,'lost');assert.equal(app.nearest()?.type,'lost');
  press('KeyE');assert.equal(app.modal,'pouch');assert.match(content(),/pouch:take/);
  button('pouch:take');assert.equal(app.level.lost.status().phase,'carried');assert(app.nav?.property);
  press('KeyQ');assert.match(content(),/东街遗物/);button('pouch:inspect');button('pouch:call');
  assert.equal(app.level.residents.stats().alert,0);
  button('save:two');const held=app.read('two');assert.equal(held.lost.phase,'carried');
  assert.deepEqual(app.read('auto'),old);app.openPacket(held);assert(app.demo&&held.labOnly);
  press('KeyQ');button('pouch:inspect');assert.match(content(),/pouch:return/);
  button('pouch:return');assert.equal(app.level.lost.status().phase,'returned');
  assert(app.level.residents.describe('p5').offer);assertEquivalent(app,base);
  const done=snapshot();app.openPacket(done);
  assert.equal(app.level.lost.status().phase,'returned');assert(app.level.residents.describe('p5').attitude>=18)
 });
 await check('North market Q menu, paused clock, R summons guards, no harassment',()=>{
  const {app,button,press,snapshot,content,el}=runPursuit(),base=snapshot();
  press('KeyQ');assert.equal(app.modal,'chase');assert.match(content(),/chase:track/);
  const prior=app.level.pursuit.save();app.frame(38);assert.deepEqual(app.level.pursuit.save(),prior);
  button('chase:track');assert.equal(app.level.pursuit.status().mode,'track');press('KeyR');
  assert(app.level.pursuit.status().called);assert.equal(app.level.residents.stats().alert,0);
  app.frame(150);assert.equal(app.level.pursuit.status().phase,'caught');
  assert(el('pursuitBox').hidden);assert(!app.nav?.chase);assertEquivalent(app,base)
 });
 await check('Direct keyboard sprint and E can intercept without a menu or teleport',()=>{
  const {app,key,press,snapshot}=runPursuit(),base=snapshot();
  key('ShiftLeft');key('KeyW');
  for(let n=0;n<35&&!app.level.pursuit.canIntercept(app.cam);n++)app.frame();
  key('KeyW',false);key('ShiftLeft',false);
  assert(app.level.pursuit.canIntercept(app.cam),'A real straight sprint never reached interception distance');
  press('KeyE');assert.equal(app.level.pursuit.status().reason,'player');assert.equal(app.modal,'');
  assertEquivalent(app,base)
 });
 await check('Old hy-1 packet without resident state remains playable',()=>{
  const {app,snapshot,press}=localRun();
  const p=clone(app.sampleJourneys()[0]);app.openPacket(p);
  assert.deepEqual(app.verify(p),app.state);
  assert.equal(app.level.lost.status().phase,'inactive');
  assert.equal(app.level.pursuit.status().phase,'inactive');assert(snapshot().residents);
  const old=clone(p);delete old.check;app.openPacket(old);app.frame(3);
  press('KeyQ');assert.equal(app.modal,'neighbors');assert.deepEqual(app.verify(snapshot()),app.state)
 });
 await check('Demo selection isolates all official save slots',()=>{
  const {app,button}=localRun();
  app.apply('observe');app.apply('work');app.save('fork');
  const snap=()=>['auto','fork','rank'].map(k=>clone(app.read(k))),before=snap();
  for(const i of [0,7,8,1,8,7,5,6,0]){
   button('tour:'+i);assert.equal(app.demo,true);
   if(i===7)assert.equal(app.level.pursuit.status().phase,'inactive');
   if(i===8)assert.equal(app.level.lost.status().phase,'inactive');
   button('home');assert.deepEqual(snap(),before)
  }
 });
 for(const [env,id] of [['都城','p25'],['都城','p90'],['乡村','p49'],['山林','p1']]){
  await check(env+' rejects unavailable resident '+id,()=>{
   const {app,snapshot}=make();app.start(42,env);const p=snapshot();p.residents.people[0][0]=id;
   assert.throws(()=>app.verify(fitCurrentCheck(app,p)),/居民/);
   delete p.check;assert.throws(()=>app.verify(p),/居民/)
  })
 }
 await check('All residents match the stable historical job table',()=>{
  const {app}=localRun();
  for(const f of app.level.folks){
   assert.equal(app.residentJob(f.id),f.job,f.id);
   assert.equal(app.residentJob(Number(f.id.slice(1))),f.job,f.id)
  }
  for(const bad of ['p25','p90','p00','toString',25,-1,90,undefined,null])assert.equal(app.residentJob(bad),-1)
 });
 for(const role of ['owner','runner','guard','witness','minor'])for(const legacy of [false,true]){
  await check('Semantic pursuit validation '+role+(legacy?' legacy':' checksum'),()=>{
   const env=runPursuit(),bad=makeMismatched(env,role,legacy);
   assert.throws(()=>env.app.verify(bad),/追踪|追逐|职业|角色|居民|记录/,'Wrong '+role+' passed verify')
  })
 }
 for(const role of ['owner','runner','guard','missing roster','missing witness','missing runner']){
  await check('Running chase rejects '+role+' conflict',()=>{
   const {app,snapshot,press}=runPursuit();
   if(role==='guard')press('KeyR');
   const p=snapshot(),q=p.pursuit;
   assert(app.validPursuitParty(q,p.residents));
   if(role==='missing roster')delete p.residents;
   else if(role.startsWith('missing ')){
    const id=role==='missing runner'?q.runner:q.witnesses[0];
    p.residents.people=p.residents.people.filter(row=>row[0]!==id)
   }else{
    const id=role==='guard'?q.guards[0]:q[role];
    p.residents.people.find(row=>row[0]===id)[8]=1
   }
   assert(!app.validPursuitParty(q,p.residents));
   assert.throws(()=>app.verify(fitCurrentCheck(app,p)),/追踪|追逐|职业|角色|居民|记录/);
   delete p.check;assert.throws(()=>app.verify(p))
  })
 }
 await check('Chase actors cannot simultaneously become companions',()=>{
  const {app,press,snapshot}=runPursuit();
  press('KeyR');
  const q=app.level.pursuit.status(),ai=app.level.residents;
  for(const id of [q.owner,q.runner,...q.guards,...q.witnesses]){
   const target=person(app,id);if(!target.pursuit)continue;
   // Move the interaction point near each actor. A completed/permanent
   // testimony may still be in q.witnesses after the actor becomes available.
   const cam={x:target.x,z:target.z+.1};
   const response=ai.signal('follow',cam,target);
   assert(!ai.describe(target).following);
   assert.match(response,/急事|稍后|走近/)
  }
  assert.deepEqual(app.verify(snapshot()),app.state)
 });
 await check('Settled chase permits later friendship with a former participant',()=>{
  const {app,press,snapshot}=runPursuit();
  press('KeyR');app.frame(180);
  const p=snapshot();assert.equal(p.pursuit.phase,'caught');
  const row=p.residents.people.find(r=>r[0]===p.pursuit.owner);row[8]=1;
  assert(app.validPursuitParty(p.pursuit,p.residents));
  assert.deepEqual(app.verify(fitCurrentCheck(app,p)),app.state)
 });
 await check('Fast travel settles a running chase in autosave, not just on screen',()=>{
  const {app,button,snapshot}=runPursuit();
  app.openPacket(snapshot());app.frame();assert(app.demo);
  button('go:7');app.frame(3);
  assert.equal(app.level.pursuit.status().phase,'escaped');
  const p=snapshot();assert(p.labOnly);assert.equal(p.pursuit?.phase,'escaped');
  app.openPacket(p);assert.equal(app.level.pursuit.status().phase,'escaped');
  assert.equal(app.level.residents.stats().alert,0)
 });
 await check('A fatal time jump cannot leave a running encounter behind an end panel',()=>{
  const {app,button,snapshot}=runPursuit();
  app.openPacket(snapshot());app.frame();button('wait:3600');
  assert(app.state.dead);assert.equal(app.level.pursuit.status().phase,'escaped');
  const p=snapshot();assert(p.labOnly);assert.equal(p.pursuit?.phase,'escaped');
  assert.deepEqual(app.verify(p),app.state);
  app.openPacket(p);assert.equal(app.level.pursuit.status().phase,'escaped')
 });
 await check('North market normal entry and an immediate same-day time jump',()=>{
  const {app,press,button,content}=localRun();
  press('KeyQ');button('chase:open');assert.match(content(),/chase:find/);
  button('chase:find');assert.equal(app.nav?.name,'北市布摊');
  app.go(.15,-6.4,.18);
  press('KeyQ');button('chase:open');assert.match(content(),/chase:start/);
  button('chase:start');assert.equal(app.level.pursuit.status().phase,'running');
  button('hour:18');
  const saved=app.read('auto');assert.equal(saved.pursuit?.phase,'escaped');
  assert.equal(saved.pursuit.reason,'jump');
  app.openPacket(saved);assert.equal(app.level.pursuit.status().phase,'escaped')
 });
 await check('Active alarm survives save and can be settled after reloading',()=>{
  const {app,press,button,snapshot}=localRun();
  press('KeyR');app.frame(28);press('KeyR');app.frame(3);
  const packet=snapshot();assert.equal(packet.residents.alarm[2],2);
  app.openPacket(packet);assert.equal(app.level.residents.stats().alert,2);
  assert.equal(app.level.residents.describe('p0').alert,2);
  button('signal:apologize:p0');
  assert.equal(app.level.residents.stats().alert,0);
  assert.equal(app.level.residents.describe('p0').activity,'接受赔礼');
  assert(!app.packet().residents.alarm)
 });
 await check('Reject a child recruited as companion and contradictory alarm levels',()=>{
  const {app,snapshot}=localRun();
  for(const corrupt of [p=>p.residents.people.find(r=>r[0]==='p15')[8]=1,
    p=>p.residents.alarm=[0,13500,2,45],
    p=>{p.residents.alarm=[0,13500,1,45];p.residents.people[0][10]=3}]){
   const bad=snapshot();corrupt(bad);
   assert.throws(()=>app.verify(fitCurrentCheck(app,bad)),/居民/)
  }
 });
 await check('Guards complete an interrupted pursuit after true-controller reload',()=>{
  const {app,press,snapshot}=runPursuit();
  press('KeyR');app.frame(6);const p=snapshot();
  assert.equal(p.pursuit.phase,'running');assert.equal(p.pursuit.called,1);
  app.openPacket(p);app.frame(155);
  assert.equal(app.level.pursuit.status().reason,'guard');
  assert.equal(snapshot().pursuit?.reason,'guard');assert(snapshot().labOnly);assertEquivalent(app,p)
 });
 await check('A past witness can join later without corrupting the active pursuit',()=>{
  const {app,snapshot}=runPursuit();
  app.frame(55);
  const p=snapshot(),id=p.pursuit.witnesses.find(k=>!person(app,k).pursuit);
  assert(id,'No witness returned to the street');
  p.residents.people.find(r=>r[0]===id)[8]=1;
  assert(app.validPursuitParty(p.pursuit,p.residents));
  assert.deepEqual(app.verify(fitCurrentCheck(app,p)),app.state)
 });
 await check('A fatal jump ends active alarms and escorts while retaining personal memories',()=>{
  const {app,button,press}=localRun();
  press('KeyR');app.frame(28);press('KeyR');assert.equal(app.level.residents.stats().alert,2);
  const memory=app.level.residents.describe('p0').memory;
  button('wait:3600');assert(app.state.dead);
  const p=app.read('auto');
  assert(!p.residents.alarm);assert(!p.residents.people.some(row=>row[8]||row[10]||row[11]));
  assert.deepEqual(app.verify(p),app.state);
  app.openPacket(p);
  assert.equal(app.level.residents.stats().alert,0);assert.equal(app.level.residents.describe('p0').memory,memory);
  app.start();button('act:talk:p0');button('signal:follow:p0');
  assert(app.level.residents.describe('p0').following);
  button('wait:36000');assert.equal(app.state.day,app.Sim.END);
  assert.equal(app.level.residents.stats().followers,0);
  assert(!app.read('auto').residents.people.some(row=>row[8]))
 });
 await check('Failed pursuit load keeps live world, digest, demo flag and auto save untouched',()=>{
  const env=runPursuit(),{app,snapshot,handlers,el}=env,bad=makeMismatched(env,'owner',false);
  app.start(80235);app.apply('observe');app.apply('work');const before=snapshot(),old=app.level,auto=clone(app.read('auto'));
  app.openPacket(bad);
  const changed=app.level!==old||snapshot().digest!==before.digest;
  const afterLoad=app.read('auto');handlers.pagehide();const afterHide=app.read('auto');
  assert(!changed&&JSON.stringify(auto)===JSON.stringify(afterLoad)&&JSON.stringify(auto)===JSON.stringify(afterHide),
    JSON.stringify({toast:el('toast').textContent,changed,before:before.digest,after:snapshot().digest,
       autoImmediately:afterLoad?.digest,autoAfterPageHide:afterHide?.digest}))
 });
 await check('Real upload preview refuses semantically wrong occupation before confirmation',async()=>{
  const env=runPursuit(),{app,snapshot,upload}=env,bad=makeMismatched(env,'runner',false);
  app.start(785);app.apply('work');const before=snapshot();
  await upload(bad);assert.notEqual(app.modal,'confirm','Malformed imported role reached the confirmation dialog');
  assert.deepEqual(snapshot(),before)
 });
 await check('Carried pouch and running pursuit coexist and restore independently',()=>{
  const {app,button,snapshot}=localRun();
  app.go(.63,10.6,.28);app.frame(4);button('pouch:take');
  assert.equal(app.level.lost.status().phase,'carried');
  app.go(.15,-6.4,.18);button('chase:start');app.frame();
  assert.equal(app.level.pursuit.status().phase,'running');
  const both=snapshot();assert.equal(both.lost.phase,'carried');assert.equal(both.pursuit.phase,'running');
  app.openPacket(both);
  assert.equal(app.level.lost.status().phase,'carried');assert.equal(app.level.pursuit.status().phase,'running');
  button('chase:call');app.frame(200);
  assert.equal(app.level.pursuit.status().phase,'caught');assert.equal(app.level.lost.status().phase,'carried')
 });
 console.table(cases);
 for(const finding of findings)console.log(JSON.stringify(finding));
 console.log(cases.length-findings.length+'/'+cases.length+' checks passed.');
 if(findings.length)process.exitCode=1
}
if(require.main===module)audit().catch(e=>{console.error(e);process.exitCode=1});
module.exports={make,runPursuit,localRun,makeMismatched,fitCurrentCheck};
