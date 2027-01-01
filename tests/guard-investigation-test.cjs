'use strict';
// Patrols are ordinary town NPCs using the same route planner and
// line-of-sight checks. These tests drive the game and do not call a GPU.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setup}=require('./traffic-test.cjs');
const {localRun,runPursuit}=require('./social-integration.cjs');
const read=id=>fs.readFileSync(path.join(__dirname,'../src',id+'.js'),'utf8');
const {makeResidents,Sim,validResidentSave}=Function(['core/math','core/simulation','core/resident-data','characters/world-model','characters/residents']
 .map(read).join('\n')+';return {makeResidents,Sim,validResidentSave}')();
const D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),copy=x=>JSON.parse(JSON.stringify(x));
function escalate(env){
 const {level,cam,step}=env,ai=level.residents;
 step();
 for(let i=1;i<=3;i++){
  ai.signal('shout',cam);
  assert.equal(ai.stats().alert,i);
  if(i<3){assert.equal(ai.stats().investigation,null);for(let j=0;j<28;j++)step()}
 }
 return ai.stats().investigation
}
function liveWard(seed){
 const env=setup(seed),{level,step,cam,s}=env,ai=level.residents,before=copy(s);
 const original={...cam};let q=escalate(env);
 assert(q&&q.guard);let chase=0,guard;
 for(let i=0;i<180;i++){
  q=ai.stats().investigation;assert(q);guard=level.folks.find(f=>f.id===q.guard);
  assert(guard&&guard.job===3);
  if(q.phase==='chase'){assert(q.seen);chase++}
  if(q.phase==='question')break;
  const old={x:guard.x,z:guard.z};step();
  assert(D(old,guard)<.2,'Guard teleported');
  assert(!level.collides(guard.x,guard.z,0)&&!level.river(guard.x,guard.z))
 }
 assert.equal(q.phase,'question');assert(q.seen&&q.canExplain);assert(D(guard,cam)<=3.5);
 assert(level.canSee(guard,cam));assert.deepEqual(cam,original,'A guard changed the player camera');
 const saved=ai.save(),reloaded=setup(seed);
 assert.equal(saved.alarm.length,4);assert(validResidentSave(saved,s.day));
 assert(reloaded.level.residents.restore(copy(saved)));reloaded.step();
 const resumed=reloaded.level.residents.stats().investigation;
 assert.equal(resumed.guard,guard.id);assert.equal(resumed.phase,'question');
 assert(resumed.seconds<=q.seconds+1);assert.equal(reloaded.level.residents.describe(guard.id).memory,ai.describe(guard).memory);
 const roleSwap=copy(saved),row=roleSwap.people.find(a=>a[0]==='p0');row[4]=36;
 assert(!validResidentSave(roleSwap,s.day),'A civilian was given a guard-only memory');
 const bad=ai.signal('explain',cam,'p0');assert.match(bad,/卫士/);assert.equal(ai.stats().alert,3);
 const victim=ai.describe(guard);
 const msg=ai.signal('explain',cam,guard.id);
 assert.match(msg,/说清楚/);assert.equal(ai.stats().investigation,null);assert.equal(ai.stats().alert,0);
 assert.equal(ai.describe(guard).activity,'听完解释');
 assert.equal(ai.describe(guard).mood,'平静');
 assert.match(ai.describe(guard).memory,/解释/);assert.equal(ai.describe(guard).attitude,victim.attitude);
 const final=ai.save();assert(!final.alarm&&final.people.every(r=>!r[10]));
 assert.deepEqual(s,before);
 const second=setup(seed);assert(second.level.residents.restore(copy(final)));
 assert.match(second.level.residents.describe(guard.id).memory,/解释/);
 const other=reloaded.level.residents;
 assert.match(other.signal('apologize',reloaded.cam,resumed.guard),/下次/);
 assert.equal(other.stats().alert,0);assert.match(other.describe(resumed.guard).memory,/赔礼/);
 return {seed,guard:guard.id,chasingFrames:chase,lastDistance:+D(guard,cam).toFixed(2)}
}
function occlusion(){
 const env=setup(42),{level,cam,step}=env,ai=level.residents;
 escalate(env);for(let i=0;i<24;i++)step();
 const prev=ai.stats().investigation;
 assert.equal(prev.phase,'question');
 // Move to an actual house through a map transfer, behind a closed wall.
 Object.assign(cam,{x:-8.24,z:17});step();
 assert(level.roomAt(cam.x,cam.z));
 const lost=ai.stats().investigation;assert.equal(lost.phase,'search');assert(!lost.seen&&!lost.canExplain);
 assert.deepEqual([lost.lastX,lost.lastZ],[prev.lastX,prev.lastZ]);
 const consumed=ai.save();
 const resumed=setup(42),again=resumed.level.residents;
 Object.assign(resumed.cam,cam);assert(again.restore(copy(consumed)));resumed.step();
 assert.equal(again.stats().investigation.phase,'search');
 assert.equal(again.stats().investigation.guard,lost.guard);
 assert.match(again.signal('explain',resumed.cam,lost.guard),/面前/);
 assert.equal(again.stats().alert,3);
 let searched=0;
 for(let j=0;j<225;j++){
  resumed.cam.z=17+.22*Math.sin(j*.15);
  const oldCam={...resumed.cam};resumed.step();
  assert.deepEqual(resumed.cam,oldCam);
  const q=again.stats().investigation;
  if(q){
    assert(!q.seen&&q.phase==='search');
    assert(Math.abs(q.lastX-lost.lastX)<.001&&Math.abs(q.lastZ-lost.lastZ)<.001,'Hidden position leaked to guards');
    searched++
  }
 }
 assert(searched>60&&searched<217);assert.equal(again.stats().alert,0);
 assert.equal(again.stats().investigation,null);
 assert.match(again.describe(lost.guard).memory,/没再见到/);
 Object.assign(cam,{x:0,z:13.5});
 for(let j=0;j<25;j++)step();
 assert(ai.stats().investigation?.seen,'A visible player could not be reacquired');
 assert.equal(ai.stats().investigation.phase,'question')
}
function partition(){
 // Isolated wall with no game-specific ray helper. Even if the external
 // interaction picker always returns true, the internal visual ray must
 // still respect geometry and the direction the guard's head is turned.
 const s=Sim.create({seed:42,era:'tang',environment:'都城'}),before=copy(s);
 const guard={id:'p12',job:3,x:3,z:0,homeX:3,homeZ:0,kind:'卫士',name:'顾巡',seed:107};
 const wall={x:1.65,z:0,w:.14,d:4,h:2.4},walls=[wall];
 const ai=makeResidents({folks:[guard],walls,buildings:[],s,river:()=>false,
  collides:(x,z)=>Math.abs(x-wall.x)<.41&&Math.abs(z)<4.27,roomAt:()=>null,canSee:()=>true});
 let t=0;const cam={x:0,z:0,vx:0,vz:0};const step=()=>ai.tick({camera:cam,t:t+=.05,hour:9});
 // A trusted old alarm packet contains a reported location. It does not
 // grant vision. The safety check also covers nearby translucent UI walls.
 const old=ai.save();old.alarm=[0,0,3,159];old.people[0][10]=3;
 assert(ai.restore(old));step();const q=ai.stats().investigation;
 assert.equal(q.phase,'search');assert(!q.seen);
 assert(!ai.perceive(guard,cam,16).seen);assert(ai.perceive(guard,cam,16).heard);
 assert.match(ai.signal('explain',cam),/面前/);
 for(let i=0;i<24;i++){cam.z=Math.sin(i*.11);step();const n=ai.stats().investigation;
  assert.equal(n.phase,'search');assert.deepEqual([n.lastX,n.lastZ],[0,0])}
 assert.deepEqual(before,s);
 // Behind the same guard, a nearby movement is audible but never visible.
 const back={x:guard.x-1.2*Math.sin(guard.rot+guard.gaze),z:guard.z-1.2*Math.cos(guard.rot+guard.gaze)};
 assert(!ai.perceive(guard,back,12).seen)
}
function history(){
 const {app,press,snapshot,button}=localRun();
 const start=snapshot();
 for(let i=0;i<3;i++){press('KeyR');if(i<2)app.frame(28)}
 app.frame(22);
 const ai=app.level.residents,question=ai.stats().investigation;
 assert(question?.canExplain);
 const before=snapshot();assert.deepEqual(app.verify(before),app.state);
 app.apply('observe');
 const afterAction=snapshot();
 assert(afterAction.street?.points.length);assert.deepEqual(app.verify(afterAction),app.state);
 ai.signal('explain',app.cam,question.guard);
 assert.equal(ai.stats().alert,0);assert.match(ai.describe(question.guard).memory,/解释/);
 app.openPacket(before);
 assert.equal(app.level.residents.stats().investigation?.phase,'question');
 assert.equal(app.level.residents.stats().investigation.guard,question.guard);
 app.openPacket(afterAction);button('fork:0');
 const branch=app.level.residents.stats().investigation;
 assert(branch&&branch.phase==='question'&&branch.guard===question.guard);
 assert.match(app.level.residents.describe(branch.guard).memory,/请你留步/);
 assert.equal(snapshot().digest,start.digest,'Physical investigation modified the economic replay');
 assert.deepEqual(app.verify(snapshot()),app.state);
 app.step(30*86400000);assert.equal(app.level.residents.stats().alert,0);
 assert(!app.read('auto').residents.alarm);
 const death=localRun();
 death.press('KeyR');death.app.frame(28);death.press('KeyR');death.app.frame(28);death.press('KeyR');
 death.button('wait:3600');assert(death.app.state.dead);
 assert(!death.app.read('auto').residents.alarm);assert.equal(death.app.level.residents.stats().investigation,null);
 const chase=runPursuit();
 chase.press('KeyR');chase.app.frame(155);
 assert.equal(chase.app.level.pursuit.status().phase,'caught');
 assert.equal(chase.app.level.residents.stats().investigation,null)
}
console.table([0,2,42,618729,24000036].map(liveWard));occlusion();partition();history();
console.log('PASS: nonviolent questioning, explanation, lost sight, obstruction, player freedom, legacy alarm, resuming, fork, death and separate cloth pursuit.');
