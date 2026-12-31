'use strict';
// No mock residents or scripted coordinates: run shipping builders and the
// resident controller with its real navigation, quests and carts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const read=name=>fs.readFileSync(path.join(root,name+'.js'),'utf8');
const scripts=['core/math','core/simulation','core/resident-data','characters/traits','characters/generations',
 'characters/recollections','characters/neighborhood-conversation','scenes/town','scenes/landmarks',
 'scenes/rooms','scenes/harbor','characters/traffic','characters/lost-property','characters/pursuit','scenes/world']
 .map(read).join('\n')+'\n'+read('characters/world-model')+'\n'+read('characters/residents');
const Stream={loaded:()=>true,nearby:()=>[],request:()=>true};
const {world,Sim,askResident}=Function('Stream',scripts+';return {world,Sim,askResident}')(Stream);
const D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function setup(seed=618729,env='都城',system='通言',withCars=true){
 const s=Sim.create({seed,lat:34.26,lon:108.94,environment:env,era:'tang',role:'artisan',system});
 const level=world({mesh(key,build){
  if(['valley','field','townGround'].includes(key))build({box(){},tri(){},quad(){}});
  return {key}
 }},s);
 const ai=level.residents,cam={x:0,z:13.5,yaw:-.13,vx:0,vz:0,feet:0},guide=level.folks[0];
 let time=0,frames=0,steps=0,turns=0,waits=0,yields=0,moved=0,minimum=100;
 const track=[],lines=[];
 const marker=text=>askResident({text,f:guide,s,ai,hour:9,lost:level.lost,pursuit:level.pursuit,
  folks:level.folks,stops:level.stops,cam}).marker;
 function step({hour=9,rain=0,photo=null}={}){
  const args={camera:cam,t:time,hour,rain,photo};
  const old={x:guide.x,z:guide.z,rot:guide.rot},oldCam={...cam};
  if(withCars)level.traffic.tick(args);
  level.pursuit.tick(args);ai.tick(args);level.lost.tick(args);
  assert.deepEqual(cam,oldCam,'The guide moved the player');
  const d=D(old,guide);
  if(d>.00001){steps++;moved+=d;track.push({x:guide.x,z:guide.z});
   if(Math.cos(guide.rot-old.rot)<.985)turns++
  }
  assert(d<.183,'Instant step '+d);assert(!level.collides(guide.x,guide.z,0),'Guide inside wall');
  assert(!level.river(guide.x,guide.z),'Wet guide');
  if(withCars)assert(!level.traffic.blocked(guide.x,guide.z),'Guide under carriage');
  for(const other of level.folks)if(other!==guide)minimum=Math.min(minimum,D(other,guide));
  if(ai.stats().guide?.phase==='waiting')waits++;
  if(ai.stats().guide?.phase==='yield')yields++;
  const message=ai.poll();if(message?.type==='guide')lines.push(message.text);
  frames++;time+=.05
 }
 // Simulate a player following the same bends already taken by the guide.
 // It is still subject to the actual world, crowd and cart collision checks.
 function follow(){
  cam.vx=cam.vz=0;
  // A pedestrian has to move aside too. Wait next to the guide instead of
  // blocking an entire convoy by idling directly in front of the horse.
  const yielding=ai.stats().guide?.phase==='yield';
  if(yielding&&cam.x> -2.25&&cam.x<.13){
   const side=cam.x< -1.12?-1:1;
   const x=cam.x+.112*side;
   if(!level.collides(x,cam.z,0)&&!level.traffic.blocked(x,cam.z,0)&&
       !level.folks.some(f=>Math.hypot(f.x-x,f.z-cam.z)<.53)){
     cam.vx=side*2.24;cam.x=x;track.length=0;return
   }
  }
  if(yielding)return;
  while(track.length&&D(cam,track[0])<.36)track.shift();
  if(D(cam,guide)<1.48||!track.length)return;
  let p=track[0];
  if(D(cam,p)>4.8&&D(cam,guide)<4.1){track.splice(0,track.length-1);p=track[0]}
  const heading=Math.atan2(p.x-cam.x,cam.z-p.z);
  for(const bias of [0,-.44,.44,.89,-.89,1.31,-1.31,1.57,-1.57]){
   const x=cam.x+Math.sin(heading+bias)*.125,z=cam.z-Math.cos(heading+bias)*.125;
   if(level.collides(x,z,0)||level.river(x,z)||withCars&&level.traffic.blocked(x,z,0)||
     level.folks.some(f=>Math.hypot(f.x-x,f.z-z)<.53))continue;
   cam.vx=(x-cam.x)*20;cam.vz=(z-cam.z)*20;cam.x=x;cam.z=z;cam.yaw=heading;return
  }
 }
 step();
 return {s,level,ai,cam,guide,step,follow,marker,track,lines,
   stats:()=>({seed,frames,steps,turns,waits,yields,moved:+moved.toFixed(1),minimum:+minimum.toFixed(3)})}
}
function walk(dest,seed=618729,options={}){
 const env=setup(seed,'都城','通言',options.cars!==false);
 const {level,ai,cam,guide:f,step,follow,marker,s}=env;
 if(dest!==10){Sim.act(s,'talk',f.id);step()}
 const before=JSON.stringify(s),target=dest===10?marker('织坊怎么走？'):level.stops[dest];
 const option=ai.guideOption(f,target,cam),answer=ai.guide(f,target,cam);
 if(!option.ok)throw Error(JSON.stringify({seed,dest,option,answer}));
 const stages=[];
 for(let n=0;n<1650;n++){
  if(n>=(options.delay||0))follow();
  step({hour:options.clock?9+n*.01:9});
  const q=ai.stats().guide;
  if(!q||q.phase!==stages.at(-1)?.phase)stages.push({n,phase:q?.phase,x:+f.x.toFixed(2),z:+f.z.toFixed(2),
   player:[+cam.x.toFixed(2),+cam.z.toFixed(2)],remaining:q?.remaining?.toFixed(1)});
  if(!q||q.phase==='arrived')break
 }
 const q=ai.stats().guide;
 assert.equal(JSON.stringify(s),before);
 return {...env,dest,arrived:q?.phase==='arrived',reason:ai.stats().guideEnd,stages}
}
function acceptance(){
 const summaries=[];
 for(const i of [10,1,2,3,4,5,6]){
  const b=walk(i,618729),q=b.ai.stats().guide;
  assert(b.arrived,'Route '+i+' '+b.reason+' '+JSON.stringify(b.stages));
  assert(q.phase==='arrived'&&q.id===b.guide.id&&q.remaining<1.1&&q.distance<4.35);
  assert.equal(b.guide.pose,'point');assert(!b.guide.walking);
  assert(b.stats().steps>20&&b.stats().turns>=1);
  assert(b.stats().minimum>=.61);assert(!b.level.roomAt(b.guide.x,b.guide.z));
  if(i===10){
   assert.equal(q.destination.name,'织坊门前');
   assert.equal(b.guide.traits.female,true);
   assert(q.remaining<.62);assert(Math.cos(b.guide.rot+Math.PI/2)>.95);
   assert(!b.level.collides(q.destination.x,q.destination.z,0));
   assert.match(b.guide.line,/织坊/)
  }
  if(i===5){
   assert(b.stats().yields>10&&b.ai.stats().guideYields>=1);
   assert(b.stages.some(s=>s.phase==='yield'));assert(b.lines.some(l=>l.includes('车马')))
  }
  if(i===4)assert(b.track.every(p=>!(p.x>36&&p.x<49)||Math.abs(p.z)<3.41));
  summaries.push({name:q.destination.name,...b.stats()});
  for(let k=0;k<80;k++)b.step();
  assert.equal(b.ai.stats().guide,null);assert(!b.ai.describe(b.guide).guiding);
  assert.match(b.ai.stats().guideEnd,/抵达/)
 }
 const waiting=walk(10,42,{delay:152});
 assert(waiting.arrived&&waiting.stats().waits>30);assert(waiting.lines.some(x=>/等你|跟上/.test(x)));
 assert.deepEqual(waiting.stages.map(q=>q.phase),['walking','waiting','walking','arrived']);
 console.table(summaries)
}
function gates(){
 const {ai,level,s,cam,guide:f,marker,step}=setup();
 const dest=marker('织坊怎么走？');
 assert.equal(dest.name,'织坊内室');assert.equal(ai.guideOption(f,dest,cam).label,'请她带路');
 assert.equal(ai.guideOption(f,dest,cam).required,0);
 const before=JSON.stringify(s);
 for(const bad of [null,{},[1,7,'织坊内室'],{x:-8.24,z:9,name:'织坊内室'},{...dest,name:'未知地点'},
     {x:NaN,z:2,name:'长街'},level.stops[7],level.stops[8],level.stops[9],level.folks[5]]){
   assert(!ai.guideOption(f,bad,cam).ok);ai.guide(f,bad,cam);assert(!ai.stats().guide)
 }
 assert(!ai.guideOption(f,level.stops[3],cam).ok,'A stranger volunteered for an unrelated long walk');
 const child=level.folks.find(p=>p.job===6),nearChild={x:child.x,z:child.z+.32};
 assert.match(ai.guide(child,dest,nearChild),/还小/);
 const guard=level.folks.find(p=>p.job===3),nearGuard={x:guard.x,z:guard.z+.32};
 assert.match(ai.guide(guard,dest,nearGuard),/当值/);
 assert(!ai.guideOption(f,dest,{x:-8.24,z:7}).ok);
 assert(!ai.guideOption({...f},dest,cam).ok,'Forged guide object accepted');
 assert.equal(JSON.stringify(s),before);
 const silent=setup(42,'都城','');
 assert.match(silent.ai.guide('p0',silent.level.stops[10],silent.cam),/乡音/);
 silent.s.skill=12;assert(silent.ai.guideOption('p0',silent.level.stops[10],silent.cam).ok);
 assert.match(ai.guide(f,dest,cam),/领你/);
 const current=ai.stats().guide;current.destination.x=8888;
 assert(!ai.guideOption(f,dest,cam).ok);assert.notEqual(ai.stats().guide.destination.x,8888);
 assert(ai.describe(f).guiding&&!ai.describe(f).following);
 assert.match(ai.signal('follow',cam,f),/带路/);assert(!ai.describe(f).following);
 assert.equal(ai.stats().followers,0);assert(!ai.describe(f).offer);
 const fixed={x:f.x,z:f.z};for(let k=0;k<30;k++)step({photo:f});assert.equal(D(fixed,f),0);
 assert(ai.stats().guide);assert.match(ai.stopGuide(),/分别/);assert(!ai.stats().guide);
 assert.equal(JSON.stringify(s),before);assert(!ai.save().people[0][8]);
 const sparse=setup(7,'山林');assert(!sparse.ai.guideOption(sparse.guide,dest,sparse.cam).ok)
}
function interrupted(){
 const begin=()=>{
   const a=setup();a.ai.guide(a.guide,a.marker('织坊怎么走'),a.cam);
   assert(a.ai.stats().guide);return a
 };
 let v=begin();
 const data=v.ai.save();
 assert.deepEqual(Object.keys(data).sort(),['people','v']);
 assert.equal(data.people[0][8],0);assert(!JSON.stringify(data).includes('织坊'));
 assert(v.ai.restore(data));assert(!v.ai.stats().guide);assert.match(v.ai.stats().guideEnd,/读档/);
 const restored=setup();assert(restored.ai.restore(data));restored.step();assert(!restored.ai.stats().guide);
 v=begin();v.step({hour:21});assert(!v.ai.stats().guide);assert.match(v.ai.stats().guideEnd,/天色/);
 v=begin();v.s.day++;v.step();assert(!v.ai.stats().guide);assert.match(v.ai.stats().guideEnd,/时辰/);
 v=begin();v.cam.x=835;v.cam.z=-722;v.step();assert(!v.ai.stats().guide);assert.match(v.ai.stats().guideEnd,/街区/);
 v=begin();v.ai.signal('shout',v.cam);assert(!v.ai.stats().guide);assert(v.ai.stats().alert);
 assert(!v.ai.guideOption(v.guide,v.level.stops[10],v.cam).ok);
 v=begin();v.ai.populationChanged(['p0']);assert(!v.ai.stats().guide);
 v=begin();v.ai.signal('bump',{x:v.guide.x,z:v.guide.z+.6},v.guide);assert(!v.ai.stats().guide);
 v=begin();v.level.pursuit.act('start',{x:.15,z:-6.4,yaw:.18});
 assert.equal(v.level.pursuit.status().phase,'running');assert(!v.ai.stats().guide);
 v=begin();for(let i=0;i<570&&v.ai.stats().guide;i++)v.step();assert(!v.ai.stats().guide);
 assert.match(v.ai.stats().guideEnd,/等了|走不通/);
 const buddy=setup();Sim.act(buddy.s,'talk','p0');buddy.step();buddy.ai.signal('follow',buddy.cam,'p0');
 assert(buddy.ai.describe('p0').following);assert(!buddy.ai.guideOption('p0',buddy.level.stops[10],buddy.cam).ok)
}
function cartBlockedByPlayer(){
 const b=setup(),{ai,cam,guide,level,step,follow}=b;
 Sim.act(b.s,'talk','p0');step();ai.guide(guide,level.stops[5],cam);
 for(let i=0;i<700;i++){
  const q=ai.stats().guide;
  if(!q)break;
  if(q.phase!=='yield')follow();
  step()
 }
 assert(b.lines.some(x=>x.includes('靠边')));assert(!ai.stats().guide);assert.match(ai.stats().guideEnd,/车道/)
}
if(require.main===module){
 gates();acceptance();interrupted();cartBlockedByPlayer();
 console.log('PASS: eligible resident, validated stops, real streets, arrival gestures, waiting, carriage priority, emergency interruption and no saved route.')
}
module.exports={setup,walk};
