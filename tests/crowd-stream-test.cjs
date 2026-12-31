'use strict';
// Node-only integration fixture. Exercise the real builder and worker import
// list, including revision suffixes, the four transferred arrays and races.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const base=path.dirname(__dirname);
const src=path.join(base,'src');
const file=name=>fs.readFileSync(path.join(src,name),'utf8');
const streamSource=file('graphics/crowd-stream.js');
const workerSource=file('characters/crowd-worker.js');
const deps=['core/math.js','graphics/geometry.js','characters/crowd.js','characters/traits.js','characters/coiffure.js','characters/armour.js','characters/humans.js'];
const shared=deps.map(file).join('\n'),version='?v=fixture-238';
const factory=Function('location','Worker','assetQuery','upload','lookup','mesh','setTimeout','clearTimeout',
  shared+'\n'+streamSource+'\nreturn {queue:makeCrowdStream(upload,lookup,mesh),Geometry}');
const actor=(id,lod=0,d=2,priority=false,job='weaver',seed=9831)=>[id,job,'tang',seed,lod,d,priority];
const instances=[],mail=[];
class TestWorker{
 constructor(url){
  assert.equal(url,'src/characters/crowd-worker.js'+version);
  instances.push(this);
  const self={location:{search:version},postMessage:(data,list)=>{
   if(data.error)throw Error(data.error);
   assert.equal(list.length,4);
   for(const [i,key] of ['vertices','materials','bones','uvs'].entries())assert.equal(list[i],data[key].buffer);
   this.onmessage({data})
  }};
  const context=vm.createContext({self,Float32Array,Uint8Array});
  context.importScripts=(...names)=>{
   const stripped=names.map(n=>{
    assert(n.endsWith(version),'worker dependency lacks asset revision');
    return path.posix.normalize(path.posix.join('characters',n.slice(0,-version.length)))
   });
   assert.deepEqual(stripped,deps);
   for(const n of stripped)vm.runInContext(file(n),context,{filename:n})
  };
  vm.runInContext(workerSource,context);
  this.consume=self.onmessage;
 }
 postMessage(data){mail.push({data,worker:this})}
 terminate(){this.stopped=true}
}
function setup(protocol,Worker){
 const cache=new Map(),calls=[],timers=new Map(),touches=[];
 let sequence=0;
 const upload=(key,vertices,materials,bones,uvs)=>{
   const m={key,vertices,materials,bones,uvs};
   cache.set(key,m);calls.push(key);
   assert(vertices.length>0&&vertices.length===9*materials.length);
   assert.equal(bones.length,materials.length);
   assert(bones.every(i=>i>0&&i<=14));
   if(!key.startsWith('actor:far:'))assert.equal(uvs.length,2*materials.length);
   return m
 };
 const mesh=(key,generate)=>{
   if(cache.has(key))return cache.get(key);
   const g=new Geometry(123);generate(g);
   return upload(key,new Float32Array(g.data),new Uint8Array(g.types),new Uint8Array(g.bones),
     g.uvs?new Float32Array(g.uvs):null)
 };
 const lookup=key=>{if(cache.has(key))touches.push(key);return cache.get(key)};
 const {queue,Geometry}=factory({protocol},Worker,version,upload,lookup,mesh,
   action=>{timers.set(++sequence,action);return sequence},i=>timers.delete(i));
 const frame=(...actors)=>{
   queue.begin();
   const start=calls.length;
   const result=actors.map(args=>queue.request(...args));
   queue.end();queue.end();
   const elevated=calls.slice(start).filter(key=>!key.startsWith('actor:far:'));
   assert(elevated.length<=1,'multiple high-detail synchronous builds in a frame');
   return result
 };
 return {queue,frame,cache,calls,timers,touches}
}
const nearest=actor('p0'),middle=actor('p1',1,12,false,'farmer',429),second=actor('p2',0,4.6,false,'merchant',109);
let forbidden=0;
const local=setup('file:',class {constructor(){forbidden++;throw Error('must stay on the local path')}});
const opening=local.frame(middle,second,nearest,nearest);
assert(opening.every(m=>m.key.startsWith('actor:far:')));
assert.equal(opening[2],opening[3]);
const reference=local.cache.get('actor:face:p0');
assert(reference&&!local.cache.has('actor:body:p1'));
assert.equal(local.frame(nearest,middle)[0],reference);
assert(local.cache.has('actor:body:p1'));
assert(!local.cache.has('actor:face:p2'),'superseded subject was upgraded');
assert.equal(local.frame(actor('p1',0,1,false,'farmer',429))[0].key,'actor:body:p1');
assert(local.cache.has('actor:face:p1'),'upgrade did not complete');
assert.equal(local.frame(actor('p1',2,36,false,'farmer',429))[0].key,'actor:far:p1');
assert(local.touches.includes('actor:face:p0'),'renderer hit was not marked seen');
local.frame(actor('p0',2,41));assert.equal(forbidden,0);
const atOnce=setup('http:',undefined);
const priority=atOnce.frame(actor('p0',0,1,true),actor('p1',1,11,true,'farmer',429));
assert.equal(priority[0].key,'actor:face:p0');assert.equal(priority[1].key,'actor:far:p1');
assert.equal(atOnce.cache.size,2);atOnce.frame(middle);assert(atOnce.cache.has('actor:body:p1'));
const deliver=()=>{const event=mail.shift();assert(event);event.worker.consume({data:event.data})};
const remote=setup('https:',TestWorker);
for(let i=0;i<5;i++)remote.frame(second,middle,nearest);
assert.equal(instances.length,1);assert.equal(mail.length,1);assert.equal(mail[0].data.key,'actor:face:p0');
assert(!remote.cache.has('actor:face:p0'),'worker upgrade ran synchronously');
const first=mail[0];
first.worker.onmessage({data:{...first.data,number:999,vertices:null}});
assert.equal(remote.timers.size,1,'unrelated message canceled a live request');
deliver();assert.equal(remote.timers.size,0);
assert.deepEqual(remote.frame(middle,nearest)[1],reference);
assert.equal(mail[0].data.key,'actor:body:p1');deliver();
assert.deepEqual(remote.cache.get('actor:body:p1'),local.cache.get('actor:body:p1'));
remote.frame(second);assert.equal(mail.length,1);
remote.frame(actor('p2',2,55,false,'merchant',109));deliver();
assert(!remote.cache.has('actor:face:p2'),'an off-screen resident consumed a high-detail upload');
remote.frame(second);assert.equal(mail.length,1);
const previous=instances[0];remote.queue.release();assert(previous.stopped);
const count=remote.cache.size;deliver();assert.equal(remote.cache.size,count,'late result survived world release');
assert.equal(remote.timers.size,0);
remote.frame(second);assert.equal(instances.length,2);
previous.onerror({preventDefault(){}});assert(!instances[1].stopped,'previous worker broke the new session');
const timeout=[...remote.timers.values()][0];timeout();
assert(instances[1].stopped);remote.frame(second);
assert(remote.cache.has('actor:face:p2'),'timeout did not recover through a local build');
const after=remote.calls.length;deliver();assert.equal(remote.calls.length,after);
const broken=setup('http:',class {constructor(){throw Error('no worker support')}});
broken.frame(middle);assert(broken.cache.has('actor:body:p1'));
const malformed=setup('https:',TestWorker);
malformed.frame(middle);
const reply=mail.shift();
reply.worker.onmessage({data:{...reply.data,vertices:new Float32Array(27),materials:new Uint8Array(3),
  bones:new Uint8Array(2),uvs:new Float32Array(6)}});
assert(!malformed.cache.has('actor:body:p1'),'incomplete bone stream uploaded');
malformed.frame(middle);assert(malformed.cache.has('actor:body:p1'));
for(const {queue,timers} of [local,atOnce,remote,broken,malformed]){
 queue.release();assert.equal(timers.size,0)
}
assert.equal(mail.length,0);
// The same person's appearance must update at a birthday, even when the
// job, seed and household have not changed and the old mesh is still hot.
const aging=setup('file:',null);
for(const style of ['natural','anime']){
 const age63=[...actor('p2',0,1.4,true,'farmer',2174131259),style,63];
 const age64=[...age63.slice(0,-1),64];
 const old=aging.frame(age63)[0],next=aging.frame(age64)[0];
 assert.notEqual(old.key,next.key);
 assert.notDeepEqual(old.vertices,next.vertices);
 assert.equal(aging.frame(age63)[0],old);
 assert.equal(old.materials.includes(7),style==='anime')
}
aging.queue.release();
console.log('PASS: actor priority, single-frame local budget, worker parity, transfers, eviction, stale jobs and fallback.');
