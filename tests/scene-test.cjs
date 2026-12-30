'use strict';
// Run the actual scene builders without a GPU. No network or packages needed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const html=read('index.html'),game=read('src/game.js');
for(const [,cmd] of html.matchAll(/data-do="(\w+)/g))assert(game.includes("case '"+cmd+"':")||cmd==='sound',cmd);
const sources=['core/math','core/simulation','ui/cover','graphics/geometry','graphics/atmosphere','graphics/surfaces','graphics/renderer',
  'characters/body','characters/crowd','characters/humans','characters/dialogue',
  'scenes/architecture','scenes/horizon','scenes/landmarks','scenes/foliage','scenes/town',
  'scenes/rooms','scenes/wilderness','scenes/harbor','scenes/world'];
const code=sources.map(s=>read('src/'+s+'.js')).join('\n');
assert(!/(https?:\/\/|\bfetch\s*\(|XMLHttpRequest|WebSocket\s*\()/i.test((html+code+game+read('src/core/stream.js')+read('src/ui/theme.css')).replaceAll('http://www.w3.org/2000/svg','')));
const {Sim,Geometry,world,sceneSet,skyState,buildHuman,buildBody}=Function(code+`
 const sceneSet=new Set(),Stream={loaded:key=>sceneSet.has(key),request:key=>sceneSet.has(key),nearby:()=>[]};
 return {Sim,Geometry,world,sceneSet,skyState,buildHuman,buildBody}
`)();
const validate=(g,key)=>{
 assert(g.data.length&&g.data.length%27===0&&g.data.every(Number.isFinite),key);
 for(let i=0;i<g.data.length;i+=9)assert(g.data[i+6]>=0&&g.data[i+6]<=1&&g.data[i+7]>=0&&g.data[i+7]<=1&&g.data[i+8]>=0&&g.data[i+8]<=1,key+' invalid color');
};
let instances=0,total=0,peak=0;
for(const era of ['tang','qin','han','song','ming','shang','myth','custom']){
 const cache=new Map(),R={mesh(key,build){
  if(!cache.has(key)){
   const g=new Geometry(123);build(g);validate(g,key);total++;
   cache.set(key,{key,count:g.data.length/9})
  }
  return cache.get(key)
 }};
 sceneSet.clear();
 const s=Sim.create({era,lat:34.26,lon:108.94,environment:era==='myth'?'山林':'都城',seed:24000036,system:'翻译乡音'});
 const level=world(R,s),first=level.visible({x:0,z:13.5},0,9);
 assert(!first.some(({mesh})=>/^lod:(room|harbor|wild)/.test(mesh.key)));
 assert(first.some(o=>o.person&&o.mesh.key.startsWith('actor:face:p0')));
 assert(!level.collides(0,13.5,0));
 for(const key of ['rooms','harbor','forest'])sceneSet.add(key);
 for(const [i,[x,initialZ,name]] of level.stops.entries()){
  const z=initialZ+(i===7?3.6:i===8?-3.65:0);
  assert(!level.collides(x,z,0),'occluded '+name);
  const list=level.visible({x,z},1,11);
  const found=prefix=>list.some(o=>o.mesh.key.startsWith(prefix));
  if(i===3){assert(found('lod:harbor'));assert(list.lights.length>=2);assert.equal(found('lod:wheel'),!['shang','qin','han'].includes(era))}
  if(i===7||i===8)assert(found('lod:wild:'));
  if(i>=9){assert(list.inside);assert(found('lod:room:'));assert(list.lights.length)}
  for(const o of list){
   assert([o.x,o.z,o.rot,o.y,o.scale,o.radius].every(Number.isFinite)&&cache.get(o.mesh.key)===o.mesh);
   instances++;
  }
 }
 for(let i=0;i<5;i++){
  const list=level.visible({x:0,z:13.5},i*.5,19,level.folks[0],i);
  assert(list.some(o=>o.portrait&&o.mesh.key==='actor:face:p0_'+i));
 }
 // Simulate release of transient vertex buffers. Returning must rebuild the
 // visible set from seeds, never reuse an already disposed reference.
 const away=level.visible({x:1600,z:781},0,12);
 assert(!away.some(o=>o.mesh.key.startsWith('lod:town:')));
 for(const [k,m] of cache)if(k.startsWith('lod:')||k.startsWith('actor:')){m.freed=true;cache.delete(k)}
 const back=level.visible({x:0,z:13.5},5,9);
 assert(back.length>0&&back.every(o=>!o.mesh.freed));
 for(const pose of ['idle','walk','run','jump','reach','lantern']){
  const body=new Geometry(20);
  buildBody(body,era,s.role,42,pose==='idle'?null:Math.PI/2,pose,era==='song');validate(body,pose)
 }
 for(const job of ['merchant','farmer','scholar','guard','weaver','healer','child','sailor','monk']){
  const actor=new Geometry(1);
  buildHuman(actor,job,era,1932,null,{speak:.65,blink:.53});validate(actor,job);
  peak=Math.max(peak,actor.data.length/27)
 }
}
for(let h=0;h<24;h+=.1){
 const l=skyState(h,10);
 assert(Math.abs(Math.hypot(...l.source)-1)<.000001);
 assert(l.source[1]>0&&l.daylight>=0&&l.daylight<=1);
}
assert(skyState(12).daylight>skyState(6).daylight&&skyState(6).daylight>skyState(22).daylight);
console.log('PASS: '+total+' generated meshes, '+instances+' scene instances, '+peak+' triangles in largest sampled human, zero external runtime dependencies.');

