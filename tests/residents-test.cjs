'use strict';
// Run with node tests/residents-test.cjs. All collision, schedule, dialogue,
// navigation and persistence code comes from the game. Only drawing is skipped.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=id=>fs.readFileSync(path.resolve(__dirname,'../src',id+'.js'),'utf8');
const source=['core/math','core/simulation','core/resident-data','characters/traits','characters/generations','characters/recollections','characters/dialogue','characters/world-model','characters/residents','characters/lost-property','characters/traffic','characters/pursuit','scenes/carriage','scenes/parcel',
  'scenes/town','scenes/landmarks','scenes/rooms','scenes/harbor','scenes/world'].map(read).join('\n');
const Stream={loaded:()=>true,request:()=>true,nearby:()=>[]};
const {world,Sim,validResidentSave,encounter,makeResidents,makeLostProperty,validLostSave}=Function('Stream',source+
  '\nreturn {world,Sim,validResidentSave,encounter,makeResidents,makeLostProperty,validLostSave}')(Stream);
const clone=x=>JSON.parse(JSON.stringify(x)),D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function create(seed=42,environment='都城',era='tang'){
  const config={seed,environment,lat:34.26,lon:108.94,era,place:'长安',role:'artisan',system:'翻译'};
  const s=Sim.create(config);
  const level=world({mesh(key,generate){
    // Consume the same seeded random draws that position the NPCs and trees.
    if(['valley','townGround','field'].includes(key))generate({box(){},quad(){},tri(){}});
    return {key}
  }},s);
  const ai=level.residents,cam={x:0,z:13.5,vx:0,vz:0,yaw:0},people=level.folks;
  let now=0;
  const step=(hour=9,rain=0,dt=.05,photo=null)=>{
    now+=dt;ai.tick({camera:cam,t:now,hour,photo,rain})
  };
  const advance=(frames,...args)=>{for(let i=0;i<frames;i++)step(...args)};
  const npc=n=>people.find(f=>f.id==='p'+n);
  return {s,level,ai,cam,people,npc,step,advance}
}
const started=performance.now();
function opening(){
  for(const [seed,env,count] of [[24,'都城',89],[5,'乡村',48],[43,'山林',4]]){
    const {level,ai,cam,people,npc,step,advance,s}=create(seed,env);
    const before=clone(s);
    assert.equal(people.length,count);assert.equal(new Set(people.map(f=>f.id)).size,count);
    assert(people.every(f=>!level.collides(f.x,f.z,0)&&!level.river(f.x,f.z)));
    step();advance(80);
    const f=npc(0);
    assert.equal(f.job,4);assert(D(f,cam)<3.7);assert(level.canSee(cam,f));
    for(const id of [0,1,2,3,4,5,6,26,27,28,29,30]){
      const p=npc(id);if(p)assert(Math.hypot(p.x-p.homeX,p.z-p.homeZ)<.43,'Opening post '+p.id)
    }
    if(count>4)assert(ai.stats().moving>=Math.floor(count/4),'Inactive street');
    assert(people.every(f=>f.activity&&f.mood&&f.intent&&f.pose&&Number.isFinite(f.gaze)));
    const still=people.map(f=>[f.x,f.z]);
    const close={x:f.x+.36,z:f.z+.7};
    ai.tick({camera:close,t:10,hour:11,photo:f});
    assert(Math.abs(f.rot-Math.atan2(.36,.7))<1e-6);
    assert.deepEqual(still,people.map(f=>[f.x,f.z]));
    assert(encounter(s,f).choices.length>=2);assert.deepEqual(s,before)
  }
}
function social(){
  const {s,ai,cam,npc,advance,step}=create(11);
  const f=npc(0);step();
  const original=clone(s);
  assert.match(ai.signal('follow',cam,f),/还不熟/);
  for(let i=0;i<20;i++)ai.signal('greet',cam,f);
  assert.equal(ai.describe(f).attitude,1,'Spamming greetings should not create trust');
  assert.match(ai.signal('ask',cam,f),/织坊/);
  assert.equal(ai.describe(f).destination.name,'织坊内室');
  advance(14);assert.equal(f.pose,'point');
  ai.signal('greet',cam,'p0');advance(12);assert.equal(f.pose,'wave');
  ai.signal('trade',cam,f);advance(10);assert.equal(f.pose,'give');
  ai.signal('relief',cam,f);advance(8);assert.equal(f.pose,'bow');
  const help=ai.describe(f);
  assert(help.attitude>10&&help.offer&&Object.hasOwn(Sim.actions,help.offer.id));
  assert.equal(Sim.cost(s,help.offer.id,f.id),'');
  assert.deepEqual(s,original,'A physical gesture changed the history ledger');
  advance(100);
  assert.match(ai.signal('help',cam,f),/能/);assert(ai.describe(f).offer);
  assert.match(ai.signal('follow',cam,f),/带路/);
  assert.equal(ai.describe(f).following,true);
  const saved=ai.save(),restored=create(11);
  assert(validResidentSave(saved));assert(restored.ai.restore(clone(saved)));
  assert.deepEqual(restored.ai.save(),saved);assert(restored.ai.describe('p0').following);
  assert.equal(restored.ai.describe('p0').memory,ai.describe(f).memory);
  for(let k=0;k<400;k++){if(k>39&&k<=270)cam.x+=.060;step()}
  assert(D(f,cam)<3.4,'Companion left behind');assert(f.x>9);
  ai.signal('follow',cam,f);assert(!ai.describe(f).following);
  const old=ai.describe(f).attitude;
  Sim.act(s,'talk',f.id);step();assert(ai.describe(f).attitude>old);
  const bad=clone(saved);bad.people[0][0]='__proto__';
  const prior=ai.save();assert(!ai.restore(bad));assert.deepEqual(ai.save(),prior);
  assert(validResidentSave(undefined));assert(ai.restore(undefined));
  for(const change of [p=>p.people[0][1]=Infinity,p=>p.people[0][3]=1e9,p=>p.people[0][6]=200,
     p=>p.people.push(p.people[0]),p=>p.alarm=[0,0,10,2],p=>p.people[0][4]='<invalid>',
     p=>p.people[0][8]=9,p=>p.people[0].push('extra'),p=>p.people='bad',p=>p.alarm=null,
     p=>p.people[0][0]='p25',p=>p.people[0][0]='p90',p=>p.people[0][0]='p01',p=>p.unknown=7]){
    const packet=clone(saved);change(packet);assert.equal(validResidentSave(packet),false)
  }
  const future=clone(saved);future.people[0][5]=2;
  assert(!validResidentSave(future,1));assert(!ai.restore(future));
  assert(JSON.stringify(saved).length<9000,'Unexpected save growth')
}
function incident(){
  for(const seed of [0,2,4]){
    const {s,level,people,cam,npc,ai,step,advance}=create(seed);
    step();const f=npc(0),before=clone(s);
    Object.assign(cam,{x:f.x,z:f.z+.77,vz:-6});
    const old={x:f.x,z:f.z};
    assert(ai.signal('bump',cam,f));cam.vz=0;
    assert.equal(ai.poll()?.type,'bump');assert.equal(ai.poll(),null);
    assert(ai.describe(f).attitude<0);assert(ai.stats().alert>=2);
    const saved=ai.save(),copy=create(seed);
    assert(copy.ai.restore(saved));assert.deepEqual(copy.ai.save(),saved);
    assert(copy.ai.stats().alert>=2);assert.equal(copy.ai.describe('p0').memory,'被你撞了一下');
    let guard=null,moved=false,ran=false;
    for(let j=0;j<320;j++){
      step();
      if(D(old,f)>.55)moved=true;
      if(f.pose==='run')ran=true;
      guard=people.find(b=>b.job===3&&b.intent==='guard'&&D(b,cam)<3.5);
      if(guard)break
    }
    assert(moved&&ran);assert(ai.stats().witnesses>0);assert(ai.stats().relays>0);
    assert(guard&&level.canSee(cam,guard),'Guard never reached incident');
    assert.equal(ai.describe(guard).alert,2);
    assert.match(ai.signal('apologize',cam,guard),/下次/);
    assert.equal(ai.stats().alert,0);advance(25);
    assert.equal(guard.pose,'bow');assert(ai.stats().resolved>0);assert.deepEqual(s,before)
  }
  // Speed alone must not trigger panic when the player is standing still,
  // running away, or outside the town. A direct rush should cause a sidestep.
  const {step,cam,ai,npc,advance}=create(7);
  const f=npc(0);cam.x=f.x;cam.z=f.z+2.15;cam.vz=-6.5;
  step();cam.vz=0;advance(9);assert(ai.stats().evaded>0);assert.equal(ai.stats().alert,0);
  Object.assign(cam,{x:4.5,z:9,vx:0,vz:0});
  const victim=npc(5);assert.match(ai.signal('greet',cam,victim),/走近/);
  Object.assign(cam,{x:0,z:12});
  ai.signal('shout',cam);assert(ai.stats().witnessesNow>=1);
  advance(600);assert.equal(ai.stats().alert,0)
}
function route(){
  // A locked partition with only one gap. A direct steering-only walker
  // cannot make it to the weaver's work post behind this wall.
  const walls=[{x:2,z:0,w:.2,d:3.8,h:2}],s=Sim.create({seed:7,environment:'都城'});
  const f={x:0,z:0,homeX:5,homeZ:0,id:'p0',seed:33,job:4,kind:'织工',name:'甲'};
  let probes=0;
  const collides=(x,z)=>{probes++;return Math.abs(x-2)<.47&&Math.abs(z)<4.07};
  const ai=makeResidents({folks:[f],s,walls,collides,roomAt:()=>null,canSee:()=>true,river:()=>false});
  const camera={x:0,z:17};let detour=0;
  for(let i=0;i<480;i++){
    const last={x:f.x,z:f.z};
    ai.tick({camera,t:i*.05,hour:9});
    assert(!collides(f.x,f.z));assert(D(last,f)<.09);
    detour=Math.max(detour,Math.abs(f.z))
  }
  assert(detour>4);assert(Math.hypot(f.x-5,f.z)<.36);assert(ai.stats().arrivals);
  const at={x:f.x,z:f.z},count=probes;
  for(let i=0;i<2500;i++){
    camera.x=470+i*.35;camera.z=-1005;
    ai.tick({camera,t:24+i*.05,hour:i%24})
  }
  assert.equal(probes,count,'Remote frames touched the origin collision grid');
  assert.equal(ai.stats().remoteTicks,2500);
  Object.assign(camera,{x:0,z:17});ai.tick({camera,t:250,hour:9});
  assert(D(at,f)<.17,'Return from a distant area teleported a resident')
}
function perception(){
  const {ai,cam,npc,step,advance}=create(42);step();
  const f=npc(5);f.rot=-Math.PI/2;f.gaze=0;
  assert(ai.perceive(f,{x:f.x-1.7,z:f.z}).seen);
  assert(!ai.perceive(f,{x:f.x+.6,z:f.z}).seen,'Sight behind the head');
  assert(ai.perceive(f,{x:f.x+.6,z:f.z},4).heard,'A voice behind the head');
  f.rot=Math.PI/2;
  assert(!ai.perceive(f,{x:5.8,z:f.z},6).seen,'Sight through a stall');
  assert(!ai.perceive(f,{x:5.8,z:f.z},6).heard,'Unattenuated sound behind stall');
  ai.signal('shout',cam);
  assert.equal(ai.stats().alert,1);assert(ai.stats().responding>0,'No immediate guard in a crowded street');
  assert(ai.stats().tally.witness>=3);
  advance(28);
  ai.signal('shout',cam);advance(4);
  assert.equal(ai.stats().alert,2);assert(ai.stats().tally.flee>=2,'No one startled by repeated shouting');
  advance(28);ai.signal('shout',cam);
  assert.equal(ai.stats().alert,3);
  advance(650);assert.equal(ai.stats().alert,0)
}
function property(){
  for(const env of ['都城','乡村','山林']){
    const {s,level,cam,ai,npc,step}=create(42,env);
    const lost=level.lost||makeLostProperty({...level,s}),owner=npc(5);
    const before=clone(s);
    assert.equal(lost.save(),undefined);
    if(env==='山林'){
      lost.act('start',cam);assert.equal(lost.status().phase,'inactive');continue
    }
    const tick=(i,weather=0)=>{step(9,weather);lost.tick({camera:cam,t:i*.05,hour:9})};
    if(env==='乡村')lost.act('start',cam);
    for(let i=0;i<200;i++)tick(i);
    assert.equal(lost.status().phase,'lost');assert.equal(lost.near(cam),null);
    assert.equal(ai.describe(owner).activity.includes('寻找'),true);
    lost.act('take',cam);assert.equal(lost.status().phase,'lost','Out-of-range pickup');
    Object.assign(cam,{x:1.15,z:9.59});
    for(let i=200;i<=208;i++)tick(i);
    assert.equal(lost.near(cam).type,'lost');assert(lost.act('inspect',cam).includes(owner.name));
    assert.equal(lost.status().phase,'lost','Inspect auto-picked item');
    assert.match(lost.act('take',cam),/拾起/);assert.equal(lost.status().phase,'carried');
    assert(lost.status().witnesses>0);assert(!lost.near(cam));assert(!lost.canReturn(cam,npc(0)));
    lost.act('return',cam,npc(0));assert.equal(lost.status().phase,'carried');
    assert.match(lost.act('call',cam),/赶来/);assert.equal(ai.stats().alert,0);
    const packet=clone(lost.save()),other=create(42,env),loaded=other.level.lost||makeLostProperty({...other.level,s:other.s});
    assert(loaded.restore(packet));assert.deepEqual(loaded.save(),packet);
    assert(lost.canReturn(cam,owner));lost.act('return',cam,owner);
    assert.equal(lost.status().phase,'returned');assert(ai.describe(owner).offer);
    assert(ai.describe(owner).attitude>=18);assert.equal(owner.pose,'bow');
    const favor=ai.describe(owner).attitude;
    lost.act('start',cam);lost.act('return',cam,owner);
    assert.equal(ai.describe(owner).attitude,favor,'Repeated reward');
    assert.deepEqual(s,before,'The pouch must not create economic history');
    for(const corrupt of [d=>d.day=1,d=>d.seen=['p25'],d=>d.seen=['p5','p5'],d=>d.called=8,d=>d.phase='finished',d=>d.name='injected']){
      const malformed=clone(packet);corrupt(malformed);assert(!validLostSave(malformed,0));assert(!loaded.restore(malformed))
    }
  }
}
function endurance(){
  const {s,people,level,ai,npc,step,cam}=create(42);
  const before=clone(s),frames=[],working=new Set(),poses=new Set();
  let closest=Infinity,movement=0,turns=0,fastest=0;
  const run=(n,h,rain)=>{
    const elapsed=performance.now();
    for(let i=0;i<n;i++){
      const old=people.map(f=>[f.x,f.z]);step(h,rain);
      for(let j=0;j<people.length;j++){
        const f=people[j],dx=f.x-old[j][0],dz=f.z-old[j][1],d=Math.hypot(dx,dz);
        if(d>.00001){
          movement++;fastest=Math.max(fastest,d);
          assert(d<.18,'Unexpected jump '+f.id+' '+d);
          assert((dx*Math.sin(f.rot)+dz*Math.cos(f.rot))/d>.995,'Sideways motion '+f.id);
          if(Math.abs(dx)>.001)turns++;
        }
        if(i%47===0){
          working.add(f.intent);poses.add(f.pose);
          assert(!level.collides(f.x,f.z,0)&&!level.river(f.x,f.z),'Obstructed resident '+f.id);
          for(let k=0;k<j;k++)closest=Math.min(closest,D(f,people[k]))
        }
      }
    }
    const indoor=people.filter(f=>level.roomAt(f.x,f.z)).length;
    frames.push({hour:h,rain,n,indoor,arrived:ai.stats().arrived,msFrame:+((performance.now()-elapsed)/n).toFixed(3)});
    return indoor
  };
  run(540,9,0);
  assert(D(npc(0),cam)<3.75);
  assert(run(1300,10,1)>people.length*.69,'Rain shelters never reached');
  run(900,12,0);assert(ai.stats().arrived>60);
  run(1400,15,0);run(1650,18,0);
  assert(ai.stats().contacts>15,'No social contacts');
  assert(run(1870,23,0)>people.length*.7,'Nobody came home');
  run(1340,9,0);
  assert.equal(frames.reduce((n,row)=>n+row.n,0),9000);
  assert(closest>=.61);
  for(const key of ['shelter','work','market','rest','social','home','watch','patrol'])assert(working.has(key),key);
  assert(poses.has('work')&&poses.has('talk')&&poses.has('rest')&&poses.has('guard')&&poses.has('run'));
  assert(movement>60000&&turns>20000);
  assert(ai.stats().searches>0&&ai.stats().arrivals>180&&ai.stats().dayJumps>=4);
  assert.deepEqual(s,before);
  console.log('89 residents at fixed hours',frames);
  console.log({closestMetres:+closest.toFixed(3),fastestMetresPerFrame:+fastest.toFixed(3),
    moves:movement,arrivals:ai.stats().arrivals,contacts:ai.stats().contacts,bytes:JSON.stringify(ai.save()).length});
  const old=people.map(f=>[f.x,f.z]);
  Sim.advance(s,720);step(22);
  assert(people.every((f,i)=>Math.hypot(f.x-old[i][0],f.z-old[i][1])<.18));
  const overnight=ai.save(),copy=create(42);
  Sim.advance(copy.s,720);assert(copy.ai.restore(clone(overnight)));
  assert.deepEqual(copy.ai.save(),overnight);
}
opening();social();incident();route();perception();property();
if(!process.argv.includes('--quick'))endurance();
console.log('PASS: schedules, weather, dialogue, offers, memory, navigation, guards, distancing and remote suspension in '+((performance.now()-started)/1000).toFixed(2)+'s.');
