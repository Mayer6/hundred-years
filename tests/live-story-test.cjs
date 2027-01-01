'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {openStore}=require('../server/store.cjs'),M=require('../server/model.cjs'),Town=require('../server/town-map.cjs'),Story=require('../server/live-story.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-live-story-')),file=path.join(tmp,'world.sqlite');let now=1700000000000,serial=0,s;
const params={era:'tang',seed:618729,role:'merchant',sceneMode:'town',playRulesVersion:1};
function pathTo(r,start,group){
 const {level,metadata}=Town.layout(r),people=Town.currentPositions(r,M),targets=metadata.sites.filter(t=>t.name===group);
 const step=.9,key=(i,j)=>i+','+j,queue=[[0,0]],prev=new Map([[key(0,0),null]]),coord=(i,j)=>({x:start.x+i*step,z:start.z+j*step}),safe=(a,b)=>{
  for(let k=1;k<=8;k++){let x=a.x+(b.x-a.x)*k/8,z=a.z+(b.z-a.z)*k/8;if(Math.abs(x)>48||Math.abs(z)>48||level.river(x,z)||level.collides(x,z,0))return false;if(people.some(p=>Math.hypot(p.x-x,p.z-z)<.66&&Math.hypot(p.x-x,p.z-z)<Math.hypot(p.x-a.x,p.z-a.z)))return false}
  return true
 };
 let end=null;for(let head=0;head<queue.length;head++){const [i,j]=queue[head],a=coord(i,j);if(targets.some(t=>Math.hypot(a.x-t.x,a.z-t.z)<3.4&&level.canSee(a,t))){end=[i,j];break}for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=i+di,z=j+dj,k=key(x,z);if(prev.has(k))continue;const b=coord(x,z);if(safe(a,b)){prev.set(k,[i,j]);queue.push([x,z])}}}
 assert(end,'actual safe path to '+group+' missing');const rows=[];while(prev.get(key(...end))){rows.push(coord(...end));end=prev.get(key(...end))}return rows.reverse()
}
try{
 s=openStore(file,{now:()=>now});let w=s.create(params),id=w.id;
 const send=body=>w=s.mutate(id,{expectedRevision:w.revision,commandId:'story-'+(++serial),...body});
 const act=(action,answer)=>send({kind:'live-story',action,...(answer===undefined?{}:{answer})});
 const before=s.renderState(id).state.skill,food=w.state.food,coins=w.state.coins;
 assert(w.liveStory.canStart);assert.throws(()=>act('read'),/尚未/);assert.throws(()=>act('answer',5),/实际/);assert.throws(()=>send({kind:'live-story',action:'start',sec:32400}),/参数/);
 act('start');const start= Math.round(w.hour*3600);assert(!w.liveStory.values);assert.equal(w.liveStory.measureIn,12);
 now+=11000;let v=s.liveView(id);if(v.needsTick)send({kind:'tick'});else assert.equal(v.world.liveStory.measureIn,1);assert.throws(()=>act('read'),/尚未/);
 now+=1000;act('read');assert.equal(Math.round(w.hour*3600),start+12);assert(w.liveStory.values);assert.equal(w.day,0);assert.equal(s.renderState(id).state.skill,before);
 const {water,households,per}=w.liveStory.values,answer=water-households*per;assert(w.liveStory.choices.includes(answer));assert.throws(()=>act('answer',answer),/实际/);
 // Reopen before physical traversal to prove the clue is durable.
 s.close();s=openStore(file,{now:()=>now});assert.equal(s.snapshot(id).liveStory.phase,'recorded');
 let walked=0,steps=0;
 for(let attempt=0;attempt<5&&!w.liveStory.at.hall;attempt++){
  const r=M.runtime(M.config(params),[],w.hour);
  try{const route=pathTo(r,w.render.player,'讲堂');for(const p of route){const c=w.render.player,dx=p.x-c.x,dz=p.z-c.z;now+=300;send({kind:'move',dx,dz,yaw:Math.atan2(dx,-dz),pitch:0,aspect:1.5});walked+=w.effect.distance;steps++;if(w.effect.blocked||w.liveStory.at.hall)break}}
  finally{r.society.dispose()}
 }
 assert(w.liveStory.at.hall&&walked>30);assert(w.liveStory.canAnswer);
 const incorrect=w.liveStory.choices.find(x=>x!==answer);act('answer',incorrect);assert.equal(w.effect.correct,false);assert.equal(s.renderState(id).state.skill,before);
 const req={kind:'live-story',action:'answer',answer,expectedRevision:w.revision,commandId:'well-ledger-done'};w=s.mutate(id,req);assert.equal(w.effect.correct,true);assert.equal(w.effect.skillGain,1);assert.equal(s.renderState(id).state.skill,before+1);
 assert.equal(w.day,0);assert.equal(w.state.food,food);assert.equal(w.state.coins,coins);assert.equal(w.liveStory.phase,'completed');
 assert.equal(JSON.stringify(s.mutate(id,req)),JSON.stringify(w));assert.throws(()=>act('answer',answer),/先在/);assert.throws(()=>act('decline'),/已经/);
 const committed=s.snapshot(id),branch=s.fork(id,{expectedRevision:w.revision,commandId:'story-fork',label:'账目分支'});assert.deepEqual(branch.liveStory,w.liveStory);assert.equal(s.renderState(branch.id).state.skill,before+1);assert.deepEqual(s.snapshot(id),committed);
 s.close();s=openStore(file,{now:()=>now});assert.deepEqual(s.snapshot(id),committed);
 const legacy=s.create({...params,playRulesVersion:undefined});assert.throws(()=>s.mutate(legacy.id,{kind:'live-story',action:'start',expectedRevision:legacy.revision,commandId:'legacy'}),/仅正常|故事参数/);
 const decline=s.create(params);let d=s.mutate(decline.id,{kind:'live-story',action:'decline',expectedRevision:decline.revision,commandId:'decline'});assert.equal(d.liveStory.phase,'declined');assert.equal(d.day,0);assert.equal(d.state.food,decline.state.food);
 console.log(JSON.stringify({walkedMeters:+walked.toFixed(1),steps,exactObservationSeconds:12,remoteRejected:true,incorrectNoReward:true,correctSkillGain:1,noDayJump:true,idempotent:true,restart:true,fork:true,decline:true,legacyExcluded:true}));
}finally{s?.close();fs.rmSync(tmp,{recursive:true,force:true})}
