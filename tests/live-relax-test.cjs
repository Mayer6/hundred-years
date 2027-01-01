'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {openStore}=require('../server/store.cjs'),M=require('../server/model.cjs'),Town=require('../server/town-map.cjs'),R=require('../server/live-relax.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hy-live-relax-'));const file=path.join(tmp,'world.sqlite');let now=1700000000000,serial=0,s;
const params={era:'tang',seed:618729,role:'merchant',sceneMode:'town',playRulesVersion:1};
// Independent route search over the existing map, not an injected pose.
// Every step is tested again by the authoritative store's move command.
function pathTo(r,start,group){
 const {level,metadata}=Town.layout(r),people=Town.currentPositions(r,M),targets=metadata.sites.filter(t=>group==='fish'?t.name==='河埠':t.type==='farm');
 const step=.9,key=(i,j)=>i+','+j,queue=[[0,0]],prev=new Map([[key(0,0),null]]),coord=(i,j)=>({x:start.x+i*step,z:start.z+j*step}),safe=(a,b)=>{
  for(let k=1;k<=8;k++){let x=a.x+(b.x-a.x)*k/8,z=a.z+(b.z-a.z)*k/8;if(Math.abs(x)>48||Math.abs(z)>48||level.river(x,z)||level.collides(x,z,0))return false;if(people.some(p=>Math.hypot(p.x-x,p.z-z)<.66&&Math.hypot(p.x-x,p.z-z)<Math.hypot(p.x-a.x,p.z-a.z)))return false}
  return true
 };
 let end=null;for(let head=0;head<queue.length;head++){const [i,j]=queue[head],a=coord(i,j);if(targets.some(t=>Math.hypot(a.x-t.x,a.z-t.z)<3.4&&level.canSee(a,t))){end=[i,j];break}for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=i+di,z=j+dj,k=key(x,z);if(prev.has(k))continue;const b=coord(x,z);if(safe(a,b)){prev.set(k,[i,j]);queue.push([x,z])}}}
 assert(end,'actual safe path to '+group+' missing');const rows=[];while(prev.get(key(...end))){rows.push(coord(...end));end=prev.get(key(...end))}return rows.reverse()
}
try{
 s=openStore(file,{now:()=>now});let w=s.create(params),id=w.id,walked=0,steps=0;
 const send=body=>{w=s.mutate(id,{expectedRevision:w.revision,commandId:'live-relax-'+(++serial),...body});return w};
 const act=(action,more={})=>send({kind:'relax',action,region:0,...more});
 assert(!w.relax.at.fish&&!w.relax.at.garden);assert.throws(()=>act('cast'),/实际走到/);assert.throws(()=>act('sow'),/实际走到/);assert.throws(()=>act('cast',{sec:99999}),/字段/);assert.throws(()=>act('cast',{region:3}),/城坊/);
 function walk(group){for(let attempt=0;attempt<5;attempt++){
  if(w.relax.at[group])return;
  const r=M.runtime(M.config(params),[],w.hour);try{if(w.day)M.Sim.advance(r.s,w.day);r.society.sync();let route=pathTo(r,w.render.player,group);for(const p of route){const c=w.render.player,dx=p.x-c.x,dz=p.z-c.z;now+=300;const movement=send({kind:'move',dx,dz,yaw:Math.atan2(dx,-dz),pitch:0,aspect:1.5});steps++;walked+=movement.effect.distance;if(movement.effect.blocked)break;if(w.relax.at[group])return}}finally{r.society.dispose()}
 }assert.fail('could not reach '+group)}
 walk('fish');assert(w.relax.fish.castable);const food=w.state.food,day=w.day,sec=Math.round(w.hour*3600);act('cast');assert.equal(w.day,day);assert.equal(w.state.food,food);assert.equal(w.relax.fish.drift,null);assert.throws(()=>act('reel',{direction:'left'}),/未就绪/);assert.throws(()=>act('cast'),/今日已/);
 now+=4000;send({kind:'tick'});assert(w.relax.fish.ready);const direction=w.relax.fish.drift;const req={kind:'relax',action:'reel',direction,region:0,expectedRevision:w.revision,commandId:'fish-done'};w=s.mutate(id,req);const gain=w.effect.foodProduced;assert(gain===1||gain===2);assert.equal(w.day,day);assert.equal(Math.round(w.hour*3600),sec+4);assert.equal(w.state.food,food+gain);assert.equal(JSON.stringify(s.mutate(id,req)),JSON.stringify(w));assert.throws(()=>act('cast'),/今日已/);
 function cropStage(){const packet=s.renderState(id),r=M.runtime(packet.state.config,packet.events.map(([kind,arg,old])=>({kind,arg,old})),w.hour);try{assert.deepEqual(r.s.relaxLive,packet.state.relaxLive);const level=Town.layout(r).level,stage=level.crop(w.hour).stage;const mesh=level.visible({...w.render.player,serverOnly:true,style:'natural'},0,w.hour).find(o=>o.mesh.key.startsWith('lod:farm:'+stage));assert(mesh,'actual field draw needs '+stage);return stage}finally{r.society.dispose()}}
 walk('garden');const before=w.state.food;act('sow');const planted=w.relax.garden.plot.plantedAt;assert.equal(w.state.food,before-1);assert.equal(w.day,day);assert.equal(w.relax.garden.plot.growthDays,0);assert.equal(cropStage(),'sown');act('water');assert.throws(()=>act('water'),/重复/);assert.throws(()=>act('harvest'),/成熟/);
 now+=(R.GROW-1)*1000;send({kind:'tick'});assert.equal(w.relax.garden.plot.remainingSeconds,1);assert(!w.relax.garden.plot.ready);assert.throws(()=>act('harvest'),/成熟/);const saved=w;s.close();s=openStore(file,{now:()=>now});const {effect:_,...savedState}=saved;assert.equal(JSON.stringify(s.snapshot(id)),JSON.stringify(savedState));now+=1000;send({kind:'tick'});assert(w.relax.garden.plot.ready);assert.equal(w.day*86400+Math.round(w.hour*3600),planted+R.GROW);assert.equal(cropStage(),'ripe');
 const prior=w.state.food;act('harvest');assert(w.effect.foodProduced>=4);assert.equal(w.state.food,prior+w.effect.foodProduced);assert.equal(w.effect.daySpent,0);assert(!w.relax.garden.plot);assert.equal(cropStage(),'cut');
 const hash=w.stateHash;const f=s.fork(id,{expectedRevision:w.revision,commandId:'fork-garden',label:'田园分支'});assert.deepEqual(f.relax,w.relax);assert.equal(f.render.player.x,w.render.player.x);assert.equal(s.snapshot(id).stateHash,hash);
 s.close();s=openStore(file,{now:()=>now});assert.equal(s.snapshot(id).stateHash,hash);assert.equal(s.snapshot(id).relax.garden.harvests,1);
 console.log(JSON.stringify({steps,walkedMeters:+walked.toFixed(1),fishGain:gain,naturalFourSeconds:true,exactSixDays:true,locationRejected:true,regionRejected:true,serverTimeOnly:true,idempotency:true,actualMovement:true,restart:true,fork:true,actualFieldMesh:true}));
}finally{s?.close();fs.rmSync(tmp,{recursive:true,force:true})}
