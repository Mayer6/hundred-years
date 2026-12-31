'use strict';
// Compare the shipping broad phase with the old exhaustive scan. Both use
// real templates, cells, schedules and updates. No browser or GPU needed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=id=>fs.readFileSync(path.resolve(__dirname,'../src',id+'.js'),'utf8');
const deps=['core/math','core/simulation','core/resident-data','characters/traits','characters/generations','characters/recollections','characters/world-model','characters/residents',
  'characters/traffic','characters/lost-property','characters/pursuit','scenes/town','scenes/landmarks',
  'scenes/rooms','scenes/harbor'];
const code=deps.map(read).join('\n'),scene=read('scenes/world');
const ready=new Set(),Stream={loaded:key=>ready.has(key),request:key=>ready.has(key),nearby:()=>[]};
const renderer={mesh(key,build){
  // These three builders consume random draws used for subsequent spawns.
  if(['valley','townGround','field'].includes(key))build({box(){},quad(){},tri(){}});
  return {key};
}};
// Deliberately keep the reference independent of bins, cached radii and
// flattened coordinates. It is installed only into a second in-memory world.
function exhaustive(x,z,y){
  const a=x-256*Math.round(x/256),b=z-256*Math.round(z/256);
  const within=w=>abs(x-w.x)<w.w+.27&&abs(z-w.z)<w.d+.27&&y<w.h;
  for(const house of roomsAt(x,z)){
    if(hypot(house.x-x,house.z-z)>6)continue;
    const [u,v]=local(house,x,z);
    if(!Stream.loaded('rooms')){
      if(abs(u)<3.88&&abs(v)<2.99)return true;
    }else for(const w of houseContents(house.type)){
      if(abs(u-w.x)<w.w+.27&&abs(v-w.z)<w.d+.27&&y<w.h)return true;
    }
  }
  if(Stream.loaded('harbor')&&hypot(x-42,z)<47&&(portWalls??=harborWalls()).some(within))return true;
  if(abs(x-39)<1.83&&abs(abs(z)-11)<4.24&&y<1.96){
    const dz=abs(abs(z)-11),width=1.48-max(0,dz-2.28)*.664;
    if(abs(x-39)<width+.23)return true;
  }
  if(a>35.5&&a<49.5&&abs(abs(b)-3.3)<.34&&y<1.3)return true;
  if(around(x,z).walls.some(within))return true;
  if(upgrades.some(o=>o.radius===9&&o.z===31&&hypot(o.x-x,o.z-z)<.33*o.scale+.2))return true;
  if(abs(x)>128||abs(z)>128){
    const u=abs(a)-12,v=abs(b)-10;
    if(abs(u)<4.28&&abs(v)<3.3&&(abs(u)>3.58||v>2.63||v< -2.63&&abs(u)>.83))return true;
  }else if(walls.some(within))return true;
  return getCell(Math.round(x/256),Math.round(z/256)).some(o=>!o.flat&&o.radius===9&&hypot(x-o.x,z-o.z)<.5);
}
const start=scene.indexOf(' function collides('),end=scene.indexOf(' function floorAt(',start);
assert(start>=0&&end>start,'Cannot locate world collision predicate');
const reference=scene.slice(0,start)+exhaustive.toString().replace('function exhaustive','function collides')+'\n'+scene.slice(end);
const compile=module=>Function('Stream',code+'\n'+module+'\nreturn {world,Sim,harborWalls,interiorWalls,rng}')(Stream);
const {world,Sim,harborWalls,interiorWalls,rng}=compile(scene);
const scan=compile(reference).world;
let checks=0,blocked=0,open=0,evictions=0;
function sample(environment,era,seed){
  ready.clear();
  const config={era,seed,environment,role:'artisan',system:'翻译乡音',lat:34.26,lon:108.94};
  const state=Sim.create(config),control=Sim.create(config),level=world(renderer,state),original=scan(renderer,control);
  const random=rng(seed),epsilon=1e-8;
  const people=w=>w.folks.map(f=>[f.id,f.x,f.z,f.job]);
  assert.deepEqual(people(level),people(original),'spawn validation changed');
  function verify(x,z,y=0){
    const expected=original.collides(x,z,y),actual=level.collides(x,z,y);
    if(expected!==actual)assert.fail(JSON.stringify({environment,era,seed,x,z,y,expected,actual,loaded:[...ready]}));
    checks++;if(actual)blocked++;else open++;
    return actual;
  }
  const box=w=>{
    // On the exact line, just inside it and just outside it. A height equal
    // to the top of a wall is clear unless another collider overlaps it.
    for(const h of [w.h-epsilon,w.h,w.h+epsilon])verify(w.x,w.z,h);
    for(const delta of [-epsilon,0,epsilon]){
      verify(w.x+w.w+.27+delta,w.z);verify(w.x-w.w-.27+delta,w.z);
      verify(w.x,w.z+w.d+.27+delta);verify(w.x,w.z-w.d-.27+delta);
    }
  };
  const buildings=level.items.filter(o=>['house','shop'].includes(o.mesh?.type));
  assert(buildings.length);
  function probeRooms(){
    for(const o of buildings){
      const c=Math.cos(o.rot),s=Math.sin(o.rot);
      const local=(u,v,h=0)=>verify(o.x+c*u+s*v,o.z+c*v-s*u,h);
      for(const z of [2.99,2.94,2.61,2.26,1.1,-2.94])for(const u of [-.86,-.83,-.7,0,.7,.83,.86])local(u,z);
      local(0,0);local(0,0,3.1);local(3.88,0);local(3.88-epsilon,0);
      for(const w of interiorWalls(o.mesh.type)){
        local(w.x,w.z);local(w.x,w.z,w.h);
        for(const edge of [-epsilon,epsilon])local(w.x+w.w+.27+edge,w.z);
      }
    }
  }
  const [homeX,homeZ]=level.stops.find(p=>p[2]==='民居内院');
  assert(verify(homeX,homeZ),'unloaded room must be closed');
  probeRooms();
  const port=harborWalls();
  for(const w of port)box(w);
  assert(!verify(35.55,9.41),'unloaded quay has no crates');
  ready.add('rooms');
  assert(!verify(homeX,homeZ),'room entry remained blocked after load');
  probeRooms();
  ready.add('harbor');
  assert(verify(35.55,9.41),'loaded crate missing');
  for(const w of port)box(w);
  for(const w of level.walls)box(w);
  for(const s of [-1,1]){
    for(const z of [3.3,3.64,4,5.9,6.76,9.1,11,13.28,14.95,15.24])
      for(const x of [35.5,36.94,37.29,38.99,39,40.68,42.5,49.5])
        for(const y of [0,1.3,1.96])verify(x,z*s,y);
  }
  // Forest, gates and furniture around negative and positive cell edges.
  for(const [X,Z] of [[0,0],[-1,1],[3,-2],[22,16],[-71,-49]]){
    const tile=level.cell(X,Z);
    for(const w of tile.landmarks.walls)box(w);
    for(const t of tile.filter(o=>!o.flat&&o.radius===9).slice(0,8)){
      verify(t.x,t.z);
      for(const offset of [.5-epsilon,.5,.5+epsilon])verify(t.x+offset,t.z);
    }
    for(const d of [-epsilon,0,epsilon])for(const n of [-128,128]){
      verify(256*X+n+d,256*Z+8);verify(256*X-5,256*Z+n+d);
    }
    for(const u of [-16.17,-12.83,-12,12,12.83,15.58,16.17])for(const v of [-13,-10,-7,7,10,13])
      verify(256*X+u,256*Z+v);
    for(let j=0;j<370;j++)verify(256*X+250*random()-125,256*Z+250*random()-125,random()*2);
  }
  // Dynamic upgrades are never assumed to have a fixed radius.
  for(const [day,plant,irrigation,adoption] of [[0,0,0,0],[0,3,1,0],[3000,18,1,100],[1,0,0,0]]){
    for(const s of [state,control]){
      s.counts.plant=plant;s.day=day;s.irrigation=irrigation;s.adoption=adoption;
    }
    level.update();original.update();
    for(let k=0;k<18;k++)for(const r of [0,.29,.36,.518,.55])verify(-5-k*2.8+r,31);
    assert.equal(verify(-5,31),plant>0,'planted obstacle did not update');
    assert.equal(verify(-4.6,31),plant>0&&day===3000,'tree growth changed collision radius');
  }
  // A visible call several valleys away evicts the origin. Inspect fresh
  // cells rather than hand-mutating Maps or relying on garbage collection.
  const before=level.cell(0,0);
  for(const w of [level,original])w.visible({x:1600,y:1.57,z:-970,yaw:0,pitch:0},1,11);
  const after=level.cell(0,0);
  assert.notEqual(before,after,'origin was not evicted');evictions++;
  for(const t of after.filter(o=>!o.flat&&o.radius===9))assert(verify(t.x,t.z),'regenerated tree missing');
  for(let i=0;i<680;i++)verify(-36+random()*85,-46+random()*98,random()*1.31);
  // Closed and open states must stay reversible if a stream is reset.
  ready.clear();assert(verify(homeX,homeZ));assert(!verify(35.55,9.41));
  ready.add('rooms');ready.add('harbor');assert(!verify(homeX,homeZ));assert(verify(35.55,9.41));
  const args={camera:{x:0,z:13.5,yaw:0,vx:0,vz:0},hour:9};
  for(let k=0;k<106;k++)for(const w of [level,original])w.residents.tick({...args,t:1+k*.05});
  assert.deepEqual(level.residents.save(),original.residents.save(),'resident paths changed');
  assert.deepEqual(level.residents.stats(),original.residents.stats(),'AI decisions changed');
}
sample('都城','tang',24000036);sample('乡村','qin',42);sample('山林','myth',91);
assert(blocked>0&&open>0);
console.log('PASS: '+checks+' indexed versus full-scan collisions, '+evictions+' cell evictions. Spawns, routes, load transitions, thresholds and growth match.');
