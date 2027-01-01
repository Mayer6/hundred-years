'use strict';
// Graphics-only regression. Virtual IndexedDB and renderer never open a live
// profile, allocate real textures, write files or schedule browser frames.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function read(name,folder){
 const source=[path.resolve(__dirname,'../src/'+folder+'/'+name+'.js'),
  ...(folder==='core'?[path.resolve(__dirname,'../dev81/src/'+folder+'/'+name+'.js')]:[]),
  path.join(__dirname,name+'.js')].find(x=>fs.existsSync(x));
 assert(source,'Missing '+name);return fs.readFileSync(source,'utf8')
}
const script=read('outfit-budget','graphics');
const Budget=Function(script+';return OutfitBudget')();
const cfg=Object.freeze({era:'tang',environment:'都城',seed:522});
const camera=Object.freeze({x:0,z:0,yaw:0,aspect:1.6,focal:1.44});
const actor=(id,d,extra={})=>Object.freeze({id,age:34,job:2,generation:0,x:0,z:-d,...extra});
const street=Array.from({length:18},(_,i)=>actor('p'+i,1.7+.85*i));
const key=(c,f)=>c.era+'/'+c.seed+'/'+f.id+'g'+f.generation;
const step=()=>new Promise(resolve=>setImmediate(resolve));
const MiB=1048576;
function renderer(){
 const cache=new Map();
 let builds=0,uploads=0,evictions=0,maxBytes=0;
 return {cache,
  mesh(name,build){
   if(cache.has(name))return cache.get(name);
   const g={key:name,bytes:0};
   build(g);assert(g.bytes>0);cache.set(name,g);builds++;return g
  },
  lookup:k=>cache.get(k),
  dropOutfit(k){assert(k.startsWith('actor:outfit:'));if(cache.delete(k))evictions++},
  draw(item){
   if(!item?.mesh)return;
   const {mesh,wardrobe}=item;
   assert.equal(cache.get(mesh.key),mesh,'rendered an already deleted GPU buffer');
   if(wardrobe){
    if(!mesh.outfit){
     assert(wardrobe.width&&wardrobe.height,'missing texture on first upload');
     mesh.bytes+=Math.ceil(wardrobe.width*wardrobe.height*16/3);
     mesh.outfit={};uploads++
    }else assert.equal(wardrobe,true,'CPU atlas retained after texture upload')
   }
   maxBytes=Math.max(maxBytes,[...cache.values()].reduce((a,b)=>a+b.bytes,0))
  },
  get counters(){return {builds,uploads,evictions,maxBytes}}
 }
}
function draw(g,model,lod){
 const triangles=Math.min(model.stats.triangles,lod===1?(model.atlas?640000:220000):lod===.5?80000:18000);
 g.bytes=triangles*(lod===1&&model.atlas?138:114);g.lod=lod;g.triangles=triangles
}
// A three-resident CPU cache models 2K characters whose combined geometry
// and texture are too large to keep decoded at the same time.
function catalogue(list=street,count=3,slow=false){
 const manifest=new Map(),decoded=new Map(),loading=new Map(),reads=[],resolve=[];
 function put(f,revision='v1',triangles=156340,side=2048,config=cfg){
  const k=key(config,f);
  manifest.set(k,{key:k,revision,height:1.72,triangles,vertices:Math.ceil(triangles/2),textureSize:side,bytes:22*MiB});decoded.delete(k)
 }
 list.forEach(f=>put(f));
 function lookup(c,f){
  const k=key(c,f),row=decoded.get(k);
  if(!row)return null;decoded.delete(k);decoded.set(k,row);return row
 }
 function load(c,f){
  const k=key(c,f);
  if(loading.has(k))return loading.get(k);
  const present=lookup(c,f);if(present)return Promise.resolve(present);
  const entry=manifest.get(k);
  if(!entry)return Promise.resolve(null);
  reads.push(k);
  const task=new Promise(done=>{
   function finish(){
    const model={stats:{triangles:entry.triangles},atlas:entry.textureSize?{width:entry.textureSize,height:entry.textureSize}:null};
    const row={...entry,model};
    if(manifest.get(k)?.revision===entry.revision){
     decoded.set(k,row);while(decoded.size>count)decoded.delete(decoded.keys().next().value)
    }
    done(row)
   }
   if(slow)resolve.push(finish);else queueMicrotask(finish)
  }).finally(()=>loading.delete(k));
  loading.set(k,task);return task
 }
 return {key,manifest,decoded,reads,put,lookup,load,resolve,has:(c,f)=>manifest.has(key(c,f)),meta:(c,f)=>manifest.get(key(c,f))}
}
async function show(budget,gpu,list=street,{q=1,photo=null,other=[],c=camera,world=cfg}={}){
 const before=gpu.counters.builds;
 budget.begin(world,c,q,photo,list,other);
 const stats=budget.stats();
 assert(gpu.counters.builds-before<=1,'several large mesh expansions in a single frame');
 const items=[...new Set([...list,...other,...(photo?[photo]:[])])].map(f=>budget.get(f)).filter(x=>x?.mesh);
 if(!photo){
  assert(stats.bytes<=stats.limits.bytes);assert(stats.triangles<=stats.limits.triangles)
 }
 assert(stats.selected<=stats.limits.actors);assert(items.length<=stats.selected);
 assert.equal(items.length,stats.ready);
 assert.equal(new Set(items.map(o=>o.costume.key)).size,items.length,'duplicate resident costumed in this frame');
 for(const slot of items){assert(!slot.costume.model);gpu.draw(slot)}
 assert([...gpu.cache.values()].reduce((a,b)=>a+b.bytes,0)<=Math.max(stats.limits.bytes,stats.bytes),'GPU retention budget exceeded');
 await step();return items
}
async function staticStreet(){
 const old=catalogue(),empty=street.slice(0,9);
 for(let j=0;j<24;j++)await Promise.all(empty.map(f=>old.lookup(cfg,f)||old.load(cfg,f)));
 assert(old.reads.length>9*8,'legacy control did not exercise eviction');
 const lib=catalogue(),gpu=renderer(),b=Budget.create(lib,gpu,draw),copy=structuredClone(street);
 const reverse=street.slice().reverse();
 for(let j=0;j<36;j++)await show(b,gpu,reverse);
 const stable=b.stats(),loaded=lib.reads.length,peak=gpu.counters.maxBytes;
 assert.equal(stable.selected,stable.ready);
 assert(stable.ready>3&&stable.ready<=7);
 assert.equal(lib.reads[0],key(cfg,street[0]),'roster order overrode proximity');
 assert.equal(loaded,stable.ready);
 assert.equal(b.get(street[0]).lod,1);assert.equal(b.get(street[0]).wardrobe,true);
 assert.equal(b.get(street.at(-1)),null);
 assert(!b.get(street[12]));
 lib.decoded.clear();
 for(let j=0;j<90;j++)await show(b,gpu,j%2?reverse:street);
 assert.equal(lib.reads.length,loaded,'a warmed GPU mesh triggered another IndexedDB read');
 assert.equal(gpu.counters.uploads,1,'the 2K texture was uploaded again');
 assert.equal(gpu.counters.builds,stable.ready);
 assert.deepEqual(street,copy);
 const order=lib.reads.slice(),selected=street.filter(f=>b.get(f)?.mesh).map(f=>key(cfg,f));
 for(let j=0;j<50;j++){
  const moved=street.map((f,i)=>actor(f.id,-f.z+(i%2===j%2?.48:-.48)));
  await show(b,gpu,moved);
  assert.deepEqual(moved.filter(f=>b.get(f)?.mesh).map(f=>key(cfg,f)),selected,'distance hysteresis failed')
 }
 assert.deepEqual(lib.reads,order);
 b.reset();assert.equal(gpu.cache.size,0);
 console.log('PASS stationary street, legacy reads in 24 frames',old.reads.length,'scheduled reads',loaded,'foreground peak',Math.round(peak/MiB),'MiB.')
}
async function portraits(){
 const lib=catalogue(),gpu=renderer(),b=Budget.create(lib,gpu,draw);
 const focus=actor('p15',.92,{preview:true}),shelf=street[15],obscured=actor('p7',10,{z:10});
 lib.put(focus,'giant',631001,2048);
 for(let j=0;j<3;j++)await show(b,gpu,street,{q:.7,photo:focus,other:[obscured]});
 const lead=b.get(focus);
 assert.equal(lead.lod,1);assert.equal(lead.costume.revision,'giant');assert(lead.wardrobe);
 assert(b.get(shelf)?.duplicate);assert(!b.get(obscured));
 assert.equal(b.stats().selected,1,'a giant portrait skipped the budget');
 assert.equal(lib.reads.length,1);
 lib.put(focus,'v2',233001,1024);
 await show(b,gpu,street,{photo:focus});assert(!b.get(focus)?.mesh,'drew an earlier revision');
 for(let j=0;j<4;j++)await show(b,gpu,street,{photo:focus});
 assert.equal(b.get(focus).costume.revision,'v2');
 assert(![...gpu.cache.keys()].some(k=>k.includes(':giant:')));
 const photoCopy=actor('p7',2.1),visitor=actor('p7',2.9);
 await show(b,gpu,[photoCopy],{other:[visitor]});
 assert(b.get(visitor)?.duplicate);
 const replacement=actor('p7',2.8,{generation:1});
 await show(b,gpu,[replacement]);
 assert.equal(b.get(replacement),null,'heir inherited a former shape');
 lib.put(replacement,'heir');
 for(let j=0;j<3;j++)await show(b,gpu,[replacement]);
 assert.equal(b.get(replacement).costume.revision,'heir');
 lib.manifest.delete(key(cfg,replacement));
 await show(b,gpu,[replacement]);assert.equal(b.get(replacement),null);
 for(let j=0;j<40;j++)await show(b,gpu,[]);
 assert.equal(gpu.cache.size,0);
 console.log('PASS oversized close-up, preview substitution, revision changes, duplicate suppression, heirs and eviction.')
}
async function transition(){
 const lib=catalogue(street,1,true),gpu=renderer(),b=Budget.create(lib,gpu,draw);
 for(let j=0;j<90;j++)await show(b,gpu,street);
 assert.equal(lib.resolve.length,1,'requested a pending packet again');
 const photo=actor('p13',.86,{preview:true});
 for(let j=0;j<12;j++)await show(b,gpu,street,{photo});
 lib.resolve.shift()();await step();await show(b,gpu,street,{photo});assert.equal(lib.reads.at(-1),key(cfg,photo));
 const fresh={...cfg,seed:777};
 lib.put(photo,'new-world',90000,1024,fresh);await show(b,gpu,[],{photo,world:fresh});
 lib.resolve.shift()();await step();await show(b,gpu,[],{photo,world:fresh});
 assert.equal(b.get(photo),null,'late completion crossed world boundaries');
 lib.resolve.shift()();await step();await show(b,gpu,[],{photo,world:fresh});
 assert.equal(b.get(photo).costume.revision,'new-world');
 const many=catalogue(),low=renderer(),thrifty=Budget.create(many,low,draw);
 for(let j=0;j<24;j++)await show(thrifty,low,street,{q:.7});
 assert.equal(thrifty.stats().ready,4);assert.equal(low.counters.uploads,0);
 for(let j=0;j<24;j++)await show(thrifty,low,street,{q:1.36});
 assert(thrifty.stats().ready>4);assert(low.counters.uploads>0);
 const failure=catalogue(),ordinary=renderer(),retry=Budget.create(failure,ordinary,draw);
 let attempts=0;
 failure.load=()=>{attempts++;return Promise.reject(Error('unavailable'))};
 for(let j=0;j<112;j++)await show(retry,ordinary,[street[0]]);
 assert.equal(attempts,1);
 console.log('PASS one in-flight read, late world responses, quality changes and failed-read backoff.')
}
async function reuse(){
 const lib=catalogue(street,1,true),gpu=renderer(),b=Budget.create(lib,gpu,draw);
 const distant=actor('p0',11),near=actor('p0',2.92);
 await show(b,gpu,[distant]);
 lib.resolve.shift()();await step();await show(b,gpu,[distant]);assert.equal(b.get(distant).lod,.25);
 lib.decoded.clear();
 for(let j=0;j<32;j++){
  await show(b,gpu,[near]);
  assert.equal(b.get(near).lod,.25,'a visible ready mesh was dropped before the upgrade arrived')
 }
 assert.equal(lib.resolve.length,1);lib.resolve.shift()();await step();await show(b,gpu,[near]);
 assert.equal(b.get(near).lod,1);
 const selected=b.get(near).mesh;
 gpu.cache.delete(selected.key);await show(b,gpu,[near]);assert.notEqual(b.get(near).mesh,selected);
 const bad=catalogue(),legacy=renderer();
 delete bad.meta;delete legacy.lookup;
 const simple=Budget.create(bad,legacy,draw);
 for(let i=0;i<24;i++)await show(simple,legacy,[near]);
 assert.equal(simple.get(near).lod,1);assert.equal(bad.reads.length,1);
 console.log('PASS cold LOD upgrade, lost GPU allocation, legacy metadata and preloaded appearance reuse.')
}
// Exercise the production storage queue, binary decoder, 12-row LRU and
// real buildVisitorMesh expansion. A tiny indexed fixture avoids allocating
// 18 full-size textures in every CI job. The stress test above models those.
function memoryStore(){
 const stores=new Map();let reads=0;
 const db={objectStoreNames:{contains:k=>stores.has(k)},createObjectStore:k=>stores.set(k,new Map()),
  transaction(){
   const tx={objectStore:k=>({
    get(key){if(k==='geometry')reads++;return {result:structuredClone(stores.get(k).get(key))}},
    getAll:()=>({result:structuredClone([...stores.get(k).values()])}),
    put(value,key=value.key){stores.get(k).set(key,structuredClone(value));return {result:key}},
    delete(key){stores.get(k).delete(key);return {}}
   })};
   queueMicrotask(()=>tx.oncomplete());return tx
  },close(){}};
 return {get reads(){return reads},open(){const req={result:db};queueMicrotask(()=>{req.onupgradeneeded();req.onsuccess()});return req}}
}
async function storage(){
 const core=read('npc-costumes','core'),idb=memoryStore();
 const make=()=>Function('indexedDB',core+';return {lib:NPCCostumes,build:buildVisitorMesh}')(idb);
 const writer=make().lib;
 const input={positions:Float32Array.of(-.12,0,-.05,.12,0,-.05,0,1.72,.05),
  normals:Float32Array.of(0,0,1,0,0,1,0,0,1),
  indices:Uint32Array.of(0,1,2),colors:Uint8Array.of(12,35,41,27,64,32,61,36,19)};
 for(const actor of street)await writer.install(cfg,actor,input,'街坊');
 const old=make().lib;
 await old.refresh(cfg);
 for(let j=0;j<10;j++)await Promise.all(street.map(f=>old.lookup(cfg,f)||old.load(cfg,f)));
 const baseline=idb.reads;assert(baseline>45,'legacy storage control did not overflow the real LRU');
 const {lib,build}=make(),gpu=renderer();
 const meta=await lib.refresh(cfg);assert.equal(meta.length,street.length);
 assert.equal(lib.meta(cfg,street[0]).height,meta[0].height);
 assert(!lib.meta(cfg,street[0]).model);
 const b=Budget.create(lib,gpu,(g,model,lod)=>{
  const stream={data:[]};build(stream,model,lod);
  g.bytes=stream.data.byteLength+stream.types.byteLength+stream.bones.byteLength;
  assert.equal(g.bytes,114)
 });
 for(let j=0;j<120;j++)await show(b,gpu,street);
 assert.equal(b.stats().ready,7);
 const loads=idb.reads-baseline;assert.equal(loads,7);
 for(const f of street.slice(5))await lib.load(cfg,f);
 const after=idb.reads;assert.equal(lib.lookup(cfg,street[0]),null);
 for(let j=0;j<75;j++)await show(b,gpu,street);
 assert.equal(idb.reads,after);
 const latest=await writer.install(cfg,street[0],input,'新行装');
 await lib.refresh(cfg);await show(b,gpu,street);await show(b,gpu,street);
 assert.equal(b.get(street[0]).costume.revision,latest.revision);
 await writer.remove(latest.key);await lib.refresh(cfg);await show(b,gpu,street);
 assert.equal(b.get(street[0]),null);
 console.log('PASS production IndexedDB queue and archive. Legacy reads over 10 frames',baseline,'scheduled reads over 120 frames',loads)
}
async function ambient(){
 const helper=[path.resolve(__dirname,'social-integration.cjs'),path.resolve(__dirname,'../dev81/tests/social-integration.cjs')].find(x=>fs.existsSync(x));
 assert(helper,'Missing in-memory scene harness.');
 const e=require(helper).make({hash:'#city'}),a=e.app,config=a.state.config,w=a.NPCCostumes;
 const original=e.snapshot(),eligible=a.level.folks.filter(f=>w.key(config,f)),focus=eligible.find(f=>f.id==='p0');
 const input={positions:Float32Array.of(-.12,0,-.05,.12,0,-.05,0,1.72,.05),
  normals:Float32Array.of(0,0,1,0,0,1,0,0,1),
  indices:Uint32Array.of(0,1,2),colors:Uint8Array.of(12,35,41,27,64,32,61,36,19)};
 for(const actor of eligible.slice(0,17))await w.install(config,actor,input,'试衣');
 const dressed=()=>e.view().actors.filter(o=>o.costume);
 e.button('close');a.frame(14);
 const locals=dressed();
 assert(locals.length>0&&locals.length<=7,'wardrobe was missing from the street or exceeded the default budget');
 assert.equal(new Set(locals.map(o=>o.actorId)).size,locals.length);
 assert(locals.some(o=>o.actorId===focus.id&&o.mesh.key.endsWith(':1')&&!o.portrait));
 a.go(focus.x,focus.z+1.75);a.frame(5);e.press('KeyE');a.frame(4);
 assert.equal(dressed().filter(o=>o.actorId===focus.id&&o.portrait).length,1);
 e.press('Escape');a.frame();e.press('KeyM');e.button('city:pick:w1-4');e.button('city:go:w1-4');a.frame(2);
 const guest=a.level.city.actors().find(f=>w.key(config,f));assert(guest,'no market visitor');
 await w.install(config,guest,input,'西市访客');a.go(guest.x,guest.z+1.8);a.frame(8);
 assert.equal(dressed().filter(o=>o.actorId===guest.id).length,1);
 const current=e.snapshot();
 assert.equal(current.digest,original.digest);assert.deepEqual(current.events,original.events);
 assert.deepEqual(a.Sim.score(a.state),a.Sim.score(a.verify(original)));
 console.log('PASS passive local appearance, conversation close-up, remote market visitor and history invariants.')
}
(async()=>{await staticStreet();await portraits();await transition();await reuse();await storage();await ambient()})()
 .catch(e=>{console.error(e);process.exitCode=1});

