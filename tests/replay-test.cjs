'use strict';
// Test the production game routines with a local in-memory browser stand-in.
// Run with Node 18+ from any directory. No browser, network or third-party packages.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..','src');
const read = file => fs.readFileSync(path.join(root,file+'.js'),'utf8');
const loaded = ['core/math','core/research','core/traveler-profile','core/npc-costumes','core/local-avatar','graphics/outfit-budget','ui/avatar-library','ui/workbench','ui/research-panel','characters/cropped-hair','characters/natural-head','characters/traveler-body','characters/traveler-gear','characters/traveler-head','graphics/real-materials','graphics/traveler-materials','graphics/character-stage','ui/traveler-view','scenes/avenue-life','scenes/capital-dressing','scenes/market-lanes','core/history','core/counsel','core/chronicle','core/court','core/population','core/contact-world','core/society','ui/geography','ui/population','ui/world-panel','scenes/changan','scenes/wards','scenes/monuments','scenes/quarter','ui/city','core/simulation','core/resident-data','core/branch-state','ui/cover','ui/journeys','audio/resident-voice','ui/neighbors','ui/inquiry','ui/portrait-view',
  'characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/generations','characters/recollections','characters/carry-props','characters/neighborhood-conversation','characters/facial-rig','characters/world-model','characters/residents','characters/lost-property','characters/traffic','characters/pursuit','scenes/carriage','scenes/parcel','scenes/pouch','characters/humans','characters/attire','characters/dialogue',
  'scenes/town','scenes/landmarks','scenes/rooms','scenes/wilderness','scenes/world'];
loaded.push('scenes/harbor');
// Dynamic scripts have already been evaluated in this test. The GPU, cover
// painter and event loop are mocked. Keep the world and simulation unchanged.
const scripts = loaded.map(read).join('\n')+`
  const innerWidth=1600,innerHeight=900;
  const Stream = { loaded:()=>true, request:()=>true,
    initial:()=>[], nearby:()=>[], ensure:async()=>{} };
  paint=()=>{};
  function renderer(){
    return {mesh:(key,build)=>{
      // World generation uses a local PRNG. Consume its draws even without GPU buffers.
      if(['valley','field','townGround'].includes(key))build({quad(){},box(){},tri(){},beam(){}});
      return key;
    },clear(){},render(){}};
  }
`+read('game');
const nil=()=>{}, mockCanvas = new Proxy({}, {get:(t,k)=>t[k] || nil});
const nodes = new Map(), saves = new Map(), handlers={};
const el = id => {
  if(!nodes.has(id)) nodes.set(id,{classList:{toggle:nil,add:nil,remove:nil},getContext:()=>mockCanvas,
    dataset:{},firstChild:{setAttribute:nil},style:{},setAttribute:nil,focus:nil,replaceChildren:nil,
    querySelectorAll:()=>[],addEventListener:nil,hidden:false,width:640,height:480});
  return nodes.get(id);
};
const document = {getElementById:el,querySelectorAll:()=>[],addEventListener:(k,h)=>handlers[k]=h};
const window = {addEventListener:(k,h)=>handlers[k]=h};
saves.set('hundred-years/research/consent-v1','yes.01020304a1b2c3d4');
const storage={getItem:key=>saves.get(key)||null,setItem:(key,v)=>saves.set(key,v)};
const app = Function('performance','document','window','localStorage','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','crypto',
  scripts+`
  return {Sim,sampleJourneys,get demo(){return demo},nearest,portraitCamera,move,verify,rebuild,command,apply,save,read,write,packet,openPacket,fork,rank,encounter,checkChoice,
    get state(){return state}, get level(){return level},get cam(){return cam}, get hour(){return hour},
    get goal(){return goal},get speed(){return speed},get ops(){return ops}, get modal(){return modal},
    get custom(){return custom},get eras(){return eras},
    enter(config,at,time=9){enterGame(Sim.create(config),[],at,'初行',time)},
    testLevel(config){return world(renderer(), Sim.create(config))}
  };`
)({now:()=>1000},document,window,storage,nil,nil,nil,nil,{getRandomValues:v=>{v[0]=82314;return v}});
const {Sim}=app,clone=x=>JSON.parse(JSON.stringify(x));
const c = clone(app.custom);
const snapshot = () => clone(app.packet());

const rejected = (p,mutate) => {const changed = clone(p);mutate(changed);assert.throws(()=>app.verify(changed));};

function journey(config) {
  app.enter(config);
  const prefix=[];
  const play=(id,arg='',silent=false)=>{
    prefix.push(clone(app.state));
    assert.equal(id==='wait'?'':Sim.cost(app.state,id,arg),'');
    app.apply(id,arg,silent);
    assert.deepEqual(app.verify(snapshot()),app.state);
  };
  play('observe');play('talk','p0');play('learn','p0');play('work');play('farm');play('craft');play('teach');
  play('wait',355);play('wait',385);play('wait',3600);
  app.save('one');
  const unfinished=app.read('one');
  play('wait',36000);
  const full=snapshot();
  assert.equal(app.state.day,36000);
  assert.equal(app.state.history.length,101);
  assert.deepEqual(app.read('auto'),full);
  for(let i=0;i<prefix.length;i++)assert.deepEqual(app.rebuild(config,full.events.slice(0,i)),prefix[i]);
  app.fork(4);
  assert.deepEqual(app.state,prefix[4]);
  assert.deepEqual(app.read('fork'),full);
  app.apply('plant');
  app.apply('wait',36000);
  const branch=clone(app.state);
  assert.notEqual(app.packet().digest,full.digest);
  assert.equal(app.read('rank').filter(p=>p.digest===full.digest).length,1);
  app.openPacket(app.read('fork'));
  assert.deepEqual(app.state,app.verify(full));
  assert.equal(app.read('rank').filter(p=>p.digest===full.digest).length,1);
  assert.deepEqual(app.state.history.map(h=>h.baselinePopulation),branch.history.map(h=>h.baselinePopulation));
  app.openPacket(unfinished);
  assert.deepEqual(app.state,app.verify(unfinished));
  app.apply('wait',Sim.END,true);
  assert.deepEqual(app.state,app.verify(full));
}
for(const [era,[,year,place,,environment]] of Object.entries(app.eras))journey({...c,era,year,place,environment});
app.enter(c);
app.apply('observe');app.apply('farm');
const start=snapshot();
for(let i=0;i<720;i++)app.apply('wait',1,true);
const split=snapshot();
assert.equal(split.events.length,start.events.length+1);
app.openPacket(start);
app.apply('wait',720,true); // natural elapsed-time fixture, not a UI shortcut
assert.deepEqual(app.state,app.verify(split));
const p=snapshot();
for(const mutate of [p=>p.version='?',p=>p.config.seed=-2,p=>p.config.year=0,p=>p.config.lat=100,
 p=>p.config.weights=[100],p=>p.events[0][2]++,p=>p.events[1][0]='constructor',p=>p.events.at(-1)[1]=-1,
 p=>p.events.at(-1)[1]=36000,p=>p.events[0][1]='p33',p=>p.camera[2]=null,p=>p.clock=24,
 p=>p.events[1][0]='plant',p=>p.digest='not-valid'])rejected(p,mutate);
const bad=clone(p);bad.digest='not-valid';
app.openPacket(bad);
assert.deepEqual(snapshot(),p);
assert.deepEqual(app.read('auto'),p);
app.command('goal:free');app.command('speed:0');
app.save('two');app.openPacket(app.read('two'));
assert.equal(app.goal,'free');
assert.equal(app.speed,1);
const firstWall=app.level.walls[0];
for (const [direction,mutate] of [['camera',q=>q.camera.splice(0,2,firstWall.x,firstWall.z)],['fork',q=>q.events[1][3]=[firstWall.x,firstWall.z]]]) {
  // New packets cover spatial metadata. For old hy-1 packets, validate
  // the fallback spawn even when the historical coordinates are obstructed.
  rejected(p,mutate);
  const legacy=clone(p);
  delete legacy.check;
  mutate(legacy);
  app.openPacket(legacy);
  if(direction==='fork')app.fork(1);
  assert(!app.level.collides(app.cam.x,app.cam.z,0),'Blocked '+direction+' position');
  app.openPacket(clone(p));
}
for (const environment of ['都城','乡村','山林']) {
  for(let seed=0;seed<128;seed++) {
    const cfg={...c,environment,seed};
    const l=app.testLevel(cfg);
    assert(!l.collides(0,13.5,0),'Blocked initial spawn');
    assert(l.stops.every(([x,z])=>!l.collides(x,z,0)),'Blocked fast-travel destination');
    if(seed===2) {
      app.enter(cfg);
      const local=app.level;
      assert(!local.river(40,5),'Dock should be dry');
      assert(local.river(42,16),'River water should slow the player');
      assert(local.collides(38.61,-4.25,0),'Harbor post should block movement');
      assert(!local.collides(40,5,0),'Dock path should be walkable');
      for(let i=0;i<local.stops.length;i++) {
        app.command('go:'+i);
        const {x,z}=app.cam, name=local.stops[i][2];
        assert(!local.collides(x,z,0),'Blocked arrival at '+name);
        if(['民居内院','织坊内室'].includes(name)){
          assert(local.roomAt(x,z),'Missing interior at '+name);
          const indoor=snapshot();
          app.command('go:0');
          app.openPacket(indoor);
          assert.deepEqual([app.cam.x,app.cam.z],[x,z],'Interior position lost at '+name);
        }
      }
      for (const f of l.folks) {
        app.enter(cfg);
        const before=snapshot();
        const dialogue=app.encounter(app.state,f);
        assert(dialogue.line && dialogue.choices.length>=2);
        for(const choice of dialogue.choices){
          assert(choice.ids.every(id=>Object.hasOwn(Sim.actions,id)));
          assert.equal(typeof app.checkChoice(choice,f),'string');
        }
        assert.deepEqual(snapshot(),before,'Dialogue preview must not change history');
        app.apply('talk',f.id);
        assert.deepEqual(app.verify(snapshot()),app.state);
      }
    }
  }
}
app.enter({...c,environment:'山林'});
app.apply('talk','p0');
let ghost=snapshot();
ghost.events[0][1]='p25';
assert.throws(()=>app.rebuild(ghost.config,ghost.events),/轨迹含无效行动/);
const terrain=cfg => app.testLevel(cfg).visible({x:0,z:0},0,9).filter(o=>String(o.mesh).startsWith('tree')).map(o=>[o.x,o.z]);
assert.deepEqual(terrain(c),terrain(c));
assert.notDeepEqual(terrain(c),terrain({...c,lat:-23,lon:92}),'Changing lat/lon leaves the generated landscape unchanged.');
app.enter(c);
app.apply('observe');app.apply('wait',360);
const packetBeforeBranch=snapshot(), stateBeforeBranch=clone(app.state);
let storageSet=storage.setItem;
storage.setItem=()=>{throw Error('storage denied');};
assert.equal(app.save('three'),false);
app.fork(1);
assert.deepEqual(snapshot(),packetBeforeBranch);
assert.deepEqual(app.state,stateBeforeBranch);
storage.setItem=storageSet;
const a=Sim.create(c);
for(const id of ['p0','p1','p2']){Sim.act(a,'learn',id);Sim.act(a,'talk',id);}
assert.equal(a.reach,3,'Talking after learning from an NPC fails to count distinct conversation partners.');
app.enter(c,undefined,19);
app.apply('observe');app.apply('wait',30);
app.fork(1);
assert.equal(app.hour,19,'Fork restores the default morning clock rather than the decision-time clock.');
app.enter(c);
app.apply('observe');app.apply('wait',36000);
const completed=snapshot();
app.enter(c);app.apply('observe');app.apply('plant');const current=snapshot();
app.command('review:'+completed.digest);
assert.equal(app.read('auto').digest,current.digest,'Read-only ranking review overwrites an unrelated in-progress autosave.');
app.write('rank',{bad:true});
assert.doesNotThrow(()=>app.rank(), 'Malformed local ranking');
async function fileInputs() {
  app.enter(c);
  const before=snapshot();
  const upload=async(text,size=text.length)=>el('upload').onchange({target:{value:'tmp.json', files:[{text:async()=>text,size}]}});
  for(const [txt,len] of [['{',1],['{}',2],[JSON.stringify(p),32*1024*1024+1],[JSON.stringify(bad),100]]) {
    await upload(txt,len);
    assert.deepEqual(snapshot(),before);
    assert.deepEqual(app.read('auto'),before);
  }
  await upload(JSON.stringify(p));
  assert.equal(app.modal,'confirm');
  assert.deepEqual(snapshot(),before);
  app.command('applyLoad');
  assert.deepEqual(app.state,app.verify(p));
}
// Regressions from walking the market: blocked conversations, NPC
// discontinuities, and stepping off a low basket after landing on its top.
function immersion(){
 const run=()=>app.enter({...c,seed:42});
 const look=(x,z,f)=>{Object.assign(app.cam,{x,z,yaw:Math.atan2(f.x-x,z-f.z)});return app.nearest()};
 run();
 const l=app.level;
 for(const [x,z] of [[-14,17],[-14,7],[5.55,9]]){
  const target=l.sites.find(f=>f.x===-10.2&&f.z===z)||l.folks.find(f=>f.id==='p5');
  assert.notEqual(look(x,z,target),target,'Interaction through a wall or stall');
 }
 for(const f of l.folks)for(let i=0;i<72;i++){
  const angle=i*Math.PI/36;
  for(let d=1;d<3.75;d+=.25){
   const x=f.x+d*Math.sin(angle),z=f.z+d*Math.cos(angle);
   if(l.collides(x,z,0)||look(x,z,f)!==f)continue;
   const p=app.portraitCamera(f);
   assert(!l.collides(p.x,p.z,0),'Conversation camera inside an obstacle');
  }
 }
 for(const z of [11,-11])assert(l.collides(39,z,0),'Cannot walk through a hull');
 const h=l.folks.find(f=>f.id==='p16');
 for(let i=0;i<=360;i++)l.visible({x:h.x+1,z:h.z},i/60,9);
 const z=h.z;
 l.visible({x:h.x+2.605,z:h.z},6+1/60,9);
 assert(Math.abs(h.z-z)<.03,'Movement jumped after interruption');
 for(let i=0;i<600;i++){
  const before=l.folks.map(f=>[f.x,f.z]);
  l.visible({x:h.x+3,z:h.homeZ},6+(2+i)/60,9);
  l.folks.forEach((f,j)=>{
   const dx=f.x-before[j][0],dz=f.z-before[j][1],d=Math.hypot(dx,dz);
   assert(d<.03,'Crowd must obey a walking speed limit');
   if(d>.0001&&f.walking)assert((dx*Math.sin(f.rot)+dz*Math.cos(f.rot))/d>.99,'Walking sideways');
  })
 }
 run();
 Object.assign(app.cam,{x:-9.76,z:15.85,yaw:0});
 const key=code=>({code,preventDefault(){}});
 handlers.keydown(key('Space'));handlers.keydown(key('KeyW'));
 for(let i=0;i<120;i++){
  if(i===29)handlers.keyup(key('KeyW'));
  app.move(1/60);
 }
 assert.equal(app.cam.feet,.5);
 assert(!app.level.collides(app.cam.x,app.cam.z,app.cam.feet));
 handlers.keydown(key('KeyS'));
 for(let i=0;i<60;i++)app.move(1/60);
 handlers.keyup(key('KeyS'));
 assert(app.cam.z>16&&app.cam.feet===0,'Player trapped inside furniture');
 run();
 app.command('hour:22');assert.equal(app.hour,22);assert.equal(app.state.day,0);
 app.command('hour:6');assert.equal(app.hour,6);assert.equal(app.state.day,1);
 assert.equal(app.speed,0);assert.deepEqual(app.verify(snapshot()),app.state);
 run();app.command('go:2');
 const control=snapshot();
 for(const weather of ['sun','rain','fog','auto']){
  app.command('sky:'+weather);
  assert.deepEqual(snapshot(),control,'Visual weather must not alter verified history')
 }
 assert.equal(app.nearest()?.type,'farm','Arrival should be next to a usable field marker');
 assert.equal(app.level.crop().stage,'fallow');
 app.apply('farm');
 for(const want of ['sown','green','ripe','cut','sown']){
  assert.equal(app.level.crop().stage,want);
  const before=snapshot();app.openPacket(before);
  assert.equal(app.level.crop().stage,want);
  app.apply('wait',app.level.crop().days,true)
 }
 app.fork(0);
 assert.equal(app.level.crop().stage,'fallow','Branch before sowing left a ghost crop');
}
immersion();
// Built-in previews never overwrite the regular auto save, branch backup or scores.
function demoIsolation(){
 app.enter(c);app.apply('observe');app.apply('work');app.save('fork');
 const beforeAuto=clone(app.read('auto')),beforeFork=clone(app.read('fork')),beforeRank=clone(app.read('rank'));
 app.command('tours');app.command('compareTours');
 assert.equal(app.modal,'compareTours');
 for(const [i,p] of app.sampleJourneys().entries()){
  const onDisk=JSON.parse(fs.readFileSync(path.resolve(root,'..','examples',p.name+'.json'),'utf8'));
  assert.deepEqual(p,onDisk,'Bundled scenario does not match its exported JSON');
  app.command('tour:'+i);assert(app.demo);assert.deepEqual(app.state,app.verify(p));
  if(i===1)assert.equal(app.hour,22);
  if(i===4)assert.equal(app.level.crop().stage,'ripe');
  if(i===5){app.fork(4);assert(app.demo);assert.equal(app.level.crop().stage,'fallow')}
  app.command('home');assert(!app.demo);
  assert.deepEqual(app.read('auto'),beforeAuto);
  assert.deepEqual(app.read('fork'),beforeFork);
  assert.deepEqual(app.read('rank'),beforeRank)
 }
 app.command('tour:1');app.save('three');app.openPacket(app.read('three'));assert(app.demo);assert(!app.read('three').labOnly===false);
 app.command('home')
}
demoIsolation();
// Test the real script loader in isolation. Fake only appending the <script>
// tag, so no browser, network or real clock is needed to exercise retries.
async function sceneRequests() {
  const pending=[];
  const mockDocument={
    createElement:tag=>{assert.equal(tag,'script');return {getAttribute(k){return this[k]}, remove:nil};},
    head:{append:script=>pending.push(script)}
  };
  const stream=Function('document',read('core/math')+'\n'+read('core/stream')+'\nreturn Stream;')(mockDocument);
  assert(stream.nearby(42,0).includes('harbor'));
  assert(stream.nearby(86,76).includes('forest'));
  const birth=stream.initial(c,{x:0,z:13.5});
  assert(birth.includes('world')&&birth.includes('town')&&!birth.includes('harbor'));
  assert(!stream.initial({...c,environment:'山林'},{x:0,z:13.5}).includes('town'));
  const loading=stream.ensure([...birth,...birth]);
  assert.equal(pending.length,new Set(birth).size);
  for(const script of pending.splice(0)){
    assert.match(script.src,/^src\/[a-z/-]+\.js$/);
    assert(fs.existsSync(path.resolve(root,'..',script.src)),'Missing scene '+script.src);
    script.onload();
  }
  await loading;
  assert(birth.every(stream.loaded));
  const first=stream.load('harbor'),second=stream.load('harbor');
  assert.equal(pending.length,1);
  assert.equal(first,second);
  pending.shift().onerror();
  await assert.rejects(first);
  assert(!stream.loaded('harbor'));
  const retry=stream.load('harbor');
  assert.equal(pending.length,1);
  pending.shift().onload();
  await retry;
  assert(stream.loaded('harbor'));
  await assert.rejects(stream.load('unknown'));
}
Promise.all([fileInputs(),sceneRequests()]).then(()=>{
  console.log('PASS: 8 eras, camera sight lines, NPC motion, jump landings, all branch prefixes, century replay, 720 daily ticks, 384 maps, interior saves, harbor collisions, import validation and scene retries.');
}).catch(e=>{console.error(e);process.exitCode=1;});
