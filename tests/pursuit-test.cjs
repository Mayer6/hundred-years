'use strict';
// Use real traffic, schedules and walking constraints. The player in these
// scenarios walks a bounded number of metres per step, never moving the NPCs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=id=>fs.readFileSync(path.join(__dirname,'..','src',id+'.js'),'utf8');
const modules=['core/math','core/simulation','core/resident-data',
  'characters/traits','characters/generations','characters/recollections','characters/world-model','characters/residents','characters/lost-property','characters/traffic','characters/pursuit',
  'scenes/town','scenes/landmarks','scenes/rooms','scenes/harbor','scenes/world'];
const {world,Sim,validPursuitSave,makePursuit}=Function('Stream',modules.map(read).join('\n')+
  '\nreturn {world,Sim,validPursuitSave,makePursuit}')({loaded:()=>true,request:()=>true,nearby:()=>[]});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),clone=x=>JSON.parse(JSON.stringify(x));
function setup(seed=618729,environment='都城'){
  const s=Sim.create({era:'tang',seed,environment,role:'artisan',system:'翻译',lat:34.26,lon:108.94});
  const level=world({mesh(key,build){
    if(['valley','townGround','field'].includes(key))build({box(){},tri(){},quad(){}});
    return {key}
  }},s);
  const p=level.pursuit||makePursuit({...level,s}),ai=level.residents,cars=level.traffic;
  const cam={x:.15,z:-6.4,yaw:.18,feet:0,vx:0,vz:0};
  const byId=id=>level.folks.find(f=>f.id===id);
  let now=0,moving=0,largestStep=0,guardMoves=0,sceneFrames=0;
  function step(hour=9,rain=0,photo=null){
    const actors=level.folks.filter(f=>f.pursuit),old=actors.map(f=>[f.x,f.z]);
    const args={camera:cam,t:now,hour,rain,photo};now+=.05;sceneFrames++;
    cars.tick(args);p.tick(args);ai.tick(args);level.lost.tick(args);
    actors.forEach((f,i)=>{
      const d=Math.hypot(f.x-old[i][0],f.z-old[i][1]);
      largestStep=Math.max(largestStep,d);if(d>.01&&f.pursuit==='runner')moving++;
      if(d>.01&&f.pursuit==='guard')guardMoves++;
      assert(d<.24,'Teleport '+f.id);
      assert(!level.collides(f.x,f.z,0)&&!level.river(f.x,f.z),'Actor inside obstacle '+f.id);
      assert(!cars.blocked(f.x,f.z),'Walked through cart '+f.id);
    })
  }
  const start=()=>{const response=p.act('start',cam);step();return response};
  return {s,p,ai,cam,step,level,start,cars,byId,stats:()=>({moving,largestStep,guardMoves,sceneFrames})}
}
module.exports={setup,validPursuitSave};
function pursue(mode,seed,environment='都城'){
  const {p,ai,cam,level,s,start,step,cars,byId,stats}=setup(seed,environment);
  const initial=clone(s),before={...cam};
  assert(p.canStart(cam));assert.equal(p.save(),undefined);
  assert.equal(p.status().phase,'inactive');
  assert.match(start(),/北门/);
  assert.deepEqual(cam,before,'Encounter seized control of camera');
  const beginning=p.status(),r=byId(beginning.runner),owner=byId(beginning.owner);
  assert.equal(owner.id,'p1');assert.equal(r.id,'p10');
  assert.equal(r.pursuit,'runner');assert.equal(owner.pursuit,'owner');
  assert(beginning.seen>=1);assert(!p.canIntercept(cam));
  assert.match(p.act('intercept',cam),/两米/);assert.equal(p.status().phase,'running');
  if(mode!=='player')p.act(mode,cam);
  let closest=Infinity,best=0,wasVisible=false;
  for(let i=0;i<865&&p.status().phase==='running';i++){
    const dx=r.x-cam.x,dz=r.z-cam.z,d=dist(cam,r);
    if(mode==='player'||mode==='track'){
      cam.yaw=Math.atan2(dx,-dz);
      if(mode==='player'&&p.canIntercept(cam)){
        cam.yaw+=Math.PI;assert(!p.canIntercept(cam),'Intercepted a runner behind the player');
        cam.yaw-=Math.PI;
        const text=p.act('intercept',cam);
        assert.match(text,/拦下/);break
      }
      const move=mode==='track'?Math.max(0,Math.min(.21,d-4.1)):.255;
      // Respect the same ground and crowd collision constraints as the player.
      for(const bias of [0,.5,-.5,.95,-.95,1.53,-1.53]){
        const x=cam.x+Math.sin(cam.yaw+bias)*move,z=cam.z-Math.cos(cam.yaw+bias)*move;
        if(level.collides(x,z,0)||cars.blocked(x,z,0)||level.folks.some(f=>Math.hypot(x-f.x,z-f.z)<.55))continue;
        cam.vx=(x-cam.x)*20;cam.vz=(z-cam.z)*20;cam.x=x;cam.z=z;break
      }
    }
    const untouched={...cam},snapshot=p.status();
    closest=Math.min(closest,d);best=Math.max(best,snapshot.trail);wasVisible||=snapshot.visible;
    step();assert.deepEqual(cam,untouched);
  }
  const result=p.status(),history=p.save();
  assert(validPursuitSave(history,s.day));assert(wasVisible);
  assert(result.phase!=='running');assert.equal(result.marker,null);
  assert(level.folks.every(f=>!f.pursuit),'A character kept a stale chase role');
  assert.deepEqual(s,initial,'Chase changed economic history');
  assert(stats().moving>=5);
  if(mode==='watch'){
    assert.equal(result.phase,'escaped');assert.equal(result.reason,'gate');
    assert(ai.describe(owner).attitude<0);assert(Math.abs(r.z)>35);
    assert.equal(result.called,false)
  }else{
    assert.equal(result.phase,'caught');
    assert.equal(result.reason,mode==='track'?'trail':mode==='call'?'guard':'player');
    assert(ai.describe(owner).attitude>=16);assert(ai.describe(owner).offer);
    if(mode==='track')assert.equal(result.trail,1);
    if(mode!=='player'){
      assert(result.guards.length>=1&&stats().guardMoves>0);
      assert(result.guards.some(id=>dist(r,byId(id))<2.12&&level.canSee(byId(id),r)),'A guard caught someone remotely')
    }
  }
  const prior=ai.describe(owner).attitude;
  p.act('start',cam);p.act('intercept',cam);
  assert.equal(ai.describe(owner).attitude,prior);assert.deepEqual(p.save(),history);
  for(let n=0;n<96;n++)step();
  assert(!['recover','pursue','escape'].includes(r.intent));assert(!['recover','pursue','escape'].includes(owner.intent));
  return {seed,mode,result:result.reason,people:result.seen,steps:stats().moving,guards:result.guards.length}
}
function resume(){
  const a=setup(),copy=setup();
  a.start();a.p.act('track',a.cam);
  for(let n=0;n<58;n++)a.step();
  const packet=clone(a.p.save()),people=clone(a.ai.save());
  assert(validPursuitSave(packet,0));assert(copy.ai.restore(people));assert(copy.p.restore(packet));
  assert.deepEqual(copy.p.save(),packet);assert.deepEqual(copy.ai.save().people.map(p=>p.slice(0,3)),people.people.map(p=>p.slice(0,3)));
  const subject=copy.byId(packet.runner),other=copy.byId(packet.owner);
  assert.equal(subject.pursuit,'runner');assert.equal(other.pursuit,'owner');
  const before=clone(copy.p.save()),xy=copy.level.folks.map(f=>[f.x,f.z]);
  for(let n=0;n<100;n++)copy.step(9,0,other);
  assert.deepEqual(copy.p.save(),before,'Picture mode used chase time');
  assert.deepEqual(copy.level.folks.map(f=>[f.x,f.z]),xy,'Picture mode moved a resident');
  for(let n=0;n<850&&copy.p.status().phase==='running';n++)copy.step();
  assert.equal(copy.p.status().phase,'escaped');
  assert(!copy.level.folks.some(f=>f.pursuit));
  assert(validPursuitSave(undefined));assert(copy.p.restore(undefined));
  for(const change of [p=>p.phase='escape',p=>p.leg=99,p=>p.elapsed=-1,p=>p.day=1,p=>p.runner=p.owner,
    p=>p.guards=['p25'],p=>p.witnesses=['p0'],p=>p.point=[9,Infinity],p=>p.notice='replacement',p=>p.called=7,p=>p.called=1,p=>p.mode='call']){
    const bad=clone(packet);change(bad);
    assert(!validPursuitSave(bad,0));assert(!copy.p.restore(bad))
  }
}
function constraints(){
  const start=setup(42),{p,cam,step}=start;
  Object.assign(cam,{x:0,z:13.5});
  for(let i=0;i<250;i++)step();
  assert(!p.canStart(cam));assert.equal(p.status().phase,'inactive');p.act('start',cam);
  assert.equal(p.status().phase,'inactive','Encounter started remotely');
  assert.equal(p.status().marker.name,'北市布摊');
  const woods=setup(1,'山林');assert(!woods.p.canStart(woods.cam));woods.start();
  assert.equal(woods.p.save(),undefined);
  const late=setup();late.start();late.step(18);
  assert.equal(late.p.status().reason,'jump');assert(!late.level.folks.some(f=>f.pursuit));
  const away=setup();away.start();Object.assign(away.cam,{x:1240,z:-45});away.step();
  assert.equal(away.p.status().reason,'left');assert(!away.level.folks.some(f=>f.pursuit));
  const turns=setup();turns.start();turns.p.act('track',turns.cam);
  turns.cam.yaw=Math.PI;
  const marker=turns.p.status().marker;
  for(let i=0;i<105;i++)turns.step();
  assert(!turns.p.status().visible);assert.equal(turns.p.status().trail,0);
  assert.equal(turns.p.status().marker.x,marker.x);assert.equal(turns.p.status().marker.z,marker.z);
  // Inject an opaque partition via the same visibility service used for
  // indoor doorways. Position, distance and bearing alone cannot intercept.
  const wall=setup(3);let open=true;
  const test=makePursuit({...wall.level,s:wall.s,canSee:(x,y)=>open&&wall.level.canSee(x,y)});
  test.act('start',wall.cam);
  const f=wall.byId(test.status().runner);
  const near={x:f.x,z:f.z+1.2,yaw:0};
  assert(test.canIntercept(near));
  open=false;assert(!test.canIntercept(near));assert.match(test.act('intercept',near),/隔墙/);
  assert.equal(test.status().phase,'running')
}
if(require.main===module){
 const results=[];
 for(const seed of [618729,42,9])for(const mode of ['watch','player','track','call'])results.push(pursue(mode,seed));
 results.push(pursue('call',42,'乡村'));
 resume();constraints();console.table(results);
 console.log('PASS: voluntary pursuit, physical routes, bystanders, interception, patrol support, non-intervention, view checks, local save and cleanup.');
}
