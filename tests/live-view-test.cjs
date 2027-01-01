'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {openStore}=require('../server/store.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-live-view-')),file=path.join(tmp,'world.sqlite');
let now=1700000000000,s,serial=0;
try{
 s=openStore(file,{now:()=>now});const cfg={era:'tang',seed:618729,role:'merchant',sceneMode:'town',playRulesVersion:1};
 let w=s.create(cfg),id=w.id;
 const tick=(body={kind:'tick'})=>w=s.mutate(id,{expectedRevision:w.revision,commandId:'view-'+(++serial),...body});
 assert(s.liveView(id).needsTick);tick();
 const before=s.snapshot(id),count=s.audit(id).length,contacts=JSON.stringify(s.contacts(id,200,0));
 now+=1000;let v=s.liveView(id);
 // A newly visible person is an event even within the first minute.
 if(v.needsTick){tick();now+=1000;v=s.liveView(id)}
 assert(!v.needsTick);const latest=s.snapshot(id),latestAudit=JSON.stringify(s.audit(id)),latestContacts=JSON.stringify(s.contacts(id,200,0));
 assert.equal(v.revision,latest.revision);assert.equal(v.world.stateHash,latest.stateHash);assert.equal(v.world.committedHour,latest.hour);assert.equal(Math.round((v.world.hour-latest.hour)*3600),1);assert.equal(v.scene.hour,v.world.hour);
 for(let n=0;n<20;n++)assert.equal(s.liveView(id).world.stateHash,latest.stateHash);
 assert.deepEqual(s.snapshot(id),latest);assert.equal(JSON.stringify(s.audit(id)),latestAudit);assert.equal(JSON.stringify(s.contacts(id,200,0)),latestContacts);
 s.close();s=openStore(file,{now:()=>now});assert.equal(s.liveView(id).world.stateHash,latest.stateHash);assert.deepEqual(s.snapshot(id),latest);
 now+=60000;assert(s.liveView(id).needsTick);tick();assert(w.revision>latest.revision);assert(s.contacts(id,200,0).some(p=>p.encounters>=2));
 const v2=s.liveView(id);assert(!v2.needsTick);assert.equal(v2.world.hour,w.hour);
 now+=(86400-Math.round(w.hour*3600))*1000;assert.equal(s.liveView(id).reason,'boundary');tick();assert.equal(w.day,1);assert.equal(w.hour,0);
 const lab=s.create({...cfg,playRulesVersion:undefined});assert.throws(()=>s.liveView(lab.id),/自然时间/);
 console.log('PASS live observation: trusted elapsed time, stable revision/hash/audit/contact data, restart, minute contact, and midnight checkpoint.');
}finally{s?.close();fs.rmSync(tmp,{recursive:true,force:true})}
