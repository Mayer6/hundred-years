'use strict';
// node --max-old-space-size=384 tests/stream-endurance.cjs [--worker]
// Exercise the shipping game, builders, cache and upload/eviction paths. The GL
// stand-in tracks handles and byte lengths only. Neither FPS nor driver memory
// can be measured this way. No browser, packages, server or network required.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const read=id=>fs.readFileSync(path.resolve(__dirname,'../src',id+'.js'),'utf8');
// Keep the accounting state private to each caller. Imported probes stop
// before setting up a game, scheduling a worker or starting the 10k route.
function makeFixture(endurance){
const start=performance.now(),MiB=1024**2, mb=n=>+(n/MiB).toFixed(2);
let frame=0,section='startup',far=false,seen=0,cells,cache,peakCells=0,peakCache=0;
let originBuilds=0,originFar=0,cellBuilds=0,farCells=new Set(),uploads=0,maxUpload=0;
let gpuBytes=0,meshBytes=0,peakBytes=0,peakMeshBytes=0,peakFrame=0,draws=0,checks=0,disposed=0;
const built=new Map(),freed=new Map(),snapshots=[],farFrames=[],loads=[],stages=new Set(),talkFrames=new Set();
const nil=()=>{}, totals=new Map(),live=new Set();
const kind=k=>k.startsWith('lod:')?k.split(':')[1]:k.startsWith('avatar:')?'avatar':k.startsWith('actor:portrait:')?'portrait':k.startsWith('actor:')?'people':'base';
const inc=(map,k,n=1)=>map.set(k,(map.get(k)||0)+n);
class WatchMap extends Map {
 set(k,v){
  super.set(k,v);
  if(v&&v.vao&&v.b){
   cache=this;v.vao.key=k;peakCache=Math.max(peakCache,this.size);
   inc(built,kind(k));inc(totals,kind(k),v.b.bytes+(v.mat?.bytes||0));
  }else if(Array.isArray(v)&&v.landmarks){
   cells=this;peakCells=Math.max(peakCells,this.size);cellBuilds++;
   if(k==='0/0'){originBuilds++;if(far)originFar++}
  }
  return this
 }
 delete(k){if(this===cache)inc(freed,kind(k));return super.delete(k)}
}
const create=type=>{const handle={type,bytes:0};live.add(handle);return handle};
function valid(h){if(!h||!live.has(h))throw Error('Dead GL resource at frame '+frame+' ('+section+'): '+h?.type+' '+h?.key)}
function allocate(h,n){
 valid(h);assert(Number.isSafeInteger(n)&&n>=0);
 gpuBytes+=n-h.bytes;
 if(h.type==='buffer'){
  meshBytes+=n-h.bytes;uploads++;maxUpload=Math.max(maxUpload,n);peakMeshBytes=Math.max(peakMeshBytes,meshBytes)
 }
 h.bytes=n;
 if(gpuBytes>peakBytes){peakBytes=gpuBytes;peakFrame=frame}
}
function dispose(h){
 if(!h)return;
 valid(h);gpuBytes-=h.bytes;if(h.type==='buffer')meshBytes-=h.bytes;
 live.delete(h);disposed++;
}
let vao=null,buf=null,tex=null,rb=null;
const gl={
 ACTIVE_UNIFORMS:1,FRAMEBUFFER_COMPLETE:2,MAX_TEXTURE_SIZE:3,RGBA8:4,DEPTH_COMPONENT24:5,RGBA16F:6,
 getParameter:()=>8192,getInternalformatParameter:()=>[4,2],getShaderParameter:()=>true,
 getProgramParameter:(p,id)=>id===1?0:true,checkFramebufferStatus:()=>2,
 createVertexArray(){return Object.assign(create('vao'),{attrs:[]})},
 bindVertexArray(h){if(h)valid(h);vao=h},
 bindBuffer(_,h){if(h)valid(h);buf=h},
 bufferData(_,data){allocate(buf,data.byteLength)},
 bufferSubData(_,offset,data,start,n){
  valid(buf);assert(start+n<=data.length&&offset+n*4<=buf.bytes);
  assert(data.subarray(start,start+n).every(Number.isFinite))
 },
 vertexAttribPointer(i){valid(vao);valid(buf);vao.attrs[i]=buf},
 bindTexture(_,h){if(h)valid(h);tex=h},
 texStorage2D(_,levels,format,w,h){assert(levels>=1);let bytes=0;for(let j=0;j<levels;j++)bytes+=(format===6?8:4)*(w>>j)*(h>>j);allocate(tex,bytes)}, // D24 assumed 4-byte storage.
 texSubImage2D(_,level,x,y,w,h,format,type,data){
  valid(tex);assert.equal(x,0);assert(8*w*(y+h)<=tex.bytes);
  assert.equal(data.length,w*h*4);assert(data.every(Number.isFinite))
 },
 bindRenderbuffer(_,h){if(h)valid(h);rb=h},
 renderbufferStorageMultisample(_,n,f,w,h){allocate(rb,4*n*w*h)},
 bindFramebuffer(_,h){if(h)valid(h)},
 useProgram:valid,
 drawArrays(_,first,n){
  draws++;if(!vao)return;
  valid(vao);valid(vao.attrs[0]);
  if(vao.attrs[0].bytes<(first+n)*36)throw Error('Vertex overrun');
  if(vao.attrs[4]){valid(vao.attrs[4]);assert(vao.attrs[4].bytes>=first+n)}
  if(vao.attrs[6]){valid(vao.attrs[6]);assert(vao.attrs[6].bytes>=2*(first+n))}
  if(vao.attrs[5]){valid(vao.attrs[5]);assert(vao.attrs[5].bytes>=8*(first+n))}
  if(vao.attrs[3]){valid(vao.attrs[3]);if(vao.attrs[3].bytes<first+n)throw Error('Material overrun')}
 },
 drawArraysInstanced(_,first,n,count){draws++;valid(vao);valid(vao.attrs[0]);assert(count*16<=vao.attrs[0].bytes)}
};
for(const type of ['Buffer','Texture','Renderbuffer','Framebuffer','Program','Shader','VertexArray']){
 gl['create'+type]??=()=>create(type.toLowerCase());gl['delete'+type]=dispose
}
for(const name of ('vertexAttrib2f uniformMatrix4fv generateMipmap shaderSource compileShader attachShader linkProgram texParameteri framebufferTexture2D drawBuffers readBuffer enableVertexAttribArray vertexAttribDivisor vertexAttribIPointer enable disable viewport clear uniform1f uniform2f uniform3f uniform4f uniform1i uniform3fv uniform4fv activeTexture framebufferRenderbuffer blitFramebuffer blendFunc depthMask').split(' '))gl[name]=nil;
if(!endurance)return {
 gl,WatchMap,live,read,checkVisible,
 nextFrame(label){frame++;section=label},
 get cache(){return cache},get bytes(){return gpuBytes},get meshBytes(){return meshBytes},
 get peakBytes(){return peakBytes},get peakCache(){return peakCache},get draws(){return draws}
};
const canvas2=new Proxy({},{get:(o,k)=>o[k]||nil}),elements=new Map();
const document={querySelectorAll:()=>[],addEventListener:nil,
 createElement:()=>({remove:nil}),
 head:{append(el){loads.push(el.src);queueMicrotask(()=>el.onload())}},
 getElementById(id){
  if(!elements.has(id))elements.set(id,{classList:{toggle:nil,add:nil,remove:nil},getContext:type=>type==='webgl2'?gl:canvas2,
   dataset:{},firstChild:{setAttribute:nil},style:{},setAttribute:nil,focus:nil,replaceChildren:nil,
   querySelectorAll:()=>[],addEventListener:nil,hidden:false,width:640,height:480});
  return elements.get(id)
 }
};
function snapshot(name){
 const categories={},byKind={};
 for(const [key,m] of cache){
  const group=kind(key);
  categories[group]=(categories[group]||0)+1;
  byKind[group]=(byKind[group]||0)+m.b.bytes+(m.mat?.bytes||0)
 }
 const row={name,frame,cells:cells.size,meshes:cache.size,meshMiB:mb(meshBytes),imagesMiB:mb(gpuBytes-meshBytes),
  totalMiB:mb(gpuBytes),live:live.size,gen:cellBuilds,origin:originBuilds};
 snapshots.push(row);
 if(['conversation','far idle','return','cleared'].includes(name)){
  console.log(name,Object.fromEntries(Object.keys(categories).map(k=>[k,[categories[k],mb(byKind[k])]])))
 }
}
function checkVisible(list){
 for(const {mesh:m,expression} of list){
  if(!m||cache.get(m.key)!==m)throw Error('Stale reference '+m?.key+' at '+frame+' '+section);
  valid(m.vao);valid(m.b);if(m.mat)valid(m.mat);if(m.uv)valid(m.uv);if(m.rig)valid(m.rig);checks++;
  if(m.key.startsWith('actor:portrait:')&&list.speaker){
   valid(m.delta);valid(m.samples);assert(expression.every(Number.isFinite));
   if(m.done.every(Boolean))talkFrames.add(expression.slice(0,3).map(x=>x.toFixed(1)).join('/'))
  }
  if(m.key.startsWith('lod:'))stages.add(kind(m.key));
  if(far&&/^(lod:town:|lod:market|actor:|lod:harbor)/.test(m.key))throw Error('Distant town mesh: '+m.key)
 }
 seen++;
}
const modules=['core/math','core/research','core/traveler-profile','core/npc-costumes','core/local-avatar','graphics/outfit-budget','ui/avatar-library','ui/workbench','ui/research-panel','characters/cropped-hair','characters/natural-head','characters/traveler-body','characters/traveler-gear','characters/traveler-head','graphics/real-materials','graphics/traveler-materials','graphics/character-stage','ui/traveler-view','scenes/avenue-life','scenes/capital-dressing','scenes/market-lanes','core/history','core/counsel','core/chronicle','core/court','core/population','core/contact-world','core/society','ui/geography','ui/population','ui/world-panel','scenes/changan','scenes/wards','scenes/monuments','scenes/quarter','ui/city','core/simulation','core/resident-data','core/branch-state','core/stream','audio/resident-voice','ui/neighbors','ui/inquiry','ui/portrait-view','graphics/geometry','graphics/atmosphere','graphics/textures','graphics/illustration','graphics/materials','graphics/surfaces','graphics/optics','graphics/rain','graphics/foot-contact','graphics/crowd-stream','graphics/portraits','graphics/renderer','characters/body','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/generations','characters/recollections','characters/carry-props','characters/neighborhood-conversation','characters/facial-rig','characters/world-model','characters/residents','characters/lost-property','characters/traffic','characters/pursuit','scenes/carriage','scenes/parcel','scenes/pouch','characters/humans','characters/attire','characters/portrait','characters/dialogue','scenes/architecture','scenes/horizon','scenes/landmarks','scenes/foliage','scenes/town','scenes/market','scenes/farm','scenes/rooms','scenes/wilderness','scenes/harbor','scenes/world','game'];
const code=modules.map(read).join('\n');
// Optional second path executes the actual worker handler in an isolated
// function, with a four-frame message delay. Never construct a real Worker.
const workerMode=process.argv.includes('--worker'),mailbox=[];
let deliveries=0,crowdJobs=0,workerStops=0;
class SimWorker{
 constructor(url){
  const file=url.split('?')[0];assert.match(file,/^src\/characters\/(portrait|crowd)-worker\.js$/);
  const crowd=file.endsWith('crowd-worker.js');
  const source=read(file.slice(4,-3));
  const imports=Array.from(source.matchAll(/'((?:\.\.\/[^']+|[\w-]+)\.js)'/g),m=>path.join('characters',m[1].slice(0,-3)));
  assert(imports.length>0);
  const self={postMessage:(data,transfer)=>{
   assert(!data.error,data.error);assert.equal(transfer.length,data.uvs?4:1);
   if(crowd)crowdJobs++;else deliveries++;this.onmessage({data})
  }};
  Function('self','importScripts',imports.map(read).join('\n')+'\n'+source)(self,nil);
  this.consume=self.onmessage
 }
 postMessage(data){mailbox.push({at:frame+4,worker:this,data})}
 terminate(){this.stopped=true;workerStops++}
}
function pump(){
 while(mailbox.length&&mailbox[0].at<=frame){
  const {worker,data}=mailbox.shift();
  if(!worker.stopped)worker.consume({data})
 }
}
// The controller now verifies save readback before leaving the world.
// An inert setItem mock would simulate storage failure, not normal exit.
const testSlots=new Map(),testStorage={getItem:k=>testSlots.get(k)??null,setItem:(k,v)=>testSlots.set(k,v)};
const app=Function('Map','document','window','localStorage','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout','crypto','location','matchMedia','checkVisible','Worker',
 'const innerWidth=1920,innerHeight=1080,devicePixelRatio=1;function paint(){}\n'+code+`
 return {
 async start(){
   Research.approve();await enterGame(Sim.create({...custom,seed:24000036,role:'artisan'}));
   const render=gpu.render;
   gpu.render=(cam,list,...args)=>{checkVisible(list);render(cam,list,...args);checkVisible(list)};
   return level.stops
 },
 frame(n,x,z,yaw,velocity,talk,weather){
   const dt=talk?.04:.05;
   skyMode=weather;hour=11;
   Object.assign(cam,{x,z,yaw,vx:velocity,vz:0,feet:0,y:level.river(x,z)?.81:1.57});
   if(talk){
     if(!conversation)framing(level.folks[0]);
     portraitTime+=dt;
   }else{
     if(conversation)framing();
     elapsed+=dt;
     nearest();if(n%5===0)drawMap($('mini'),true);
   }
   drawFrame(talk?0:dt);
 },
 finish(){home()}
 }`)(WatchMap,document,{addEventListener:nil},testStorage,nil,nil,nil,nil,
 {getRandomValues:v=>{v[0]=24000036;return v}},{protocol:workerMode?'https:':'file:'},()=>({matches:false}),checkVisible,workerMode?SimWorker:undefined);
async function run(){
 const stops=await app.start();
 const phase=async(name,n,location,{talk=false,rain=false,distant=false}={})=>{
  section=name;far=distant;
  for(let i=0;i<n;i++){
   frame++;pump();
   const [x,z,yaw=0,velocity=0]=location(i/n,i);
   if(far)farCells.add(Math.round(x/256)+'/'+Math.round(z/256));
   app.frame(frame,x,z,yaw,velocity,talk,rain?'rain':'sun');
   if(far&&i>120)farFrames.push(meshBytes);
   if(i%6===0)await Promise.resolve();
  }
  snapshot(name)
 };
 await phase('market',400,u=>[0,13.5-12*u,.5*Math.sin(u*6),3.8]);
 await phase('conversation',240,()=>[0,12.3],{talk:true});
 await phase('market walk',360,u=>[.1,-20+35*u,Math.PI,3.8]);
 await phase('home',360,u=>[-8.24,17,6.28*u],{rain:true});
 await phase('workshop',240,u=>[-8.24,7,6.28*u],{rain:true});
 await phase('farm',420,u=>[-15,42.9,6.28*u]);
 await phase('harbor',420,u=>[32+22*u,0,Math.PI/2,3.8],{rain:true});
 await phase('mountain hut',280,u=>[stops[7][0],stops[7][1]+3.6,6.28*u]);
 await phase('old tree',280,u=>[stops[8][0],stops[8][1]-3.65,6.28*u]);
 // A long camera sweep followed by twenty distinct 256 m cells. Waypoints
 // intentionally cross cell corners and test negative coordinate rounding.
 await phase('leave',500,u=>[90+505*u,76,Math.PI/2,6.7]);
 for(let j=0;j<20;j++){
  const X=2+(j%10),Z=j<10?1:-3;
  await phase('far '+j,240,u=>[X*256+82+12*u,Z*256+73+6*Math.sin(6.28*u),6.28*u,3.8],{distant:true});
 }
 await phase('far idle',1100,()=>[11*256+87,-3*256+75],{distant:true});
 await phase('reopen',160,()=>[0,12.3],{talk:true});
 await phase('return',440,u=>[0,13.5,.4*Math.cos(u*6.28)]);
 const imagesAt=tag=>snapshots.find(s=>s.name===tag).imagesMiB;
 assert(imagesAt('reopen')>imagesAt('far idle'),'The lens must work again after eviction');
 assert.equal(imagesAt('return'),imagesAt('market'),'Second conversation retained images');
 assert.equal(frame,10000);assert.equal(seen,2*frame);
 for(const key of ['town','market','room','farm','harbor','wild'])assert(stages.has(key),key);
 assert(talkFrames.size>=4);assert(farCells.size>=20);
 const idle=snapshots.find(s=>s.name==='far idle');
 const idleOverhead=+(idle.imagesMiB-snapshots[0].imagesMiB).toFixed(2);
 app.finish();snapshot('cleared');
 assert.equal(loads.length,new Set(loads).size);
 if(workerMode){assert(deliveries>=14);assert(crowdJobs>20);assert.equal(workerStops,2)}
 assert.equal(cache.size,0);assert.equal(meshBytes,0);
 console.table(snapshots.filter((s,i)=>!s.name.startsWith('far ')||[10,15,20,25,29,30].includes(i)));
 console.log({frames:frame,workerMode,deliveries,crowdJobs,workerStops,idleLensMiB:idleOverhead,objectsChecked:checks,draws,peakCache,peakCells,cellBuilds,originBuilds,originFar,
  farCells:farCells.size,farResidentMeshMiB:[mb(Math.min(...farFrames)),mb(Math.max(...farFrames))],
  uploads,maxUploadMiB:mb(maxUpload),peakMeshMiB:mb(peakMeshBytes),peakTotalMiB:mb(peakBytes),peakFrame,
  talkFrames:talkFrames.size,disposed,remaining:[...live].map(h=>[h.type,mb(h.bytes)]),
  loads:loads.length,uniqueLoads:new Set(loads).size,seconds:+((performance.now()-start)/1000).toFixed(2),
  maxRssMiB:+(process.resourceUsage().maxRSS/1024).toFixed(1)});
 console.table([...built].map(([k,n])=>({category:k,created:n,expired:freed.get(k)||0,uploadedMiB:mb(totals.get(k))})));
 assert.equal(originFar,0);assert(peakCells<=12);
 assert.equal(idleOverhead,0,'Unused lens render targets were retained');
}
run().catch(e=>{console.error(section,frame,e);process.exitCode=1});
}
module.exports={makeGLProbe:()=>makeFixture(false)};
if(require.main===module)makeFixture(true);
