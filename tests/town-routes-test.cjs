'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),M=require('../server/model.cjs'),T=require('../server/town-map.cjs'),Routes=require('../server/town-routes.cjs'),{createServer}=require('../server/http.cjs');
const cfg=M.config({era:'tang',seed:618729,sceneMode:'town',role:'merchant'}),r=M.runtime(cfg),l=T.layout(r),weather=M.Chronicle.weather(cfg,r.s.day,6,0);
assert.equal(cfg.townScheduleVersion,1);assert.equal(l.paths.size,16);assert.equal(new Set([...l.paths.values()].map(p=>p.destination)).size,6);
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
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-route-')),file=path.join(tmp,'world.sqlite');let server,base,serial=0;
async function boot(){server=createServer(file);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server){const s=server;server=null;await new Promise(r=>s.close(r))}}
async function req(url,body,code=200){const r=await fetch(base+url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json();assert.equal(r.status,code,JSON.stringify(j));return j}
const url=w=>'/v1/worlds/'+w.id;const sceneState=({revision,...scene})=>scene;
async function command(w,body,code=200){const packet={expectedRevision:w.revision,commandId:'route-'+(++serial),...body};return {packet,result:await req(url(w)+'/commands',packet,code)}}
(async()=>{
 await boot();let w=await req('/v1/worlds',{era:'tang',seed:618729,sceneMode:'town',role:'merchant'},201);
 assert.equal(w.render.geometry.scheduleVersion,1);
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
 await stop();console.log(JSON.stringify({plannedRoutes:l.paths.size,destinations:6,checkedPoints,checkedSegments,positionChecks:'outbound+return every second, static slots and route separation',observedActualId:person.id,oneSecondDistance:Math.hypot(chosen.one.x-chosen.two.x,chosen.one.z-chosen.two.z),sameIdentity:true,weatherSpeed:true,preciseClockHttp:true,seenAtEndpoint:true,forkReloadParity:true,legacyStatic:true}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(tmp,{recursive:true,force:true})})
