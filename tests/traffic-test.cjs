'use strict';
// Production navigation and collision with real-world schedules, no GPU.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const read=id=>fs.readFileSync(path.join(root,id+'.js'),'utf8');
const Traffic=read('characters/traffic');
const source=['core/math','core/simulation','core/resident-data','scenes/town','scenes/landmarks','scenes/rooms',
 'scenes/harbor','characters/traits','characters/generations','characters/recollections','characters/world-model','characters/residents','characters/lost-property','characters/pursuit','scenes/world'].map(read).join('\n');
const {Sim,world,makeTraffic}=Function('Stream',source+'\n'+Traffic+'\nreturn {Sim,world,makeTraffic}')({loaded:()=>true,nearby:()=>[],request:()=>true});
function setup(seed=42,environment='都城'){
 const s=Sim.create({seed,lat:34.26,lon:108.94,environment,era:'tang',role:'artisan',system:'翻译'});
 const level=world({mesh(key,gen){if(['valley','field','townGround'].includes(key))gen({box(){},tri(){},quad(){}});return {key}}},s);
 const cars=level.traffic||makeTraffic({...level,s}),cam={x:0,z:13.5,vx:0,vz:0,yaw:0};
 let t=0,n=0,overlaps=0,gap=Infinity,followGap=Infinity,closestPouch=Infinity;
 function step(hour=9,rain=0,photo=null){
   const args={camera:cam,t,hour,rain,photo};
   cars.tick(args);level.residents.tick(args);level.lost.tick(args);
   for(const m of cars.vehicles){
     assert([m.x,m.z,m.rot,m.phase,m.speed,m.wheel,m.driver.y].every(Number.isFinite));
     assert(m.speed>=0&&m.speed<=2.14);
     assert(m.driver.y===1.16&&Math.abs(m.horse.z-m.z-m.dir*2.4)<.0001);
     assert(Math.abs(m.distance/.48%(Math.PI*2)-m.wheel)<1e-7);
     assert(Math.abs(m.distance*Math.PI*2/2.45%(Math.PI*2)-m.phase)<1e-7);
     if(Math.abs(m.horse.z-8.6)<1.2)closestPouch=Math.min(closestPouch,Math.abs(m.horse.x-1.25));
     for(const other of cars.vehicles)if(other!==m)followGap=Math.min(followGap,Math.abs(other.z-m.z));
     for(const f of level.folks){
       const x=Math.abs(f.x-m.x),z=(f.z-m.z)*m.dir;
       if(x<1.06&&z>=-1.37&&z<=3.85)overlaps++;
       if(z<3.55&&z> -1.08)gap=Math.min(gap,x);
     }
   }
   t+=.05;n++
 }
 return {cars,cam,level,s,step,report:()=>({n,overlaps,gap,followGap,closestPouch})}
}
function trip(seed,hour=9,environment='都城'){
 const {cars,cam,level,s,step,report}=setup(seed,environment),initial=JSON.stringify(s);
 step(hour);
 const first=cars.vehicles[0],p0=level.folks[0],p5=level.folks.find(f=>f.id==='p5');
 assert(first,'First wagon was not dispatched');
 const z0=first.z,dir=hour===9?1:-1;
 if(hour===9)assert(Math.abs(z0+15.15)<.01,'Opening wagon is outside the reserved carriageway');
 assert.equal(first.dir,dir);
 assert.equal(first.rot,dir===1?0:Math.PI);
 for(let i=0;i<2150;i++){
   step(hour);
   if(i===70&&hour===9)assert(Math.hypot(p0.x,p0.z-13.5)<3.75,'Opening weaver has moved away');
   assert(!cars.blocked(0,13.5));assert(!cars.blocked(1.25,8.6));
   for(const [x,z] of level.stops)assert(!cars.blocked(x,z),'Arrival point occupied');
   if(i%130===0){
     for (const m of cars.vehicles) {
       assert(!level.collides(m.x,m.z,0)&&!level.river(m.x,m.z));
       assert(!level.collides(m.horse.x,m.horse.z,0)&&!level.river(m.horse.x,m.horse.z))
     }
   }
 }
 const metrics=report(),stats=cars.stats();
 assert.equal(metrics.overlaps,0,'Person through carriage');
 assert(metrics.gap>1.06&&metrics.followGap>6.6);
 assert(metrics.closestPouch>=2.3);
 assert(stats.arrivals>=1&&stats.active<=3);
 assert(level.residents.stats().yields>2,'No pedestrian stepped aside');
 assert.equal(JSON.stringify(s),initial);
 if(hour===9)assert(['lost','carried','returned'].includes(level.lost.status().phase));
 assert.equal(p5.job,0);
 return {seed,hour,z0,arrivals:stats.arrivals,yields:level.residents.stats().yields,
  minimumGap:+metrics.gap.toFixed(3),overlaps:metrics.overlaps}
}
function stoppedConvoy(){
 const {cars,cam,step,level,report}=setup(42);step();
 const first=cars.vehicles[0];
 Object.assign(cam,{x:first.x,z:first.z+8});
 const lines=[];
 for(let i=0;i<1850;i++){
   step();const voice=cars.poll();if(voice)lines.push(voice.text);
   assert(!cars.blocked(cam.x,cam.z),'Driver hit the waiting player')
 }
 assert(first.stopped&&first.reason==='player');
 assert(cars.stats().followStops>=1&&cars.vehicles.length>=2);
 assert(cars.vehicles.every(m=>m.stopped));
 assert(lines.length>=1&&lines.length<=2,'Driver should warn without spamming');
 assert(cam.z-first.horse.z>1.8);
 const saved=JSON.stringify(cars.vehicles);
 for(let i=0;i<80;i++)step(9,0,level.folks[0]);
 assert.equal(JSON.stringify(cars.vehicles),saved,'Conversation must pause traffic');
 assert(cars.blocked(first.x,first.z,0,{x:first.x+2,z:first.z}));
 assert(cars.poll()?.text.includes('小心车轮'));
 assert(!cars.blocked(first.x+.28,first.z,0,{x:first.x,z:first.z}),'Walk out of an overlap');
 cam.x=2.04;
 for(let i=0;i<2200;i++)step();
 assert(cars.stats().arrivals>=1&&cars.stats().restarts>=1);
 const metrics=report();assert.equal(metrics.overlaps,0);assert(metrics.followGap>6.6);
 console.log('Queue cleared',cars.stats(),metrics)
}
function dayNight(){
 const {cars,cam,step,level,report}=setup(618729);
 const seen=new Set();
 let hadMorning=false,hadEvening=false;
 for(let n=0;n<2500;n++){
   const hour=(9+n*.01)%24;
   step(hour);
   for(const c of cars.vehicles){
     if(seen.has(c.id))continue;
     seen.add(c.id);
     if(c.dir===1){assert(hour>=6&&hour<16.8);hadMorning=true}
     else{assert(hour>=16.8&&hour<21);hadEvening=true}
   }
 }
 assert(hadMorning&&hadEvening);assert.equal(report().overlaps,0);
 const births=cars.stats().departures;
 Object.assign(cam,{x:870,z:1320});
 for(let n=0;n<500;n++)step();
 assert.equal(cars.vehicles.length,0);assert.equal(cars.stats().departures,births);
 assert.equal(cars.stats().skipped,500);assert.equal(level.residents.stats().remoteTicks,500);
 const wild=setup(5,'山林');wild.step();assert.equal(wild.cars.vehicles.length,0);
 const night=setup(5);night.step(23);assert.equal(night.cars.vehicles.length,0)
}
function obstacle(){
 const s=Sim.create({era:'tang',seed:8}),cam={x:-4,z:13.5},folks=[];
 let obstruction=false,probes=0;
 const cars=makeTraffic({folks,s,collides:(x,z)=>{probes++;return obstruction&&z>=-6},river:()=>false});
 for(let i=0;i<80;i++)cars.tick({camera:cam,t:i*.05,hour:9});
 const wagon=cars.vehicles[0];obstruction=true;
 for(let i=80;i<185;i++)cars.tick({camera:cam,t:i*.05,hour:9});
 assert(wagon.stopped&&wagon.reason==='road');
 obstruction=false;
 for(let i=185;i<210;i++)cars.tick({camera:cam,t:i*.05,hour:9});
 assert(wagon.speed>0);
 const n=probes;
 for(let i=210;i<710;i++)cars.tick({camera:{x:780,z:2000},t:i*.05,hour:9});
 assert.equal(probes,n,'Traffic repeatedly queried origin while remote')
}
if(require.main===module){
 console.table([trip(42),trip(618729),trip(1,18),trip(9,9,'乡村')]);
 stoppedConvoy();dayNight();obstacle();
 console.log('PASS: morning and return routes, NPC avoidance, braking, queue restart, frozen conversations and distant suspension.')
}
module.exports={setup,trip};
