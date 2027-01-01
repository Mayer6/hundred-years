'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{createServer}=require('../server/http.cjs'),M=require('../server/model.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hy-promises-')),file=path.join(dir,'world.sqlite');let server,base;
async function boot(){server=createServer(file);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server){const s=server;server=null;await new Promise(r=>s.close(r))}}
async function req(u,body,code=200){const r=await fetch(base+u,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),v=await r.json();assert.equal(r.status,code,JSON.stringify(v));return v}
const url=id=>'/v1/worlds/'+id,cam=p=>({x:p.x,y:1.6,z:p.z+1.45,yaw:0,pitch:0,focal:2.5,aspect:.5});
let serial=0;async function cmd(w,body,code=200){const packet={expectedRevision:w.revision,commandId:'p-'+(++serial),...body};return {packet,result:await req(url(w.id)+'/commands',packet,code)}}
async function current(w,slot){const offset=Math.min(slot%1000,976),region=Math.floor(slot/1000);const data=await req(url(w.id)+'/scene?region='+region+'&offset='+offset);const actor=data.actors.find(a=>a.slot===slot);assert(actor);return {actor,offset,region,camera:cam(actor)}}
async function approach(w,slot){let c=await current(w,slot);w=(await cmd(w,{kind:'sight',region:c.region,offset:c.offset,camera:c.camera})).result;c=await current(w,slot);w=(await cmd(w,{kind:'talk',personId:c.actor.id,offset:c.offset,camera:c.camera})).result;return {w,personId:c.actor.id}}
const choices=(w,slot,personId,choice,code=200)=>current(w,slot).then(c=>cmd(w,{kind:'commitment',personId,promiseId:'grain:'+personId,choice,offset:c.offset,camera:c.camera},code));
const fork=(w,label,fromRevision=w.revision)=>req(url(w.id)+'/forks',{expectedRevision:w.revision,fromRevision,commandId:'fk-'+(++serial),label},201);
const list=(w,personId)=>req(url(w.id)+'/commitments'+(personId?'?personId='+personId:''));
(async()=>{
 await boot();let w=await req('/v1/worlds',{era:'tang',seed:618729,role:'merchant'},201);
 // No unobserved/unspecified NPC offer, and GET is read-only.
 assert.equal((await list(w,'n3005g0')).offer,null);
 const c=await approach(w,3005);w=c.w;const person=c.personId;const offer=await list(w,person);assert(offer.offer);assert.equal(offer.offer.choices.length,2);assert.equal(offer.offer.choices[1].deltaFood,0);
 assert.deepEqual(await req(url(w.id)),w.effect?Object.fromEntries(Object.entries(w).filter(([k])=>k!=='effect')):w);
 const declineBranch=await fork(w,'不答应'),declined=(await choices(declineBranch,3005,person,'decline')).result;
 assert.equal(declined.state.food,declineBranch.state.food);assert.equal(declined.state.coins,declineBranch.state.coins);assert.equal(declined.day,declineBranch.day);assert.equal((await list(declined,person)).items[0].status,'declined');assert.equal((await list(declined,person)).offer,null);
 const a=await choices(w,3005,person,'accept');w=a.result;assert.equal(w.state.food,c.w.state.food);assert.equal(w.state.coins,c.w.state.coins);assert.equal(w.day,c.w.day);assert.deepEqual(await req(url(w.id)+'/commands',a.packet),a.result);
 assert.equal((await list(w,person)).items[0].status,'promised');await choices(w,3005,person,'fulfil',409);
 const acceptedRev=w.revision,accepted=await list(w,person),keep=await req(url(w.id));
 const explainBranch=await fork(w,'说明情况'),explained=(await choices(explainBranch,3005,person,'explain')).result;assert.equal(explained.state.food,explainBranch.state.food);assert.equal((await list(explained,person)).items[0].status,'explained');
 const waitBranch=await fork(w,'迟到');const waited=(await cmd(waitBranch,{kind:'wait',days:8})).result;assert.equal((await list(waited,person)).items[0].status,'overdue');assert.equal(waited.state.food,waitBranch.state.food);await choices(waited,3005,person,'fulfil',409);
 const lateExplanation=(await choices(waited,3005,person,'explain')).result;assert.equal(lateExplanation.state.food,waited.state.food);assert.equal((await list(lateExplanation,person)).items[0].status,'explained');
 assert.deepEqual(await req(url(w.id)),keep);assert.deepEqual(await list(w,person),accepted);
 // Crash/reload before the agreed date, then physically encounter same ID.
 await stop();await boot();assert.deepEqual(await list(w,person),accepted);
 w=(await cmd(w,{kind:'wait',days:1})).result;const before=await req(url(w.id)),residentBefore=(await req(url(w.id)+'/contacts?limit=200')).find(x=>x.id===person);
 const f=await choices(w,3005,person,'fulfil');w=f.result;assert.equal(w.effect.status,'fulfilled');assert.equal(w.effect.deliveryGrain,2);assert.equal(before.state.food-w.state.food,2);assert.equal(w.day,before.day+2);
 assert.deepEqual(await req(url(w.id)+'/commands',f.packet),f.result);
 const residentAfter=(await req(url(w.id)+'/contacts?limit=200')).find(x=>x.id===person);assert.equal(residentAfter.aidCount,residentBefore.aidCount+1);assert(residentAfter.memories.some(x=>x.kind==='promise-fulfil'));assert.deepEqual(residentAfter.genome,residentBefore.genome);
 assert.equal((await list(w,person)).items[0].status,'fulfilled');await choices(w,3005,person,'fulfil',409);
 const historical=await fork(w,'回到约定',acceptedRev);assert.deepEqual(await list(historical,person),accepted);
 // A successor occupying the same slot cannot inherit a previous promise.
 let elder=await req('/v1/worlds',{era:'tang',seed:618729,role:'merchant'},201);
 const slot=Array.from({length:1000},(_,i)=>3000+i).find(i=>M.populationIdentityAt(618729,i,0).exitDay<3600);
 const e=await approach(elder,slot);elder=e.w;const old=e.personId;assert((await list(elder,old)).offer);elder=(await choices(elder,slot,old,'accept')).result;
 const after=(await cmd(elder,{kind:'wait',days:3600})).result;assert.equal((await list(after,old)).items[0].status,'unavailable');const newActor=(await current(after,slot)).actor;assert.notEqual(newActor.id,old);assert.equal((await list(after,newActor.id)).items.length,0);
 // Candidate scoring stays a read-only exact single-step preview. The
 // promise itself has one resource-bearing branch; there is no point
 // dropping options with approximate utility to save a non-existent call.
 const stories=await req(url(w.id)+'/stories?region=3');assert(stories.every(x=>x.preview.executed===false&&!x.modelPreview&&x.output.choices.some(c=>c.action==='abstain')));
 const diagnostic=await req(url(w.id)+'/stories?region=3&diagnostic=1');assert(diagnostic.every(x=>x.modelPreview));assert.deepEqual(await list(w,person),(await list(w,person)));
 await stop();
 console.log(JSON.stringify({acceptedNoDebit:true,rejectedNoDebit:true,explainedNoDebit:true,overdueNoDebit:true,fulfilGrain:2,fulfilSameIdentity:true,duplicateNoDebit:true,restart:true,historicalRestore:true,successorNoInheritance:true,actualHTTP:true,exactPreviewDefault:true,diagnosticOptIn:true,modelComputeSavingsClaim:false}))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});
