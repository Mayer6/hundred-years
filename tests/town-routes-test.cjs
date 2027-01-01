'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),M=require('../server/model.cjs'),T=require('../server/town-map.cjs'),Routes=require('../server/town-routes.cjs'),{createServer}=require('../server/http.cjs');
const cfg=M.config({era:'tang',seed:618729,sceneMode:'town',role:'merchant'}),r=M.runtime(cfg),l=T.layout(r),weather=M.Chronicle.weather(cfg,r.s.day,6,0);
assert.equal(cfg.townScheduleVersion,2);assert.equal(l.paths.size,16);assert.equal(new Set([...l.paths.values()].map(p=>p.destination)).size,6);
let checkedPoints=0,checkedSegments=0;
const reserved=new Set();for(const [slot,p] of l.paths){
 const person=l.people[slot],home=l.positions[slot],site=l.level.sites.find(s=>s.name===p.destination);
 assert(person.age>=18);assert.deepEqual(p.route[0],home);assert(Math.hypot(p.route.at(-1).x-site.x,p.route.at(-1).z-site.z)<=4);
 for(let j=0;j<p.route.length;j++){
  const a=p.route[j];const key=a.x+'/'+a.z;assert(!reserved.has(key),'paths must not share any grid point');reserved.add(key);
  assert(l.positions.every((q,i)=>i===slot||Math.hypot(a.x-q.x,a.z-q.z)>=1));assert(!l.level.collides(a.x,a.z,0)&&!l.level.river(a.x,a.z));checkedPoints++;
  if(j){const b=p.route[j-1];assert.equal(Math.hypot(a.x-b.x,a.z-b.z),1);for(let i=1;i<10;i++){const x=b.x+(a.x-b.x)*i/10,z=b.z+(a.z-b.z)*i/10;assert(!l.level.collides(x,z,0)&&!l.level.river(x,z));assert(l.positions.every((q,k)=>k===slot||Math.hypot(x-q.x,z-q.z)>=.99));checkedSegments++}}
 }
 const homeTime=Routes.position(p,home,person,6,weather),dep=homeTime.schedule.departSecond,ret=homeTime.schedule.returnSecond,speed=homeTime.schedule.speedMps;
 assert.deepEqual([homeTime.x,homeTime.z],[home.x,home.z]);assert.equal(homeTime.schedule.phase,'home');
 let prev=homeTime;
 for(let t=dep;t<dep+Math.ceil(p.length/speed)+1;t++){
  const q=Routes.position(p,home,person,t/3600,weather);assert(Math.hypot(q.x-prev.x,q.z-prev.z)<=speed+1e-3);prev=q
 }
 assert.deepEqual([prev.x,prev.z],[p.route.at(-1).x,p.route.at(-1).z]);assert.equal(prev.schedule.phase,'work');assert.equal(Routes.position(p,home,person,12,weather).schedule.phase,'work');
 prev=Routes.position(p,home,person,(ret-1)/3600,weather);
 for(let t=ret;t<ret+Math.ceil(p.length/speed)+1;t++){
  const q=Routes.position(p,home,person,t/3600,weather);assert(Math.hypot(q.x-prev.x,q.z-prev.z)<=speed+1e-3);prev=q
 }
 assert.deepEqual([prev.x,prev.z],[home.x,home.z]);assert.equal(prev.schedule.phase,'home');
 const rainy=Routes.position(p,home,person,6,{sky:'rain'});assert.equal(rainy.schedule.speedMps,1);assert(rainy.schedule.departSecond>=dep);
}
const legacy=structuredClone(cfg);delete legacy.townScheduleVersion;const old=M.runtime(legacy);assert.equal(T.layout(old).paths.size,0);assert.deepEqual(T.currentPositions(old,M),T.layout(old).positions);old.hour=12;assert.deepEqual(T.currentPositions(old,M),T.layout(old).positions);
// Reproduce the v1 roster-only eviction, then impose the v2 identity
// contract. No location or site changes between the first two snapshots.
const fixturePositions=[];for(let z=10;z<=22;z+=4)for(const x of [-12,-4,4,12])fixturePositions.push({x,z});
fixturePositions.push({x:0,z:6});const fixtureLevel={sites:[{name:'织坊',x:0,z:0}]},fixtureSpawn={x:40,z:40};
const fixturePeople=fixturePositions.map((_,i)=>({personId:'fixture-'+i,job:'织工',age:i===16?17:30,seed:i}));
const before=Routes.plan(fixtureLevel,fixturePositions,fixturePeople,()=>true,fixtureSpawn),grown=structuredClone(fixturePeople);grown[16].age=18;
const after=Routes.plan(fixtureLevel,fixturePositions,grown,()=>true,fixtureSpawn);
assert.equal(before.size,14);assert.equal(after.size,14);assert(before.has(15));assert(!after.has(15));assert(after.has(16));
const assigned=Routes.assign(before,fixturePeople),pinned=Routes.plan(fixtureLevel,fixturePositions,grown,()=>true,fixtureSpawn,assigned);
assert.deepEqual(pinned,before);assert(pinned.has(15));assert(!pinned.has(16));
const only=assigned.find(a=>a.personId==='fixture-15');
const blocked=Routes.plan(fixtureLevel,fixturePositions,grown,()=>false,fixtureSpawn,[only]).get(15);
assert.equal(blocked.destination,'织坊');assert.equal(blocked.reason,'route-obstructed');
const obstruction=Routes.position(blocked,fixturePositions[15],grown[15],12,{sky:'rain'});
assert.equal(obstruction.schedule.phase,'blocked');assert.equal(obstruction.schedule.moving,false);assert.deepEqual([obstruction.x,obstruction.z],[fixturePositions[15].x,fixturePositions[15].z]);
assert.equal(Routes.position(blocked,fixturePositions[15],grown[15],6,{sky:'clear'}).schedule.phase,'home');
assert.equal(Routes.plan({sites:[]},fixturePositions,grown,()=>true,fixtureSpawn,[only]).get(15).reason,'workplace-unavailable');
assert.deepEqual(Routes.plan(fixtureLevel,fixturePositions,grown,()=>true,fixtureSpawn,[only]).get(15).destination,'织坊');
const generationChange=structuredClone(grown);generationChange[15].personId='fixture-15-replacement';
assert.equal(Routes.plan(fixtureLevel,fixturePositions,generationChange,()=>true,fixtureSpawn,[only]).size,0);
const jobChange=structuredClone(grown);jobChange[15].job='农人';
assert.equal(Routes.plan(fixtureLevel,fixturePositions,jobChange,()=>true,fixtureSpawn,[only]).size,0);
// An older v1 config keeps its original allocation and metadata.
// For v2 the same immutable appointment registry is reconstructed at
// later dates; only still-current identities and matching jobs are active.
const v1=M.runtime({...cfg,townScheduleVersion:1}),v1layout=T.layout(v1);
assert.equal(v1layout.metadata.scheduleVersion,1);assert(!Object.hasOwn(v1layout.metadata,'appointments'));assert.deepEqual(v1layout.paths,l.paths);v1.society.dispose();
const later=M.runtime(cfg,[{kind:'wait',arg:360,old:0}],12),ll=T.layout(later);
assert.deepEqual(ll.appointments,l.appointments);
const laterPeople=new Map(ll.people.map((p,i)=>[p.personId,{p,i}]));
let stableAfterYear=0;
for(const a of l.appointments){
 const live=laterPeople.get(a.personId);
 if(live&&live.p.job===a.job&&live.p.age>=18){const route=ll.paths.get(live.i);assert(route);assert.equal(route.destination,a.destination);stableAfterYear++}
}
assert(stableAfterYear>0);assert.equal(ll.metadata.appointments,l.appointments.length);
assert.equal(ll.metadata.plannedRoutes+ll.metadata.blockedRoutes+ll.metadata.inactiveAppointments,ll.metadata.appointments);
later.society.dispose();
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-route-')),file=path.join(tmp,'world.sqlite');let server,base,serial=0;
async function boot(){server=createServer(file);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server){const s=server;server=null;await new Promise(r=>s.close(r))}}
async function req(url,body,code=200){const r=await fetch(base+url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json();assert.equal(r.status,code,JSON.stringify(j));return j}
const url=w=>'/v1/worlds/'+w.id;const sceneState=({revision,...scene})=>scene;
async function command(w,body,code=200){const packet={expectedRevision:w.revision,commandId:'route-'+(++serial),...body};return {packet,result:await req(url(w)+'/commands',packet,code)}}
(async()=>{
 await boot();let w=await req('/v1/worlds',{era:'tang',seed:618729,sceneMode:'town',role:'merchant'},201);
 assert.equal(w.render.geometry.scheduleVersion,2);
 // Compute a future instant at which at least one real route is visible.
 const future=M.runtime(cfg,[{kind:'wait',arg:1,old:0}],6),fl=T.layout(future),fw=M.Chronicle.weather(cfg,1,6,0);
 let chosen;
 for(const path of fl.paths.values()){
  const p=fl.people[path.slot],start=Routes.position(path,fl.positions[path.slot],p,6,fw).schedule.departSecond;
  for(let t=start+1;t<start+Math.floor(path.length/1.25)-1;t++){
   future.hour=t/3600;const one=T.scene(future,T.spawn,M).actors.find(a=>a.slot===path.slot&&a.schedule?.moving);future.hour=(t+1)/3600;const two=T.scene(future,T.spawn,M).actors.find(a=>a.slot===path.slot&&a.schedule?.moving);
   if(one&&two&&Math.hypot(one.x-two.x,one.z-two.z)>.3){chosen={t,one,two};break}
  }if(chosen)break
 }
 assert(chosen,'visible commuting resident needed');
 // Jump across midnight, then advance exactly one second via HTTP.
 let step=await command(w,{kind:'clock',seconds:86400-9*3600+chosen.t});w=step.result;assert.equal(w.day,1);
 let view=await req(url(w)+'/scene?region=0'),person=view.actors.find(a=>a.id===chosen.one.id);assert(person);assert.deepEqual([person.x,person.z],[chosen.one.x,chosen.one.z]);assert.equal(person.schedule.moving,true);
 const contacts=await req(url(w)+'/contacts?limit=200');assert(view.visibleIds.every(id=>contacts.some(c=>c.id===id)));
 const saved=w;const savedView=view;
 step=await command(w,{kind:'clock',seconds:1});w=step.result;assert.equal(Math.round(w.hour*3600),chosen.t+1);assert.deepEqual(await req(url(w)+'/commands',step.packet),step.result);
 view=await req(url(w)+'/scene?region=0');person=view.actors.find(a=>a.id===chosen.two.id);assert.deepEqual([person.x,person.z],[chosen.two.x,chosen.two.z]);
 assert.deepEqual(person.genome,chosen.one.genome);assert.equal(person.slot,chosen.one.slot);assert.equal(person.id,chosen.one.id);
 const fork=await req(url(w)+'/forks',{expectedRevision:w.revision,fromRevision:saved.revision,commandId:'route-fork',label:'晨间本人的路径'},201);
 assert.deepEqual(sceneState(await req(url(fork)+'/scene?region=0')),sceneState(savedView));
 const persisted=await req(url(w));await stop();await boot();assert.deepEqual(await req(url(w)),persisted);assert.deepEqual(await req(url(w)+'/scene?region=0'),view);
 const advanced=await command(fork,{kind:'clock',seconds:1});assert.deepEqual(sceneState(await req(url(advanced.result)+'/scene?region=0')),sceneState(view));
 await command(w,{kind:'clock',seconds:1,hours:1},400);
 // Preserve an actually seen person through a later year, a branch, and
 // process reload; the appointment remains attached to that generation.
 const yr=await command(w,{kind:'wait',days:360}),year=yr.result;
 assert.equal(year.day,361);assert.equal(year.render.geometry.appointments,16);
 const known=(await req(url(year)+'/contacts?limit=200')).find(p=>p.id===person.id);
 assert(known&&known.firstSeenDay<=1);
 const yrscene=await req(url(year)+'/scene?region=0');
 const yrbranch=await req(url(year)+'/forks',{expectedRevision:year.revision,commandId:'yearly-roster-fork',label:'一年后'},201);
 assert.deepEqual(sceneState(await req(url(yrbranch)+'/scene?region=0')),sceneState(yrscene));
 const yrsnapshot=await req(url(year));await stop();await boot();
 assert.deepEqual(await req(url(year)),yrsnapshot);assert.deepEqual(await req(url(year)+'/scene?region=0'),yrscene);
 await stop();console.log(JSON.stringify({plannedRoutes:l.paths.size,destinations:6,checkedPoints,checkedSegments,positionChecks:'outbound+return every second, static slots and route separation',observedActualId:person.id,oneSecondDistance:Math.hypot(chosen.one.x-chosen.two.x,chosen.one.z-chosen.two.z),sameIdentity:true,weatherSpeed:true,preciseClockHttp:true,seenAtEndpoint:true,forkReloadParity:true,legacyStatic:true,legacyV1:true,rosterEvictionReproduced:true,incumbentPreserved:true,blockedAndReopened:true,noInheritance:true,stableAfterYear,yearForkReload:true}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(tmp,{recursive:true,force:true})})
