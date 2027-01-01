'use strict';
// Actual HTTP process + durable SQLite file. No user files or public service.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {hasWalResetFix}=require('../server/store.cjs');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'hy-server-test-')),file=path.join(dir,'world.sqlite');
let processRef=null,base,worldId;
const errors=[];
async function boot(){
 const child=spawn(process.execPath,[path.join(root,'server/http.cjs'),file,'0'],{stdio:['ignore','pipe','pipe']});processRef=child;
 child.stderr.on('data',b=>errors.push(b.toString()));
 const port=await new Promise((res,rej)=>{
  let data='',timer=setTimeout(()=>rej(Error('server startup timeout')),10000);
  child.on('error',rej);child.on('exit',c=>{clearTimeout(timer);rej(Error('server exited '+c))});
  child.stdout.on('data',b=>{data+=b;try{let p=JSON.parse(data.split('\n')[0]);clearTimeout(timer);res(p.port)}catch{}});
 });
 base='http://127.0.0.1:'+port;
}
async function stop(force=false){if(!processRef)return;const p=processRef;processRef=null;if(p.exitCode===null&&p.signalCode===null){const done=once(p,'exit');p.kill(force?'SIGKILL':'SIGTERM');await done}}
async function request(url,body,status=200,headers={}){
 const result=await fetch(base+url,body===undefined?{headers}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 const value=await result.json();assert.equal(result.status,status,JSON.stringify(value));return value
}
const route=()=>'/v1/worlds/'+worldId;
let rev=0,serial=0;
async function command(body,status=200,override={}){
 const packet={commandId:'cmd-'+(++serial),expectedRevision:rev,...body,...override};
 const r=await request(route()+'/commands',packet,status);
 if(status===200)rev=r.revision;
 return {packet,result:r}
}
const camera=p=>({x:p.x,y:1.6,z:p.z+1.5,yaw:0,pitch:0,focal:2.5,aspect:.5});
const cap=w=>assert.equal(w.population.activated_current+w.population.unactivated_current,w.population.model_slots);
(async()=>{
 const start=Date.now();await boot();const health=await request('/health');assert(health.ok&&hasWalResetFix(health.sqliteVersion));assert(!hasWalResetFix('3.51.2'));assert(hasWalResetFix('3.50.7'));
 assert((await fetch(base+'/')).ok);
 const candidates=await request('/v1/historical-candidates?year=618&limit=3');assert.equal(candidates.records.length,3);assert(candidates.total>=250);assert.equal((await request('/v1/historical-candidates/Q9701')).name,'Emperor Taizong of Tang');await request('/v1/historical-candidates?limit=999',undefined,400);
 const initial=await request('/v1/worlds',{era:'tang',seed:618729,role:'merchant'},201);
 worldId=initial.id;assert.equal(initial.global.historicalCandidateCount,candidates.total);cap(initial);assert.equal(initial.population.activated,0);
 assert(initial.global.population.total>270000000);assert.equal(initial.global.population.regional.length,6);assert.equal(initial.global.population.total,initial.global.population.distinctPersonModel+initial.global.population.background);
 assert.equal(initial.population.reference.exact,null,'do not invent 618 census');
 const f=await request(route()+'/scene?region=3');assert.equal(f.actors.length,24);
 const actor=f.actors[0],sightingCam=camera(actor);
 const hit=await command({kind:'sight',region:3,camera:sightingCam});
 assert(hit.result.effect.visible.includes(actor.id));assert(hit.result.effect.created>=1);cap(hit.result);
 assert.equal(hit.result.messages.total,0);assert.equal(hit.result.edges,0);
 const onceCount=hit.result.population.seen;
 const duplicate=await request(route()+'/commands',{...hit.packet,expectedRevision:999});
 assert.deepEqual(duplicate,hit.result);assert.equal((await request(route())).revision,1);
 await request(route()+'/commands',{...hit.packet,kind:'wait',days:1},409);
 await command({kind:'wait',days:1},409,{expectedRevision:0});
 const again=await command({kind:'sight',region:3,camera:sightingCam});assert.equal(again.result.effect.created,0);assert.equal(again.result.population.seen,onceCount);
 await command({kind:'sight',region:3,camera:{...sightingCam,x:1000}},400);
 const seen=await request(route()+'/contacts');const old=seen.find(x=>x.id===actor.id);assert(old);assert.equal(old.source,'sight');assert.equal(old.encounters,1);assert.equal(old.detailLevel,1);
 await command({kind:'talk',personId:'n999999g0',camera:sightingCam},409);
 await command({kind:'talk',personId:actor.id,camera:{...sightingCam,z:44}},409);
 const talk=await command({kind:'talk',personId:actor.id,camera:sightingCam});
 assert.equal(talk.result.effect.queued,3);assert.equal(talk.result.messages.pending,3);assert.equal(talk.result.edges,0);
 const arrived=await command({kind:'wait',days:1});
 assert.equal(arrived.result.messages.delivered,3);assert.equal(arrived.result.edges,3);assert.equal(arrived.result.population.seen,onceCount);
 assert(arrived.result.population.activated>onceCount);cap(arrived.result);
 const records=await request(route()+'/contacts');const inherited=records.filter(x=>x.source==='household');
 assert(inherited.length>=1&&inherited.every(p=>p.firstSeenDay===null&&p.heardCount===1));
 // Commit targeted aid, deliberately lose the response body, retry with
 // equivalent reordered JSON, and verify the debit occurred exactly once.
 const aidBefore=await request(route());
 const aid={kind:'aid',personId:actor.id,commandId:'lost-response-aid',expectedRevision:rev};
 const lost=await fetch(base+route()+'/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(aid)});
 assert.equal(lost.status,200);await lost.body.cancel();
 const aidAfter=await request(route());
 assert.equal(aidAfter.revision,rev+1);assert.equal(aidAfter.state.food,aidBefore.state.food-2);
 const aidRetry=await request(route()+'/commands',{expectedRevision:rev,commandId:aid.commandId,personId:actor.id,kind:'aid'});
 assert.equal(aidRetry.revision,aidAfter.revision);assert.deepEqual(await request(route()),aidAfter);
 const aided=(await request(route()+'/contacts')).find(p=>p.id===actor.id);assert.equal(aided.detailLevel,3);assert(aided.details.temperament&&aided.details.household);assert.equal(aided.aidCount,1);
 rev=aidAfter.revision;
 // An indirectly activated household member later appears in the actual
 // server frustum. Promote seen status without allocating a second identity.
 const house=await request(route()+'/scene?region=3'),member=house.actors.find(p=>p.id===inherited[0].id);
 assert(member);await command({kind:'sight',region:3,camera:camera(member)});
 const promoted=(await request(route()+'/contacts')).filter(p=>p.id===member.id);
 assert.equal(promoted.length,1);assert.equal(promoted[0].source,'household');assert.equal(promoted[0].heardCount,1);assert(promoted[0].firstSeenDay!==null);
 // Real training-ready original story suggestions are read-only.
 const previous=(await request(route())).stateHash;const stories=await request(route()+'/stories?region=3');assert(stories.length>=2);assert.equal((await request(route())).stateHash,previous);
 const trade=await command({kind:'act',action:'trade'});assert.equal(trade.result.global.pendingEdges,0);assert.equal(trade.result.global.corridor.pending,0);
 const globalBefore=await request(route());assert(!globalBefore.global.recentEdges.some(e=>e.kind==='trade-asia'));
 const before=await request(route());const sceneBefore=await request(route()+'/scene?region=3');
 // Failure AFTER mutation is rolled back as a complete transaction.
 await command({kind:'act',action:'work',region:1000},400);
 assert.deepEqual(await request(route()),before);
 // One expected revision can commit only once.
 const p1={kind:'clock',hours:1,commandId:'parallel-a',expectedRevision:rev};
 const p2={kind:'clock',hours:1,commandId:'parallel-b',expectedRevision:rev};
 const concurrent=await Promise.all([p1,p2].map(body=>fetch(base+route()+'/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})));
 assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);rev=(await request(route())).revision;
 const updated=await command({kind:'wait',days:3600});assert.equal(updated.result.day,before.day+3600);cap(updated.result);assert.equal(updated.result.global.pendingEdges,0);assert(!updated.result.global.recentEdges.some(e=>e.kind==='trade-asia'),'ordinary sale must not imply distant delivery');
 const afterRecords=await request(route()+'/contacts');
 for(const p of records){const found=afterRecords.find(x=>x.id===p.id);assert(found);assert.deepEqual(found.genome,p.genome);assert.equal(found.age,p.age+10);}const enriched=afterRecords.find(p=>p.id===actor.id);assert.deepEqual(enriched.details,aided.details);assert(enriched.memories.some(m=>m.kind==='aid'));
 const forkBody={expectedRevision:rev,commandId:'http-test-fork',label:'平行假设'};
 const branch=await request(route()+'/forks',forkBody,201);
 assert.equal(branch.dimension,'counterfactual');assert.equal(branch.stateHash,(await request(route())).stateHash);
 const duplicateFork=await request(route()+'/forks',forkBody,201);assert.equal(duplicateFork.id,branch.id);
 const changed=await request('/v1/worlds/'+branch.id+'/commands',{kind:'act',action:'relief',commandId:'branch-only',expectedRevision:0});
 assert.notEqual(changed.stateHash,branch.stateHash);assert.equal((await request(route())).stateHash,branch.stateHash);
 const snapshot=await request(route()+'?region=3'),scene=await request(route()+'/scene?region=3'),audit=await request(route()+'/audit');
 assert.notEqual(scene.weather.temperature,undefined);assert.notEqual(scene.day,sceneBefore.day);assert.equal(snapshot.render.source,'server');
 // Save committed, abruptly stop the actual HTTP process and reopen DB.
 await stop(true);await boot();
 assert.deepEqual(await request(route()+'?region=3'),snapshot);
 assert.deepEqual(await request(route()+'/scene?region=3'),scene);
 assert.deepEqual(await request(route()+'/contacts'),afterRecords);
 assert.deepEqual(await request(route()+'/audit'),audit);{const {effect,...branchSnapshot}=changed;assert.deepEqual(await request('/v1/worlds/'+branch.id),branchSnapshot)}
 const retry=await request(route()+'/commands',updated.packet);assert.deepEqual(retry,updated.result);
 assert.equal((await request(route())).revision,rev);
 // Century, including player death: records remain, current slots rotate.
 for(let i=0;i<8;i++)await command({kind:'wait',days:3600});
 await command({kind:'wait',days:SimRemaining((await request(route())).day)});
 const century=await request(route()),last=await request(route()+'/contacts');
 assert.equal(century.day,36000);cap(century);assert.equal(century.population.activated,afterRecords.length);
 for(const p of afterRecords)assert(last.some(x=>x.id===p.id));
 assert(century.population.activated_current<century.population.activated);
 await request('/v1/worlds',{era:'tang'},403,{Origin:'https://unrelated.invalid'});
 await stop();
 const db=new DatabaseSync(file,{readOnly:true});
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.equal(db.prepare('SELECT count(*) n FROM residents WHERE world=?').get(worldId).n,century.population.activated);
 const size=fs.statSync(file).size;db.close();
 console.log(JSON.stringify({elapsedMs:Date.now()-start,dbBytes:size,firstSeen:onceCount,indirect:inherited.length,afterTenYears:afterRecords.length,afterCentury:century.population.activated,
  currentAfterCentury:century.population.activated_current,delivered:century.messages.delivered,revisions:century.revision,lostResponseAid:true,indirectThenSeen:true,sqliteVersion:health.sqliteVersion,concurrentConflict:true,rollback:true,restartFullParity:true,branchHTTPIsolation:true,actualLoopbackHTTP:true}));
})().catch(e=>{console.error(e,errors.join('').slice(-3000));process.exitCode=1}).finally(async()=>{await stop(true);fs.rmSync(dir,{recursive:true,force:true})});
function SimRemaining(day){return 36000-day}
