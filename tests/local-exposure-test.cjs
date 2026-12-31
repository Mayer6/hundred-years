'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {createServer}=require('../server/http.cjs'),M=require('../server/model.cjs'),G=require('../server/global.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hy-exposure-')),file=path.join(dir,'world.sqlite');let server,base,id,rev=0,serial=0;
async function boot(){server=createServer(file);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server){const prev=server;server=null;await new Promise(resolve=>prev.close(resolve))}}
async function req(url,body,status=200){const r=await fetch(base+url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json();assert.equal(r.status,status,JSON.stringify(j));return j}
const route=()=>'/v1/worlds/'+id;
async function cmd(body){const packet={commandId:'ex-'+(++serial),expectedRevision:rev,...body},result=await req(route()+'/commands',packet);rev=result.revision;return {packet,result}}
const cam=p=>({x:p.x,y:1.6,z:p.z+1.45,yaw:0,pitch:0,focal:2.5,aspect:.5});
function rows(sql,...params){const db=new DatabaseSync(file,{readOnly:true});try{return db.prepare(sql).all(...params)}finally{db.close()}}
const narrow=async slot=>{const offset=Math.min(slot%1000,976);return {offset,actor:(await req(route()+'/scene?region='+Math.floor(slot/1000)+'&offset='+offset)).actors.find(x=>x.slot===slot)}};
(async()=>{
 // Mathematical parity with existing full population at multiple days,
 // including first handover day, random slots, all historical starts.
 let comparisons=0;for(const [i,era] of Object.keys(M.starts).entries()){
  const seed=(618729+i*9271)>>>0;for(const day of [0,3600,10800,36000]){
   const pop=M.makePopulation({seed,era,locals:0,day});
   for(let n=0;n<256;n++){const slot=(Math.imul(n+1,38779)+i*1573) % 1000000,p=pop.person(slot),q=M.populationIdentityAt(seed,slot,day);assert.equal(q.personId,p.personId);assert.equal(q.joinedDay,p.joinedDay);assert.equal(q.region,p.region);assert(q.exitDay>day);comparisons++}
  }
 }
 const sample=Array.from({length:1000},(_,i)=>M.populationIdentityAt(618729,3000+i,0));
 let a=G.localEdge('household',sample,618729,'same','3'),b=G.localEdge('household',[...sample].reverse(),618729,'same','3');assert.deepEqual(a.recipients.map(p=>p.personId).sort(),b.recipients.map(p=>p.personId).sort());
 await boot();const newWorld=await req('/v1/worlds',{era:'tang',seed:618729,role:'merchant'},201);id=newWorld.id;
 assert.equal(newWorld.global.localExposure.uniqueEver,0);
 const actor=(await req(route()+'/scene?region=3')).actors.find(p=>p.age>=20);
 await cmd({kind:'sight',region:3,camera:cam(actor)});assert.equal((await req(route()+'/exposures')).uniqueEver,0);
 const first=await cmd({kind:'talk',personId:actor.id,camera:cam(actor)});assert.equal(first.result.effect.queued,3);assert.equal(first.result.global.localExposure.uniqueEver,0);
 const arrived=await cmd({kind:'wait',days:1});assert(arrived.result.effect.delivered===3);
 const em=await req(route()+'/exposures?region=3');assert(em.uniqueEver>30&&em.uniqueEver<=em.receipts);assert(em.repeatedReceipts>0||em.receipts===em.uniqueEver);assert.equal(em.currentUnactivated+em.currentActivated,em.current);assert.equal(em.uniqueEver,em.current);
 const firstRows=rows('SELECT * FROM local_exposure_people WHERE world=?',id);assert.equal(em.uniqueEver,firstRows.length);
 // A repeat HTTP command does not allocate additional identities or receipts.
 assert.deepEqual(await req(route()+'/commands',arrived.packet),arrived.result);
 assert.deepEqual(await req(route()+'/exposures?region=3'),em);
 // Distinct event receipts may hit the same identity. Confirm dedup exactly.
 for(let i=0;i<4;i++){const p=(await narrow(actor.slot)).actor;assert(p.id===actor.id);await cmd({kind:'talk',personId:p.id,offset:Math.min(p.slot%1000,976),camera:cam(p)});await cmd({kind:'wait',days:1})}
 const many=await req(route()+'/exposures?region=3'),receiptRows=rows('SELECT * FROM local_exposure_receipts WHERE world=?',id);
 assert.equal(many.receipts,receiptRows.length);assert.equal(many.uniqueEver,new Set(receiptRows.map(row=>row.person_id)).size);assert(many.repeatedReceipts>0);
 for(const row of receiptRows){const people=rows('SELECT * FROM local_exposure_people WHERE world=? AND person_id=?',id,row.person_id)[0];assert.equal(M.populationIdentityAt(618729,people.slot,row.day).personId,row.person_id)}
 const target=rows('SELECT p.* FROM local_exposure_people p LEFT JOIN residents r ON p.world=r.world AND p.person_id=r.person_id WHERE p.world=? AND r.person_id IS NULL AND p.last_day>=? ORDER BY p.last_day DESC LIMIT 1',id,(await req(route())).day-1)[0];assert(target);
 const {offset,actor:visible}=await narrow(target.slot);assert.equal(visible.id,target.person_id);assert.equal(visible.edgeExposure,null,'unseen NPC data should not expose private simulated awareness yet');
 const beforeSeen=await req(route()+'/exposures?region=3');
 const seen=await cmd({kind:'sight',region:3,offset,camera:cam(visible)});assert(seen.result.effect.visible.includes(target.person_id));
 const afterSeen=await req(route()+'/exposures?region=3');assert.equal(afterSeen.uniqueEver,beforeSeen.uniqueEver);assert.equal(afterSeen.receipts,beforeSeen.receipts);assert(afterSeen.currentUnactivated<beforeSeen.currentUnactivated);assert(afterSeen.currentActivated>beforeSeen.currentActivated);
 const promoted=(await req(route()+'/contacts?limit=200')).find(p=>p.id===target.person_id);assert(promoted&&promoted.edgeExposure);assert.equal(promoted.edgeExposure.count,target.receipts);assert(promoted.edgeExposure.topic);
 const talked=await cmd({kind:'talk',personId:visible.id,offset,camera:cam(visible)});assert(talked.result.effect.modeledTopic);assert((await req(route()+'/contacts?limit=200')).find(p=>p.id===visible.id).memories.some(m=>m.kind==='talk'&&m.summary.includes('推演')));
 // Fork duplicates identity ledger and leaves original independent.
 const beforeFork=await req(route()+'/exposures'),fork=await req(route()+'/forks',{commandId:'ex-fork',expectedRevision:rev,label:'传播假设'},201);assert.deepEqual(await req('/v1/worlds/'+fork.id+'/exposures'),beforeFork);
 // Skip ahead, pending event delivered on the due day, not on the jump day.
 const due=(await req(route())).day+1;
 const skipped=await cmd({kind:'wait',days:3600});assert(skipped.result.effect.delivered>0);
 const newReceipts=rows('SELECT * FROM local_exposure_receipts WHERE world=? AND day>=?',id,due);assert(newReceipts.length>0);assert(newReceipts.every(x=>x.day===due));
 const older=await req(route()+'/exposures?region=3');assert(older.formerSlotOccupants>0);assert.equal(older.current+older.formerSlotOccupants,older.uniqueEver);assert(older.currentUnactivated<=skipped.result.population.unactivated_current);
 assert.deepEqual(await req('/v1/worlds/'+fork.id+'/exposures'),beforeFork);
 // Round-trip actual stored data and migration-compatible legacy event.
 const final=await req(route()),detail=await req(route()+'/contacts?limit=200');await stop();await boot();assert.deepEqual(await req(route()),final);assert.deepEqual(await req(route()+'/contacts?limit=200'),detail);assert.deepEqual(await req(route()+'/exposures?region=3'),older);
 await req(route()+'/exposures?region=1000',undefined,400);await stop();
 const db=new DatabaseSync(file);assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.prepare('INSERT INTO influence VALUES(?,?,?,?,?,?)').run(id,'legacy-fixture',0,'aid',3,JSON.stringify(G.edge('aid',1000,1,'old',3)));db.close();
 await boot();const legacy=await req(route()+'/exposures?region=3');assert.equal(legacy.legacyUnattributedEvents,1);assert.equal(legacy.uniqueEver,older.uniqueEver);await stop();
 console.log(JSON.stringify({comparisons,uniqueBeforePromotion:many.uniqueEver,receipts:many.receipts,repeatReceipts:many.repeatedReceipts,unactivatedBefore:beforeSeen.currentUnactivated,unactivatedAfter:afterSeen.currentUnactivated,activatedAfter:afterSeen.currentActivated,formerSlotOccupantsAfterTenYears:older.formerSlotOccupants,lateDeliveryDay:due,lateEvaluationDay:skipped.result.day,legacyEventNotInvented:true,branchParity:true,restartParity:true,actualHTTP:true,promotedTopic:talked.result.effect.modeledTopic}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});
