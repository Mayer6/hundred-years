'use strict';
// Standalone when placed alongside tests/guide-test.cjs. Run only this test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const tests=__dirname;
const {setup}=require(path.join(tests,'guide-test.cjs'));
const Sim=Function(fs.readFileSync(path.join(tests,'../src/core/simulation.js'),'utf8')+';return Sim;')();
const round=x=>Math.round(x*1000)/1000;
function road(){
 const b=setup(42),{level,ai,step,s}=b,{folks,traffic}=level;
 const before=JSON.stringify(s),holds=[],active=new Map();
 const rays={occluded:0,visible:0,wallInterior:0};
 // The real morning convoy comes down the main street at 9:00.
 // The guide fixture initializes t=0 and advances scene time in 50 ms steps.
 for(let n=1;n<=420;n++){
  step();
  const m=traffic.vehicles[0];assert(m);
  for(const f of folks){
   // The safety backstop and the advance street decision are distinct.
   if(f.activity==='看车等候'){
    assert(!f.walking&&!traffic.blocked(f.x,f.z));
    if(!active.has(f)){
     const q=ai.describe(f).thought;
     assert(q&&q.kind==='road'&&q.action!=='cross'&&q.observations>=3);
     assert(q.alternative>q.clearance&&q.confidence>=.35);
     assert(Math.abs(m.x-f.x)>1.36,'reactive lane-escape mistaken for a prediction');
     const event={id:f.id,name:f.name,job:f.kind,start:n/20,x:round(f.x),z:round(f.z),axle:round(m.z),
       action:q.action,observations:q.observations,seconds:q.seconds,
       gap:round(q.clearance),alternative:round(q.alternative)};
     holds.push(event);active.set(f,event)
    }
   }else if(active.has(f)){
    const event=active.get(f);event.resume=n/20;event.walking=f.walking;active.delete(f)
   }
   if(n%8!==0&&n!==1)continue;
   // Only test the 9:00 dry, in-range, in-cone case. A wall, not the
   // viewing angle or distance, must explain every expected negative.
   const dx=m.x-f.x,dz=m.z-f.z,d=Math.hypot(dx,dz),a=f.rot+f.gaze;
   if(d>=14||dx*Math.sin(a)+dz*Math.cos(a)<=d*.24)continue;
   const expected=level.canSee(f,m)&&level.canSee(m,f);
   const actual=ai.perceive(f,m).seen;
   assert.equal(actual,expected,'visibility mismatch '+f.id+' at '+n/20);
   // Independent, positive obstruction evidence from the actual town
   // geometry. Do not rely solely on canSee() as perceive() calls it too.
   const throughWall=[.25,.5,.75].some(t=>level.walls.some(w=>w.h>=1.22&&
     Math.abs(f.x+t*dx-w.x)<w.w-.002&&Math.abs(f.z+t*dz-w.z)<w.d-.002));
   if(throughWall){
    assert(!actual,'direct line through solid obstacle '+f.id+' at '+n/20);
    rays.wallInterior++
   }
   rays[expected?'visible':'occluded']++
  }
 }
 const stats=ai.stats();
 assert(stats.roadHolds>0&&stats.streetPredictions>=stats.roadHolds);
 assert(holds.some(e=>e.seconds>0&&e.gap<0&&e.alternative>0&&e.walking),'no predicted conflict and safe resumption');
 assert(holds.some(e=>e.walking&&e.resume-e.start>=.6),'no sustained pause and resumption');
 assert(rays.occluded>10&&rays.visible>10&&rays.wallInterior>10);
 assert.equal(JSON.stringify(s),before);
 console.log('09:00, seed 42, 21s',stats.roadHolds,rays,holds)
}
function slow(withCars){
 const {ai,level,guide,s,step,cam,follow,stats}=setup(618729,'都城','通言',withCars);
 Sim.act(s,'talk',guide.id);step();
 const target=level.stops[1];
 assert(ai.guideOption(guide,target,cam).ok);ai.guide(guide,target,cam);
 const before=JSON.stringify(s);
 let first=null,maxGap=0,phase='';
 for(let n=0;n<480;n++){
  const old={...cam},yielding=ai.stats().guide?.phase==='yield';
  follow();
  // Cap ordinary player steps to 0.88 m/s. Keep the fixture's own
  // emergency sidestep for a cart, and verify every capped position.
  const dx=cam.x-old.x,dz=cam.z-old.z,d=Math.hypot(dx,dz),limit=.88*.05;
  if(!yielding&&d>limit){
   const x=old.x+dx*limit/d,z=old.z+dz*limit/d;
   if(level.collides(x,z,0)||level.river(x,z)||withCars&&level.traffic.blocked(x,z,0)||
      level.folks.some(f=>Math.hypot(f.x-x,f.z-z)<.53)){
    Object.assign(cam,old,{vx:0,vz:0})
   }else Object.assign(cam,{x,z,vx:(x-old.x)*20,vz:(z-old.z)*20})
  }
  step();
  const q=ai.stats().guide;assert(q,'guide cancelled unexpectedly');
  phase=q.phase;maxGap=Math.max(q.distance,maxGap);
  const r=q.forecast;
  if(!first&&r?.action==='match'){
   assert(r.observed>0&&r.pace<1.66&&r.adjusted<r.predicted&&r.confidence>.56);
   assert.equal(ai.describe(guide).thought?.action,'match');
   first={t:(n+2)/20,observed:round(r.observed),pace:round(r.pace),predicted:round(r.predicted),adjusted:round(r.adjusted)}
  }
  if(phase==='arrived')break
 }
 const metrics=stats();
 assert(first&&ai.stats().guideMatches>0&&phase==='arrived');
 assert(maxGap<4.2&&metrics.waits===0&&metrics.minimum>=.61);
 if(withCars)assert(metrics.yields>0);
 assert.equal(JSON.stringify(s),before);
 console.log('slow',guide.name,target[2],withCars,first,{maxGap:round(maxGap),waits:metrics.waits,yields:metrics.yields,seconds:(metrics.frames-1)/20})
}
road();slow(false);slow(true);
console.log('PASS: predictive waits, resumption, occlusion, slow follower and vehicle priority.');
