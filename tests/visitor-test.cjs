'use strict';
// The same city scene fixture drives footprint, movement and targeting tests.
const assert=require('node:assert/strict');
const {city:c,state:s,draw}=require('./city-logic-test.cjs').setup();
const jobs=['农人','织工','商贩','陶工','木匠','医者','先生','船家','卫士','牧人','铁匠','书吏','孩童'];
let probes=0;
const person=n=>{
 const j=(n*173+Math.floor(n/13))%13;
 return {personId:'n'+n+'g'+Math.floor(s.day/20000),id:n,jobId:j,job:jobs[j],name:'住户'+n,region:Math.floor(n/1000),
  age:j===12?10:22+n%41,female:!(n%2),health:80,activity:'行走',seed:Math.imul(n,7413451)>>>0}
};
c.bind({info:()=>({ready:true,locals:89}),person:n=>{probes++;return person(n)}});
const court=c.wards.filter(w=>w.kind==='market');
const main=()=>{
 for(const w of court){
  let minDistance=Infinity,minPlayer=Infinity,maxSpeed=0,empty=0,maxCount=0,nearest=[],previous=new Map();
  let initial;
  for(let i=0;i<=138;i++){
   const t=i/9,x=w.cx+.53*Math.sin(t*.8),z=w.cz+36-t*1.6,a=draw(x,z,9,t).actors;
   if(i===0)initial=a.map(f=>({...f}));
   assert.equal(new Set(a.map(f=>f.number)).size,a.length);maxCount=Math.max(maxCount,a.length);
   if(a.length===0)empty++;
   const now=new Map();
   for(let l=0;l<a.length;l++){
    const q=a[l],p=person(q.number);
    assert(q.worldPerson&&q.name===p.name&&q.id===p.personId&&q.kind===p.job&&q.traits.age===p.age);
    assert(!c.collides(q.x,q.z)&&!c.lake(q.x,q.z),'blocked '+q.number);
    if(q.stall)assert([1,2,3,4,10].includes(p.jobId)&&p.region===w.region);
    for(let k=l+1;k<a.length;k++)minDistance=Math.min(minDistance,Math.hypot(q.x-a[k].x,q.z-a[k].z));
    minPlayer=Math.min(minPlayer,Math.hypot(q.x-x,q.z-z));
    const before=previous.get(q.id);
    if(before){
     const step=Math.hypot(q.x-before.x,q.z-before.z);
     maxSpeed=Math.max(maxSpeed,step*9);
     assert(step<.248,JSON.stringify({jump:step,id:q.id,time:t,x:q.x,z:q.z,before}));
     assert(!c.collides((q.x+before.x)*.5,(q.z+before.z)*.5));
    }
    now.set(q.id,{x:q.x,z:q.z})
   }
   previous=now;
  }
  const q=initial.find(f=>f.stall);
  assert(q,'no seller on arrival');
  assert(minDistance>=.70&&minPlayer>=.70&&empty===0);
  // Camera level follows the merchant from an independently selectable
  // approach next to, rather than directly over, the trade icon.
  let picked=0;
  for(const seller of initial.filter(f=>f.stall)){
   let found=false;
   for(const sign of [1,-1]){
    const dx=Math.sign(seller.x-w.cx);
    const cam={x:w.cx+dx*5.66,z:seller.z+sign*.28,yaw:0};
    cam.yaw=Math.atan2(seller.x-cam.x,cam.z-seller.z);
    if(c.collides(cam.x,cam.z))continue;
    let q=null,score=Infinity;
    for(const candidate of [...initial,...c.points(cam.x,cam.z)]){
     const d=Math.hypot(candidate.x-cam.x,candidate.z-cam.z);
     const dot=((candidate.x-cam.x)*Math.sin(cam.yaw)-(candidate.z-cam.z)*Math.cos(cam.yaw))/(d||1);
     if(d>=(candidate.kind?3.75:4.25)||!(dot>-.12||d<1.5)||d-dot>=score)continue;
     let clear=true;
     const n=Math.ceil(d/.24);
     for(let step=1;step<n;step++)if(c.collides(cam.x+(candidate.x-cam.x)*step/n,cam.z+(candidate.z-cam.z)*step/n,1.41))clear=false;
     if(clear){q=candidate;score=d-dot}
    }
    if(q===seller){found=true;break}
   }
   if(found)picked++;
  }
  assert(picked>=4,'too few sellers reachable by E');
  // Tracking mode uses the real ground point as its origin. Nothing
  // should occupy the segment between the camera and the subject.
  const cam={x:w.cx-.376,z:w.cz+33.37,yaw:Math.PI,travelerX:w.cx,travelerZ:w.cz+36,travelerCamera:true,travelerMode:2};
  const shot=c.render(cam,16.8,9,[],[],1,()=>0);
  for(const q of shot){
   const dx=cam.travelerX-cam.x,dz=cam.travelerZ-cam.z;
   const u=Math.max(0,Math.min(1,((q.x-cam.x)*dx+(q.z-cam.z)*dz)/(dx*dx+dz*dz)));
   assert(Math.hypot(q.x-cam.x-u*dx,q.z-cam.z-u*dz)>=.63)
  }
  const frozen=shot.map(q=>[q.id,q.x,q.z,q.pose,q.stride,q.rot]);
  const parked=c.render(cam,16.8,9,[],[],1,()=>0).map(q=>[q.id,q.x,q.z,q.pose,q.stride,q.rot]);
  assert.deepEqual(parked,frozen,'paused frame moved the cast');
  const before=probes;
  for(let k=0;k<6;k++)draw(cam.x,cam.z,9,17+k*.11);
  assert.equal(probes,before,'extra ledger lookup in steady state');
  const evening=draw(w.cx,w.cz+36,22,19).actors;
  assert(evening.length<initial.length);
  const closed=draw(w.cx,w.cz+36,22,30).actors;
  assert(!closed.some(p=>p.stall),'stall still trading after curfew');
  console.log(w.name,{count:initial.length,maxCount,merchants:initial.filter(f=>f.stall).length,picked,minDistance,minPlayer,maxSpeed,evening:evening.length})
 }
 const home=c.get('axis');const day=draw(home.x,home.z,9,39).actors;
 assert(day.length>=6);console.log('avenue',day.length,'probes',probes);
 const towards=day.find(f=>f.walking&&Math.hypot(f.x-home.x,f.z-home.z)<40);
 if(towards){
  const a=towards.x,b=towards.z,dx=Math.sin(towards.rot),dz=Math.cos(towards.rot);
  for(let k=1;k<=22;k++){
   const x=a+dx*(2.9-k*.18),z=b+dz*(2.9-k*.18);
   const next=draw(x,z,9,39+.05*k).actors;
   assert(next.every(f=>Math.hypot(x-f.x,z-f.z)>=.71),'visitor crossed the camera')
  }
 }
 s.day=28591;const next=draw(home.x,home.z,9,40.20).actors;
 assert(next.every(f=>f.id.endsWith('g1')));
 assert.equal(draw(0,0).actors.length,0);
};
main();
console.log("PASS: both markets have reachable sellers, no overlap, and stable household identity through camera motion.");
