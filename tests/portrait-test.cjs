'use strict';
// Compare the true file:// and worker paths, including the compact morph
// delta planes. No browser, network, driver or external fixtures are needed.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..','src'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const request=['p0','weaver','tang',9831];
const poolSource=read('graphics/portraits.js'),workerSource=read('characters/portrait-worker.js');
const workerFiles=Array.from(workerSource.matchAll(/'((?:\.\.\/[^']+|[\w-]+)\.js)'/g),m=>path.join('characters',m[1]));
const helpers=workerFiles.map(read).join('\n');
function make(protocol,Worker,available=true){
 const cache=new Map();
 const upload=(key,vertices,materials,bones,uvs,ids,rows,toolSpan,pendants)=>{
  const mesh={key,vertices,materials,uvs,ids,rows,toolSpan,pendants,done:new Uint8Array(6),targets:[]};
  cache.set(key,mesh);return mesh
 };
 const add=(m,i,pixels)=>{
  assert.equal(m.done[i],0,'A shape was sent twice');
  assert.equal(pixels.length,m.rows*512*4);
  assert(pixels.every(Number.isFinite));
  assert(pixels.some(v=>v!==0));
  m.targets[i]=pixels;m.done[i]=1
 };
 const pool=Function('location','Worker','Stream','upload','cache','add',helpers+'\n'+poolSource+
  '\nreturn portraitPool(upload,k=>cache.get(k),add);')(
   {protocol},Worker,{request:name=>available&&name==='portrait'},upload,cache,add);
 return {pool,cache}
}
const local=make('file:',class {constructor(){throw Error('Local files must not create a worker')}});
const reference=local.pool.request(...request);
assert(reference.vertices.length>700000);
assert.equal(reference.materials.length*9,reference.vertices.length);
assert.equal(reference.ids.length,reference.materials.length);
assert(reference.rows>0&&reference.rows<257);
for(let n=0;n<16;n++)assert.equal(local.pool.request(...request),reference);
assert(reference.done.every(Boolean));
assert.equal(local.cache.size,1);
assert.equal(make('file:',undefined,false).pool.request(...request),null);
const sent=[],instances=[];
class TestWorker{
 constructor(url){
  assert.equal(url,'src/characters/portrait-worker.js');
  instances.push(this);
  const context=vm.createContext({Float32Array,Uint8Array,Uint16Array,self:{postMessage:(data,transfer)=>{
   assert(!data.error,data.error);
   assert.equal(transfer.length,data.index===-1?4:1);
   this.onmessage?.({data})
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
assert.equal(sent.length,1,'Deduplicate rest pose while in flight');
const deliver=()=>{const next=sent.shift();next.worker.consume({data:next.data})};
deliver();
for(let i=0;i<6;i++){
 const mesh=remote.pool.request(...request);
 assert.equal(mesh.key,'actor:portrait:p0_rig');
 assert.equal(sent.length,1);
 assert.equal(sent[0].data.index,i);
 for(let j=0;j<3;j++)assert.equal(remote.pool.request(...request),mesh);
 assert.equal(sent.length,1,'Repeated request duplicated an expression');
 deliver();
 assert.equal(mesh.done[i],1);
}
assert.deepEqual(remote.pool.request(...request),reference);
assert.equal(sent.length,0);
// Alternate styles on the same live worker and file-backed cache. The
// eye material, pendants, deformation texture and geometry must all switch.
const shot=[...request,37,'anime'];
const styled=local.pool.request(...shot);
assert.equal(styled.key,'actor:portrait:p0_rig37a');
assert(styled.materials.includes(7)&&!reference.materials.includes(7));
assert.equal(styled.pendants.length,8);
assert.equal(remote.pool.request(...shot),null);
assert.equal(sent[0].data.style,'anime');
assert.equal(remote.pool.request(...request),remote.cache.get(reference.key));
deliver();assert(!remote.cache.has(styled.key),'Obsolete style was uploaded');
assert.equal(remote.pool.request(...shot),null);deliver();
for(let i=0;i<6;i++){
 const m=remote.pool.request(...shot);
 assert.equal(sent[0].data.index,i);deliver();
 assert.equal(m.done[i],1)
}
for(let i=0;i<16;i++)local.pool.request(...shot);
assert(styled.done.every(Boolean));
const other=remote.pool.request(...shot);
for(const k of ['vertices','materials','uvs','ids','done'])assert.deepEqual(other[k],styled[k]);
for(let i=0;i<6;i++)assert.deepEqual(other.targets[i],styled.targets[i]);
assert.deepEqual(JSON.parse(JSON.stringify(other.pendants)),styled.pendants);
assert.equal(remote.cache.size,2);
assert.equal(local.pool.request(...request),reference);
remote.pool.request('p1','merchant','tang',1822);
remote.pool.suspend();deliver();
assert.equal(remote.cache.size,2,'A closed portrait consumed GPU resources');
remote.pool.request('p1','merchant','tang',1822);
const obsolete=instances[0].onerror;
remote.pool.release();
assert(instances[0].stopped);
const count=remote.cache.size;
deliver();
assert.equal(remote.cache.size,count,'Old world received late buffers');
remote.pool.request('p2','monk','tang',123);
obsolete({preventDefault(){}});
assert.equal(instances.length,2);
assert(!instances[1].stopped,'An old worker error terminated its replacement');
deliver();assert(remote.cache.has('actor:portrait:p2_rig'));
remote.pool.release();
const fallback=make('http:',class {constructor(){throw Error('No Worker support')}});
assert.equal(fallback.pool.request(...request),null);
const back=fallback.pool.request(...request);
assert.deepEqual(back.vertices,reference.vertices);
assert.deepEqual(back.ids,reference.ids);
fallback.pool.release();local.pool.release();
const motion=Function(read('characters/facial-rig.js')+'\nreturn faceMotion')();
let blinking=false,talking=false,looking=false;
for(let i=0;i<1000;i++){
 const [jaw,blink,look,mood]=motion(i/90,733,13,3.7);
 assert(jaw>=0&&jaw<=1&&blink>=0&&blink<=1&&Math.abs(look)<=1&&mood>0&&mood<=1);
 if(jaw>.23)talking=true;if(blink>.87)blinking=true;if(Math.abs(look)>.14)looking=true;
 if(i/90>3.7)assert.equal(jaw,0);
 assert.equal(motion(i/90,42,-9,5,true)[0],0);
 assert(motion(i/90,42,-9,5)[3]<0)
}
assert(blinking&&talking&&looking);
console.log('PASS: matching local and worker bind meshes, six complete delta planes, continuous facial controls, deduplication, fallback and world invalidation.');
