'use strict';
// Frozen v0.9.0 provenance, in-memory shader calls and offline replay.
// No existing save, linked identity, downloaded model, GPU or Git required.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),root=path.resolve(__dirname,'..');
const source=name=>fs.readFileSync(path.join(root,'src',name+'.js'),'utf8');
const originalFetch=globalThis.fetch;
let attempts=0;
globalThis.fetch=()=>{attempts++;throw Error('Offline test attempted a network request')};
const {make,fitCurrentCheck}=require('./social-integration.cjs');
const profile=source('core/traveler-profile'),materials=source('graphics/traveler-materials');
const {T,apply,shape,surface,expression}=Function(profile+'\n'+materials+
 '\nreturn {T:TravelerProfile,apply:applyTravelerIdentity,shape:travelerIdentityGLSL,surface:travelerSurfaceGLSL,expression:travelerExpressionGLSL}')();
const clone=v=>JSON.parse(JSON.stringify(v));
// The following deliberately synthetic adult card is not a personal save.
// Both checks were generated with the original e4fc28dabdb9f4feb24be556a8bb98dbd3c0a78a
// simulation and controller, prior to the v2 fields. Keep their field order.
const old=Object.freeze({version:1,name:'测试旅人',style:0,frame:0,age:27,height:168,build:46,
 face:42,chin:57,eyes:41,tilt:59,space:48,nose:64,mouth:54,brow:52,
 skin:3,iris:4,hair:4,tint:2,coat:2,wear:1,pack:0,audio:1,detail:2});
const original={
 version:'hy-1',name:'旧版参数旅程',
 config:{era:'tang',year:618,lat:34.26,lon:108.94,place:'长安里坊',mode:'body',role:'artisan',
  memory:false,system:'农业水利',environment:'都城',seed:283019,weights:[30,20,15,15,10,5,3,2,0],
  worldVersion:1,avatar:'custom',character:old},
 events:[['farm','',0,[0,13.5],0,9],['work','',6,[0,13.5],0,9],['wait',360,9,[0,13.5],0,9]],
 clock:9,camera:[0,13.5,-.13,-.065],goal:'grow',speed:1,digest:'a8e2373b',check:'d0953ea6'
};
// Freeze the shader/card interface independently of the live schema. Each
// key gets a distinct lane; changing the implementation and dropping a
// field from T.facialKeys must not silently reduce test coverage.
const channels={
 trTraits:['face','chin','eyes','tilt'],
 trDetail:['space','nose','mouth','brow'],
 trHeadForm:['faceLength','temple','cheekHeight','cheekVolume'],
 trContour:['midDepth','jawAngle','chinLength','chinDepth'],
 trSilhouette:['forehead','chinWidth','eyeWidth','eyeHeight'],
 trLids:['eyeDepth','innerCorner','lidFold','lowerLid'],
 trBrow:['irisSize','browArch','browLength','browWeight'],
 trNasal:['noseWidth','noseTip','noseLength','noseWing'],
 trVerm:['philtrum','lipUpper','lipLower','lipDepth'],
 trCorners:['lipCurve','cupid'],
 trTint:['warmth','blush','lipTint','roughness'],
 trMarks:['freckles','undereye','beard','liner']
};
const fields=Object.values(channels).flat(),newFields=fields.slice(8),lanes='xyzw';
const uniformNames=[...Object.keys(channels),'trBuild','trCoif','trSkin','trIris','trHair'];
const cacheKeys=p=>[T.bodyKey(p),T.headKey(p),T.kitKey(p)];
const toUniforms=p=>{
 const values={},record=(k,...r)=>{
  assert(!Object.hasOwn(values,k),'duplicate upload '+k);assert(r.every(Number.isFinite),'non-finite uniform '+k);
  assert(r.every(v=>typeof v==='number'));values[k]=r
 };
 const gl={uniform3f:record,uniform4f:record};
 apply(gl,Object.fromEntries(uniformNames.map(name=>[name,name])),p);
 assert.deepEqual(Object.keys(values).sort(),[...uniformNames].sort());
 for(const [k,a] of Object.entries(values))assert.equal(a.length,['trSkin','trHair','trIris'].includes(k)?3:4);
 return values
};
function rangeOf(v){return Object.fromEntries(fields.map(k=>[k,v]))}
function groupOf(p){
 return [p.style,p.frame*3+Math.min(2,Math.floor(p.face/34)),
  Math.floor(p.skin/2)*2+(p.chin>=50?1:0),p.hair,p.coat]
}
function versions(){
 assert.equal(fields.length,46);assert.equal(new Set(fields).size,46);
 assert.deepEqual([...T.facialKeys].sort(),fields.slice().sort());
 assert.deepEqual([...T.advancedKeys].sort(),newFields.slice().sort());
 assert.deepEqual(Object.keys(old).slice(2),T.legacyKeys);
 assert.deepEqual(T.copy(old),old);assert.notStrictEqual(T.copy(old),old);
 assert.equal(T.encode(old),encodeURIComponent(JSON.stringify(old)));
 assert.deepEqual(T.decode(T.encode(old)),old);assert(T.valid(old));
 const disk=new Map(),store={setItem:(k,v)=>disk.set(k,v),getItem:k=>disk.get(k)??null};
 assert(T.save(old,store));const bytes=[...disk.values()][0];assert.equal(bytes,JSON.stringify(old));
 const upgraded=T.upgrade(T.last(store));
 assert.equal(upgraded.version,2);assert(T.valid(upgraded));assert.deepEqual(T.upgrade(upgraded),upgraded);
 for(const k of T.legacyKeys)assert.equal(old[k],upgraded[k]);
 assert.equal(upgraded.name,old.name);assert.deepEqual(T.last(store),old);assert.equal(disk.size,1);
 assert.equal([...disk.values()][0],bytes,'upgrading mutated local card storage');
 const joined={...old,faceLength:31},forgot={...upgraded};delete forgot.forehead;
 for(const bad of [joined,forgot,{...old,version:2},{...upgraded,version:1},
    {...upgraded,version:3},{...upgraded,photo:'private'},{...upgraded,beard:NaN}]){
  assert(!T.valid(bad));assert.throws(()=>T.upgrade(bad));assert(!T.save(bad,store));
  assert.equal([...disk.values()][0],bytes)
 }
 const wire=T.encode(upgraded),exported=JSON.stringify(T.copy(upgraded),null,2);
 assert(wire.length<=2400);assert(Buffer.byteLength(exported)<=4096);
 assert.deepEqual(T.decode(wire),upgraded);assert.deepEqual(JSON.parse(exported),upgraded);
 assert(T.save(upgraded,store));assert.deepEqual(T.last(store),upgraded);
 console.log('PASS: original v1 card, unmodified storage, v2 upgrade and export, strict version/schema separation.')
}
function shaderLanes(){
 const shader=[shape,surface].join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'');
 const declared=new Set([...shader.matchAll(/uniform\s+vec4\s+([^;]+);/g)].flatMap(m=>m[1].split(',').map(x=>x.trim())));
 assert(expression.includes(shape));assert.match(shape,/\btrSculpt\(p,n,mat,masculine\)/);
 for(const moduleName of ['graphics/character-stage','graphics/renderer']){
  const stage=source(moduleName);
  assert(stage.includes('travelerExpressionGLSL')&&stage.includes('trShape(')&&stage.includes('applyTravelerIdentity('),moduleName)
 }
 assert(source('graphics/surfaces').includes('travelerSurfaceGLSL'));
 assert(source('graphics/character-stage').includes('travelerSurfaceGLSL'));
 const raw=T.upgrade(old);
 const base={...raw,...rangeOf(50),frame:1,wear:2,name:'测试旅人甲'};
 for(const [group,keys] of Object.entries(channels)){
  assert(declared.has(group),'undeclared GLSL uniform '+group);
  keys.forEach((key,index)=>{
   const name=group+'.'+lanes[index];
   assert(shader.includes(name),key+' is sent but never read in the shader');
   assert.deepEqual(T.specs[key],[0,100]);assert(T.caps[key]?.length);
   for(const style of [0,1]){
    const card={...base,style},natural=toUniforms(card);
    let prior=-Infinity;
    for(const n of [0,1,25,49,50,51,75,99,100]){
     const edited={...card,[key]:n},values=toUniforms(edited),observed=values[group][index];
     assert(T.valid(edited));assert(observed>=-1&&observed<=1&&observed>prior,'flat or non-monotonic '+name);
     prior=observed;
     const differences=[];
     for(const [k,v] of Object.entries(values))for(let i=0;i<v.length;i++)
      if(v[i]!==natural[k][i])differences.push(k+'.'+lanes[i]);
     assert.deepEqual(differences,n===50?[]:[name],key+' leaked into an unrelated lane');
     if(n!==50)assert.notEqual(T.visual(card),T.visual(edited),key+' missing from preview cache');
     assert.deepEqual(cacheKeys(edited),cacheKeys(card),key+' triggered an unrelated geometry rebuild')
    }
    for(const invalid of [-1,101,1.1,null,'50',Infinity])assert(!T.valid({...card,[key]:invalid}))
   }
  })
 }
 for(const frame of [0,1])for(const style of [0,1]){
  const p={...old,frame,style};
  const legacy=toUniforms(p),migrated=toUniforms(T.upgrade(p));
  assert.deepEqual(legacy,migrated,'v1 appearance must match the editor upgrade, including under-eye and eyeliner defaults');
  for(const extreme of [0,100]){
   const v={...base,...rangeOf(extreme),frame,style};
   assert(T.valid(v));toUniforms(v);
   const renamed={...v,name:'乙'};
   assert.deepEqual(toUniforms(v),toUniforms(renamed));assert.deepEqual(cacheKeys(v),cacheKeys(renamed));
   assert.equal(T.visual(v),T.visual(renamed))
  }
 }
 toUniforms(null);
 console.log('PASS: 46 independent live GLSL lanes, nine samples per style, finite extrema and name-independent uploads.')
}
function randomize(){
 const locked=T.keys.filter(k=>!fields.includes(k));
 for(const frame of [0,1])for(const style of [0,1]){
  const source={...T.upgrade(old),style,frame,pack:1,wear:2,eyes:19},copy=clone(source);
  assert.equal(T.presets.length,6);
  const variants=new Set();
  for(let index=0;index<6;index++){
   const p=T.preset(source,index);assert(T.valid(p));assert.equal(p.version,2);
   for(const key of ['name',...locked])assert.equal(p[key],source[key],'preset replaced '+key);
   assert.deepEqual(p,T.preset(p,index));variants.add(T.visual(p));toUniforms(p)
  }
  assert.equal(variants.size,6);assert.deepEqual(source,copy);
  for(const n of [-1,6,'0',NaN,1.2])assert.throws(()=>T.preset(source,n));
  for(const k of fields){
   const choices=new Set();
   for(let seed=1;seed<=17;seed++){
    const q=T.vary(source,[k,k],seed);assert.deepEqual(q,T.vary(source,[k],seed));
    assert(T.valid(q));choices.add(q[k]);assert.equal(q.name,source.name);
    for(const key of T.keys)if(key!==k)assert.equal(q[key],source[key],k+' altered '+key)
   }
   if(frame===1||k!=='beard')assert(choices.size>1,'local variation never changes '+k)
  }
  assert.deepEqual(T.vary(source,['unrecognized','__proto__'],777),source);
  assert.deepEqual(source,copy)
 }
 let maxSize=0;
 for(let i=0;i<1024;i++){
  const seed=Math.imul(i,0x9e3779b1)>>>0,frame=i%2,style=i>>>1&1;
  const p=T.random(seed,{frame,style});assert(T.valid(p));assert.equal(p.frame,frame);assert.equal(p.style,style);
  assert.equal(p.version,2);assert.deepEqual(p,T.random(seed,{frame,style}));
  assert.deepEqual(T.decode(T.encode(p)),p);toUniforms(p);assert.deepEqual(T.group(p),groupOf(p))
 }
 const astral='𠮷'.repeat(14);
 for(const name of [astral,'张'.repeat(13)+'𠮷','Émile 李·7','e\u0301']){
  const p={...T.upgrade(old),...rangeOf(100),name};
  const text=T.encode(p);maxSize=Math.max(maxSize,text.length);
  assert(text.length<=2400&&Buffer.byteLength(JSON.stringify(p,null,2))<=4096);
  assert.deepEqual(T.decode(text),p);assert.equal(T.cleanName(name),name.normalize('NFC'))
 }
 assert(!T.nameValid(astral+'甲'));assert.equal(T.cleanName(astral+'甲'),astral);
 for(const malformed of ['%', '%E0%A4%A', '%ED%A0%80', 'x'.repeat(2401),encodeURIComponent('[]')])assert.equal(T.decode(malformed),null);
 console.log('PASS: 6 face presets, 4 style/frame combinations, targeted variation, 1,024 seeds and Unicode boundary.',maxSize)
}
async function protocol(){
 const calls=[],storage=new Map(),reply=body=>({ok:true,status:200,text:async()=>JSON.stringify(body)});
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const token='ba'.repeat(16),window={navigator:{onLine:true},fetch:async(url,opts)=>{
  const path=url.split('/').at(-1),body=opts.body?JSON.parse(opts.body):null;
  calls.push({path,body});
  if(path==='permit')return reply({v:1,token});
  if(path==='submit')return reply({v:1,accepted:true});
  if(path==='model')return reply({v:1,algorithm:'categorical-v1',minimum:24,heads:[[],[],[],[]]});
  throw Error('unexpected request to mock transport')
 }};
 const R=Function('window','localStorage','crypto','setTimeout','clearTimeout','fetch',
  profile+'\n'+source('core/research')+';return Research')(
  window,localStorage,{getRandomValues:a=>a.fill(17)},()=>0,()=>{},window.fetch);
 const {validate,recordValid}=await import(pathToFileURL(path.join(root,'server/worker/index.js')).href);
 const updated=T.upgrade(old);
 assert.deepEqual(T.group(old),[0,1,3,4,2]);assert.deepEqual(T.group(updated),T.group(old));
 for(const k of T.keys){
  if(['style','frame','face','chin','skin','hair','coat'].includes(k))continue;
  for(const n of T.specs[k]){
   const v={...updated,[k]:n};assert(T.valid(v));assert.deepEqual(T.group(v),T.group(old),k+' entered the research group')
  }
 }
 for(const style of [0,1])for(const frame of [0,1])for(const face of [0,33,34,67,68,100])
  for(const chin of [49,50])for(let skin=0;skin<=5;skin++){
   const p={...updated,style,frame,face,chin,skin};
   assert.deepEqual(T.group(p),groupOf(p));assert(recordValid([3,...T.group(p),1]))
  }
 R.shape(old);R.shape(updated);R.activate();await R.flush();
 assert(!calls.length&&!storage.size);
 R.approve();R.shape(updated);await R.flush();assert(!calls.length);
 R.activate();
 const altered={...updated,name:'𠮷'.repeat(14),age:41,eyes:81,tilt:17,build:96};
 for(const k of newFields)altered[k]=100;
 R.shape(old);R.shape(updated);R.shape(altered);
 for(const invalid of [{...updated,photo:'secret'},{...old,faceLength:70},{...updated,name:'<bad>'},
    {model:{positions:[99]},name:'private'},null])R.shape(invalid);
 const rows=[[3,0,1,3,4,2,3]];
 assert.deepEqual(R.review().map(x=>x.values),rows);
 assert.deepEqual(JSON.parse(storage.get(R.queue)).bins,rows);
 await R.flush();
 assert.deepEqual(calls,[{path:'permit',body:{v:1,consent:1}},
   {path:'submit',body:{v:1,consent:1,token,rows}},{path:'model',body:null}]);
 assert(validate(calls[1].body));assert(!validate({...calls[1].body,character:updated}));
 assert(!validate({...calls[1].body,rows:[[...rows[0],altered.name]]}));
 const transmitted=JSON.stringify(calls);
 for(const word of [old.name,altered.name,'private','secret',...newFields,storage.get(R.permission)])
  assert(!transmitted.includes(word),'unexpected data in research packet');
 R.withdraw();R.shape(updated);await R.flush();
 assert.equal(calls.length,3);assert(!storage.has(R.queue));
 console.log('PASS: v1 and v2 share the same coarse research fields. The local estimator accepts only the expected packet.')
}
function sourcePacket(app,character){
 const config={...clone(original.config),character:clone(character)},s=app.Sim.create(config);
 return fitCurrentCheck(app,{version:'hy-1',name:'本地虚构旅人',config:s.config,events:[],clock:9,
  camera:[0,13.5,-.13,-.065],goal:'grow',speed:1,digest:app.fingerprint(s)})
}
function replay(){
 const file=clone(original),e=make(),a=e.app,T=a.TravelerProfile;
 const restored=a.verify(file);
 assert.equal(restored.day,369);assert.equal(restored.age,28);
 assert.equal(a.Sim.score(restored).total,4.28);assert.deepEqual(restored.config.character,old);
 assert.equal(a.fingerprint(restored),original.digest);
 a.openPacket(file);assert.deepEqual(a.state,restored);
 assert.deepEqual(e.snapshot().config,original.config);assert.equal(e.snapshot().digest,original.digest);
 assert(a.save('one'));const saved=a.read('one');assert.deepEqual(saved.config.character,old);
 assert.equal(saved.config.character.version,1);assert.deepEqual(a.verify(saved),restored);
 assert.equal(JSON.stringify(saved.config.character),JSON.stringify(old));
 assert(!a.Research.review().length);
 e.button('fork:1');assert.equal(a.ops.length,1);assert.equal(a.state.day,6);
 assert.deepEqual(a.state.config.character,old);assert.deepEqual(a.read('fork').config.character,old);
 assert.deepEqual(a.read('fork').events,original.events);assert.equal(a.Sim.score(a.state).total,3.97);
 a.apply('work');assert(a.state.liveAction);a.step(3*86400000);a.step(360*86400000);
 assert.deepEqual(a.Sim.score(a.state),a.Sim.score(restored));assert.deepEqual(a.verify(e.snapshot()),a.state);
 assert.equal(e.snapshot().digest,original.digest);assert.deepEqual(file,original);
 const wrong=clone(original);wrong.config.character=T.upgrade(old);
 assert.throws(()=>a.verify(wrong),'changing a stored v1 card in-place must fail the original checksum');
 assert.throws(()=>a.verify(fitCurrentCheck(a,wrong)),'a valid-looking replacement must not bypass the simulation digest');
 const unversioned=clone(original);delete unversioned.check;
 assert.deepEqual(a.verify(unversioned),restored);
 const upgraded=T.upgrade(old);
 const edits=[old,upgraded,{...upgraded,...rangeOf(0)},{...upgraded,...rangeOf(100),style:1,frame:1},
  ...T.presets.map((_,n)=>T.preset(upgraded,n))];
 const scores=[];
 for(const [index,card] of edits.entries()){
  const scene=make(),app=scene.app,packet=sourcePacket(app,card),before=clone(packet);
  app.openPacket(packet);assert.deepEqual(app.state.config.character,card);
  assert.equal(app.state.age,old.age);assert.equal(app.state.day,0);
  assert.equal(app.Research.review().length,0,'restoring an appearance should not record a new creation');
  const checkpoints=[app.Sim.score(app.state)],points=[0];
  for(const [id,arg] of original.events){
   if(id==='wait')app.step(arg*86400000);
   else{app.apply(id,arg);const days=app.Sim.liveDuration(id,arg);if(days)app.step(days*86400000)}
   checkpoints.push(app.Sim.score(app.state));points.push(app.ops.length)
  }
  assert.deepEqual(app.Sim.score(app.state),a.Sim.score(restored));
  const replayed=scene.snapshot();assert.deepEqual(app.verify(replayed),app.state);
  scene.button('fork:'+points[1]);assert.deepEqual(app.state.config.character,card);
  assert.deepEqual(app.Sim.score(app.state),checkpoints[1]);
  app.apply('work');app.step(3*86400000);app.step(360*86400000);assert.deepEqual(app.Sim.score(app.state),checkpoints[3]);
  app.step(80*360*86400000);assert(app.state.dead);app.apply('wait',app.Sim.END-app.state.day);assert.equal(app.state.day,app.Sim.END);
  checkpoints.push(app.Sim.score(app.state));assert.deepEqual(app.verify(scene.snapshot()),app.state);
  assert.deepEqual(packet,before);
  if(index)assert.deepEqual(checkpoints,scores[0],'face settings affected economic outcome');
  scores.push(checkpoints)
 }
 console.log('PASS: unmodified e4fc28d save checks, old and new branch restoration and unchanged scores.',scores.length,'cards')
}
async function run(){
 versions();shaderLanes();randomize();await protocol();replay();assert.equal(attempts,0)
}
run().catch(error=>{console.error(error.stack?.slice(0,1300));process.exitCode=1})
 .finally(()=>{globalThis.fetch=originalFetch});
