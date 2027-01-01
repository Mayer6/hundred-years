'use strict';
const {openStore}=require('../server/store.cjs'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-live-server-'));let now=1700000000000,serial=0,s;
try{
 const file=path.join(tmp,'world.sqlite');s=openStore(file,{now:()=>now});let w=s.create({era:'tang',seed:618729,role:'merchant',sceneMode:'town',playRulesVersion:1});const id=w.id;assert.equal(w.playRulesVersion,1);assert.equal(w.day,0);const command=body=>s.mutate(id,{expectedRevision:w.revision,commandId:'live-'+(++serial),...body});
 for(const denied of [{kind:'wait',days:30},{kind:'clock',seconds:7200},{kind:'tick',seconds:7200},{kind:'finish-after-death'},{kind:'move',dx:1,dz:0,yaw:0,pitch:0,aspect:1.5}])assert.throws(()=>command(denied));
 now+=220;w=command({kind:'move',dx:.8,dz:0,yaw:0,pitch:0,aspect:1.5});assert(w.effect.distance<=.8);assert.throws(()=>command({kind:'move',dx:.8,dz:0,yaw:0,pitch:0,aspect:1.5}));now+=780;w=command({kind:'tick'});assert.equal(Math.round(w.hour*3600),9*3600+1);assert(w.effect.visible.length>0);assert(w.effect.visible.every(id=>s.contacts(w.id,200,0).some(p=>p.id===id)));const cash=w.state.coins;
 w=command({kind:'act',action:'work'});assert.equal(w.day,0);assert.equal(w.state.coins,cash);assert(w.liveAction);const due=w.liveAction.dueAt;now+=3*86400000-1000;w=command({kind:'tick'});assert(w.liveAction);assert.equal(w.day,3);assert.equal(Math.round(w.hour*3600),due%86400-1);
 const saved=w;s.close();s=openStore(file,{now:()=>now});assert.deepEqual(s.snapshot(id,0).liveAction,saved.liveAction);now+=1000;w=command({kind:'tick'});assert.equal(w.liveAction,null);assert.equal(w.day,3);assert.equal(Math.round(w.hour*3600),due%86400);assert(w.effect.completed?.kind==='completed');
 const cashAfter=w.state.coins;w=command({kind:'tick'});assert.equal(w.state.coins,cashAfter);const saved2=s.snapshot(id,0);const branch=s.fork(id,{expectedRevision:w.revision,fromRevision:w.revision,commandId:'live-fork',label:'自然分支'});assert.equal(branch.playRulesVersion,1);assert.equal(branch.hour,w.hour);assert.deepEqual(s.snapshot(id,0),saved2);
 // A genuine natural elapsed interval may kill the character, after which
 // the server allows only one exact continuing-century calculation.
 now+=80*360*86400000;w=command({kind:'tick'});assert(w.state.dead);const d=w.day;assert(d<36000);w=command({kind:'finish-after-death'});assert.equal(w.day,36000);assert.throws(()=>command({kind:'finish-after-death'}));
 // Real nearby conversation: record the meeting now; do not grant an
 // entire day's skill and relationship effects until naturally completed.
 let t=s.create({era:'tang',seed:618729,role:'merchant',sceneMode:'town',playRulesVersion:1});const tid=t.id;
 const send=body=>s.mutate(tid,{expectedRevision:t.revision,commandId:'talk-'+(++serial),...body});
 t=send({kind:'sight'});const scene=s.scene(tid,0,0),speaker=scene.actors.find(a=>Math.hypot(a.x-scene.player.x,a.z-scene.player.z)<=4);assert(speaker);
 t=send({kind:'talk',personId:speaker.id});assert(t.liveAction&&t.liveAction.id==='talk');assert.equal(t.day,0);const beforeTalk=s.contacts(tid,200,0).find(p=>p.id===speaker.id);assert.equal(beforeTalk.talks,1);
 t=send({kind:'talk',personId:speaker.id});assert(t.effect.repeat);assert.equal(t.day,0);assert.equal(s.contacts(tid,200,0).find(p=>p.id===speaker.id).talks,1);
 now+=86400000;t=send({kind:'tick'});assert.equal(t.day,1);assert.equal(t.liveAction,null);assert.equal(t.effect.completed.kind,'completed');
 console.log('PASS SQLite normal world: no supplied time, rate-limited movement, actual due-time work, restart, branch and death-only century.');
}finally{s?.close();fs.rmSync(tmp,{recursive:true,force:true})}
