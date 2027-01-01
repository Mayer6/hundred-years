'use strict';
// Run the actual scene builders without a GPU. No network or packages needed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const html=read('index.html'),game=read('src/game.js');
for(const [,cmd] of html.matchAll(/data-do="(\w+)/g))assert(game.includes("case '"+cmd+"':")||cmd==='sound',cmd);
const sources=['core/math','core/traveler-profile','core/npc-costumes','core/local-avatar','graphics/outfit-budget','graphics/packed-geometry','characters/cropped-hair','characters/natural-head','graphics/portrait-film','characters/traveler-body','characters/traveler-gear','characters/traveler-head','graphics/real-materials','graphics/traveler-materials','graphics/character-stage','ui/traveler-view','scenes/avenue-life','scenes/capital-dressing','scenes/market-lanes','core/history','core/counsel','core/chronicle','core/court','core/population','core/contact-world','core/society','ui/geography','ui/population','ui/world-panel','scenes/changan','scenes/wards','scenes/monuments','scenes/quarter','ui/city','core/simulation','core/resident-data','core/branch-state','ui/cover','ui/journeys','audio/resident-voice','ui/neighbors','ui/inquiry','ui/portrait-view','audio/breathe','graphics/geometry','graphics/atmosphere','graphics/textures','graphics/illustration','graphics/materials','graphics/surfaces','graphics/optics','graphics/rain','graphics/foot-contact','graphics/crowd-stream','graphics/portraits','graphics/renderer',
  'characters/body','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/generations','characters/recollections','characters/carry-props','characters/neighborhood-conversation','characters/facial-rig','characters/world-model','characters/residents','characters/lost-property','characters/traffic','characters/pursuit','scenes/carriage','scenes/parcel','scenes/pouch','characters/humans','characters/attire','characters/portrait','characters/dialogue',
  'scenes/architecture','scenes/horizon','scenes/landmarks','scenes/foliage','scenes/town','scenes/market',
  'scenes/farm','scenes/rooms','scenes/wilderness','scenes/harbor','scenes/world'];
// Texture carriers are checked against a strict data-only grammar and
// per-file digests in real-material-test.cjs. No executable module belongs there.
assert.deepEqual(fs.readdirSync(path.join(root,'src/textures')).sort(),
 ['color-1.js',...Array.from({length:8},(_,i)=>'normal-'+(i+1)+'.js')]);
const modules=fs.readdirSync(path.join(root,'src'),{withFileTypes:true}).flatMap(entry=>entry.isDirectory()&&entry.name!=='textures'
 ?fs.readdirSync(path.join(root,'src',entry.name)).filter(file=>file.endsWith('.js')).map(file=>entry.name+'/'+file.slice(0,-3))
 :entry.name==='game.js'?['game']:[]);
const tools=['ui/studio','ui/face-handles','ui/creator','ui/workshop','ui/avatar-library','ui/workbench','ui/research-panel',
 'characters/portrait-worker','characters/crowd-worker','characters/hull-worker','core/stream','game',
 'ui/reference-views','characters/visual-hull','characters/hull-atlas','characters/sample-views','characters/sculpt-brush','characters/jaw-fit',
 'graphics/mesh-preview','graphics/view-projection'];
assert.deepEqual(modules.sort(),[...sources,...tools,'core/research'].sort(),'All runtime modules must be covered by the dependency scan');
const sheets=['studio.html','workshop.html','src/ui/studio.css','src/ui/additions.css','src/ui/theme.css','src/ui/reference-views.css','src/ui/workshop.css'];
const code=sources.map(s=>read('src/'+s+'.js')).join('\n');
const offline=[html,code,...sheets.map(read),...tools.map(s=>read('src/'+s+'.js'))].join('\n');
const remote=/https?:\/\/|\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket\s*\(|EventSource\s*\(/gi;
assert.deepEqual(offline.replaceAll('http://www.w3.org/2000/svg','').match(remote),null,'Only the opt-in research client may communicate externally');
const study=read('src/core/research.js');
assert.deepEqual(study.match(remote),['https://','fetch(']);
assert.deepEqual(study.match(/https?:\/\/[^'"]+/g),['https://hundred-years-research.grittychart3.chatgpt.site']);
assert(study.includes("credentials:'omit'")&&study.includes("referrerPolicy:'no-referrer'"));
const {Sim,Geometry,world,sceneSet,skyState,buildHuman,buildBody,buildPortrait}=Function(code+`
 const sceneSet=new Set(),Stream={loaded:key=>sceneSet.has(key),request:key=>sceneSet.has(key),nearby:()=>[]};
 return {Sim,Geometry,world,sceneSet,skyState,buildHuman,buildBody,buildPortrait}
`)();
const validate=(g,key)=>{
 assert(g.data.length&&g.data.length%27===0&&g.data.every(Number.isFinite),key);
 if(g.uvs){assert.equal(g.uvs.length*9,g.data.length*2,key+' has incomplete UVs');assert(g.uvs.every(n=>Number.isFinite(n)&&n>=-2&&n<=1.001))}
 if(g.bones){assert.equal(g.bones.length,g.data.length/9);assert(g.bones.every(i=>Number.isInteger(i)&&i>=0&&i<=14))}
 if(g.types){
  assert.equal(g.types.length,g.data.length/9,key+' incomplete material data');
  assert(g.types.every(i=>Number.isInteger(i)&&i>=0&&i<=6),key+' invalid material')
 }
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
 for(const key of ['rooms','harbor','forest','market','portrait','farm'])sceneSet.add(key);
 for(const [i,[x,initialZ,name]] of level.stops.entries()){
  const z=initialZ+(i===7?3.6:i===8?-3.65:0);
  assert(!level.collides(x,z,0),'occluded '+name);
  const list=level.visible({x,z},1,11);
  const found=prefix=>list.some(o=>o.mesh.key.startsWith(prefix));
  if(i===0)assert.equal(found('lod:market'),era!=='myth');
  if(i===2)assert(found('lod:farm:fallow'));
  if(i===3){assert(found('lod:harbor'));assert(list.lights.length>=2);assert.equal(found('lod:wheel'),!['shang','qin','han'].includes(era))}
  if(i===7||i===8)assert(found('lod:wild:'));
  if(i>=9){assert(list.inside);assert(found('lod:room:'));assert(list.lights.length)}
  for(const o of list){
   assert([o.x,o.z,o.rot,o.y,o.scale,o.radius].every(Number.isFinite)&&cache.get(o.mesh.key)===o.mesh);
   instances++;
  }
 }
 for(const irrigation of [0,18]){
  for(const [days,stage] of [[0,'sown'],[40,'green'],[160,'ripe'],[238,'cut']]){
   const a=Sim.create(s.config),events=[['farm','',0,[-15,40.8],0,9]];
   Sim.act(a,'farm');a.irrigation=irrigation;Sim.advance(a,days);
   const change=world(R,a,events),expected='lod:farm:'+stage+(irrigation?'wet':'dry');
   assert.equal(change.crop().stage,stage);
   assert(change.visible({x:-15,z:40.8},0,11).some(o=>o.mesh.key===expected),expected)
  }
 }
 for(let i=0;i<5;i++){
  const speech=[i/4,0,0,0];
  const list=level.visible({x:0,z:13.5},i*.5,19,level.folks[0],speech);
  assert(list.some(o=>o.portrait&&o.mesh.key==='actor:portrait:p0:n'+level.folks[0].traits.age+'_rig'&&o.expression===speech));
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
  const portrait=new Geometry(1);
  buildPortrait(portrait,job,era,1932,null,{speak:.65,blink:.53});validate(portrait,'portrait '+job);
  assert([1,3,4].every(id=>portrait.types.includes(id)),'Missing skin, eyes or lips');
  peak=Math.max(peak,portrait.data.length/27)
 }
}
for(let h=0;h<24;h+=.1){
 const l=skyState(h,10);
 assert(Math.abs(Math.hypot(...l.source)-1)<.000001);
 assert(l.source[1]>0&&l.daylight>=0&&l.daylight<=1);
}
assert(skyState(12).daylight>skyState(6).daylight&&skyState(6).daylight>skyState(22).daylight);
console.log('PASS: '+total+' generated meshes, '+instances+' scene instances, '+peak+' triangles in largest sampled human, zero external runtime dependencies.');
