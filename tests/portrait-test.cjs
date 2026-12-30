'use strict';
// Execute real worker code with a minimal message loop. Verify byte equality
// between the file:// path and the threaded path, plus stale-message handling.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..','src'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const request=['p0','weaver','tang',9831,2,{speak:1,blink:0}];
const poolSource=read('graphics/portraits.js'),workerSource=read('characters/portrait-worker.js');
const workerFiles=Array.from(workerSource.matchAll(/'((?:\.\.\/[^']+|[\w-]+)\.js)'/g),m=>path.join('characters',m[1]));
const helpers=workerFiles.map(read).join('\n');
const make=(protocol,Worker,available=true)=>{
 const cache=new Map();
 const upload=(key,vertices,materials)=>{
  const mesh={key,vertices,materials};
  cache.set(key,mesh);return mesh
 };
 const pool=Function('location','Worker','Stream','upload','cache',helpers+'\n'+poolSource+'\nreturn portraitPool(upload,k=>cache.get(k));')(
  {protocol},Worker,{request:name=>available&&name==='portrait'},upload,cache
 );
 return {pool,cache}
};
const local=make('file:',class {constructor(){throw Error('Local files must not construct a worker')}});
const reference=local.pool.request(...request);
assert(reference.vertices.length>700000);
assert.equal(reference.materials.length*9,reference.vertices.length);
const delayed=make('file:',undefined,false);
assert.equal(delayed.pool.request(...request),null);
const sent=[],instances=[];
class TestWorker{
 constructor(url){
  assert.equal(url,'src/characters/portrait-worker.js');
  instances.push(this);
  const context=vm.createContext({Float32Array,Uint8Array,self:{postMessage:(data,transfer)=>{
   assert.equal(transfer.length,2);
   this.onmessage({data})
  }}});
  context.importScripts=(...deps)=>deps.forEach(file=>{
   const rel=path.join('characters',file);
   assert(workerFiles.includes(rel));
   vm.runInContext(read(rel),context,{filename:rel})
  });
  vm.runInContext(workerSource,context);
  this.consume=context.self.onmessage;
 }
 postMessage(data){sent.push({data,worker:this})}
 terminate(){this.stopped=true}
}
const remote=make('https:',TestWorker);
for(let i=0;i<20;i++)assert.equal(remote.pool.request(...request),null);
assert.equal(sent.length,1,'Deduplicate neutral pose while in flight');
const deliver=()=>{const next=sent.shift();next.worker.consume({data:next.data})};
deliver();
assert.equal(sent.length,1);
assert.equal(remote.pool.request(...request).key,'actor:portrait:p0_0');
deliver();
assert.deepEqual(remote.pool.request(...request),reference);
assert.equal(sent.length,0);
remote.pool.request('p1','merchant','tang',1822,0,{});
remote.pool.release();
assert(instances[0].stopped);
const count=remote.cache.size;
deliver();
assert.equal(remote.cache.size,count,'Old world must not receive late buffers');
const fallback=make('http:',class {constructor(){throw Error('No Worker support')}});
assert.equal(fallback.pool.request(...request),null);
assert.deepEqual(fallback.pool.request(...request),reference);
fallback.pool.release();local.pool.release();
console.log('PASS: matching local/worker meshes, in-flight deduplication, fallback, and old-world invalidation.');

