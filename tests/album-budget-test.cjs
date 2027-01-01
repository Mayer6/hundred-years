'use strict';
// node --max-old-space-size=384 tests/album-budget-test.cjs
// Exercise the real renderer, portrait pool, cache and GL handle accounting.
// This isolated file:// test estimates resource bytes, not FPS or driver RAM.
// Build the two real bind poses once. Reuse their CPU arrays under different
// album keys so rapid paging does not require generating dozens of heads.
const assert=require('node:assert/strict');
const {makeGLProbe}=require('./stream-endurance.cjs');
const MiB=1024**2,mb=n=>+(n/MiB).toFixed(2);
const {read}=makeGLProbe();
const source=names=>names.map(read).join('\n');
const face=Function(source(['core/math','graphics/geometry','characters/crowd','characters/traits','characters/coiffure','characters/armour',
 'characters/portrait','characters/facial-rig'])+'\nreturn {makeFaceBind,bakeFaceLayer,faceMotionGLSL,hash}')();
const makeRenderer=Function('Map','location','matchMedia','Stream','faceMotionGLSL','makeFaceBind',
 'bakeFaceLayer','innerWidth','innerHeight','devicePixelRatio',
 source(['core/math','core/npc-costumes','graphics/geometry','graphics/atmosphere','graphics/textures',
 'graphics/real-materials','graphics/traveler-materials','graphics/illustration','graphics/materials','graphics/surfaces','graphics/optics',
 'graphics/foot-contact','graphics/crowd-stream','graphics/portraits','characters/humans',
 'graphics/renderer'])+'\nreturn renderer');
const seed=face.hash(0,618729),samples={};
for(const art of ['anime','natural'])samples[art]=face.makeFaceBind('weaver','tang',seed,37,art);
assert(samples.anime.mesh.pendants?.length,'The portrait sample must include moving ornaments');
const bytesOf=mesh=>mesh.vertices.byteLength+mesh.materials.byteLength+mesh.uvs.byteLength+
 mesh.ids.byteLength+512*mesh.rows*6*8; // Six RGBA16F layers.
const handles=m=>[m.vao,m.b,m.mat,m.uv,m.samples,m.delta];
function expandedSample(){
 // Valid large allocation shape, still within the portrait builder's 105k
 // triangle and 256-row ceilings. Pad rigid triangles; keep all sample IDs.
 const source=samples.anime.mesh,count=104000*3,mesh={...source,rows:256};
 assert(source.ids.length<count);
 for(const [name,n] of [['vertices',9],['materials',1],['uvs',2],['ids',1]]){
  const old=source[name],data=new old.constructor(n*count);
  data.set(old);
  if(name!=='ids')for(let i=old.length;i<data.length;i+=old.length)
   data.set(old.subarray(0,data.length-i),i);
  mesh[name]=data
 }
 return {mesh,bind:samples.anime.bind}
}
const expanded=expandedSample();
let speechPixels=null;
function speechLayer(bind,index){
 assert.equal(bind,samples.anime.bind);
 assert.equal(index,0);
 return speechPixels??=face.bakeFaceLayer(bind,index)
}
function exercise(coarse){
 const p=makeGLProbe(),quality=coarse?1:1.24,mode=coarse?'touch':'desktop';
 const maxFaces=coarse?2:3,limit=(coarse?38:58)*MiB;
 let extra=false,frames=0,builds=0;
 const renderer=makeRenderer(p.WatchMap,{protocol:'file:'},()=>({matches:coarse}),
  {request:name=>name==='portrait'},face.faceMotionGLSL,
  (job,era,who,age,style)=>{builds++;return extra?expanded:samples[style]},
  speechLayer,coarse?820:1280,coarse?1180:720,1);
 const gpu=renderer({getContext:()=>p.gl}),fixed=p.bytes;
 const allocatedHandles=()=>[...p.live].filter(h=>h.bytes>0);
 const fixedHandles=allocatedHandles();
 const street={x:0,y:1.57,z:1.6,yaw:0,pitch:0,focal:1.44,style:'anime'};
 const idle=n=>{
  for(let i=0;i<n;i++){
   p.nextFrame('street');gpu.render(street,[],++frames/24,9,0,1)
  }
 };
 idle(1);
 const streetBytes=p.bytes;
 let overhead=null,maxFaceBytes=0;
 const alive=m=>handles(m).every(h=>p.live.has(h));
 const gone=m=>handles(m).every(h=>!p.live.has(h));
 function show(id,age=37,art='anime'){
  p.nextFrame(mode+' / '+id+' / '+age+' / '+art);
  const old=[...p.cache?.values()||[]];
  const m=gpu.portrait(id,'weaver','tang',seed,age,art);
  const sample=extra?expanded:samples[art],size=bytesOf(sample.mesh);
  assert(m&&m.delta&&m.samples&&m.done.length===6);
  assert.equal(m.bytes,size,'Face size must include its expression texture');
  assert.equal(m.bytes,handles(m).reduce((sum,h)=>sum+h.bytes,0));
  assert.equal(m.delta.bytes,512*m.rows*6*8);
  assert(alive(m));assert.equal(p.cache.get(m.key),m);
  for(const prev of old){
   if(p.cache.has(prev.key))assert(alive(prev),'Partially released a live face');
   else assert(gone(prev),'Removed a cache key without disposing all its GL handles')
  }
  const bytes=[...p.cache.values()].reduce((sum,o)=>sum+o.bytes,0);
  maxFaceBytes=Math.max(maxFaceBytes,bytes);
  assert(p.cache.size<=maxFaces,mode+' exceeded the per-device face count before render');
  assert(bytes<=limit,mode+' exceeded the byte ceiling before render');
  const shot={...street,focusAt:1.5,focal:6.4,style:art,headshot:true,moonlit:frames%2===0};
  const scene=[{mesh:m,portrait:true,person:true,art,eyeY:1.55,x:0,y:0,z:0,
   rot:Math.sin(frames*.1),expression:[.36,.14,-.12,.32]}];
  scene.speaker=scene[0];p.checkVisible(scene);
  const calls=p.draws;gpu.render(shot,scene,++frames/24,9,0,quality);
  assert(p.draws>calls);p.checkVisible(scene);
  overhead??=p.bytes-bytes;
  assert.equal(p.bytes,overhead+bytes,'Orphaned GPU allocation while browsing');
  // A post-allocation eviction could appear correct at frame boundaries but
  // would still exceed the working budget between upload and draw.
  assert(p.peakBytes<=overhead+limit,'Peak exceeded the limit during upload');
  return m
 }
 // One distinct key per frame for longer than the 24-frame periodic sweep.
 // Check the count limit independently from the second, byte-limited pass.
 const small=bytesOf(samples.anime.mesh);
 assert(small*maxFaces<=limit,'Update the stress sample to isolate the count limit');
 const first=show('p0');
 for(let i=1;i<25;i++){
  show('p'+i);
  assert.equal(p.cache.size,Math.min(i+1,maxFaces))
 }
 assert(gone(first));assert.equal(p.peakCache,maxFaces);
 const burstPeak=p.peakBytes;
 assert.equal(burstPeak,overhead+maxFaces*small,'Brief over-allocation during the rapid paging burst');
 // Same person, styles and dates. Reuse the active entry, refresh its LRU,
 // and then evict the older entry once a different age enters the album.
 const anime=show('p0'),natural=show('p0',37,'natural');
 assert.notEqual(anime,first);assert.notEqual(anime.key,natural.key);
 assert.equal(show('p0'),anime);assert(alive(natural));
 const older=show('p0',67);
 assert.notEqual(older.key,anime.key);assert(alive(anime));
 if(coarse)assert(gone(natural));
 else{assert(alive(natural));show('p1');assert(gone(natural));assert(alive(anime))}
 // Large, conforming uploads must hit the byte ceiling before the count
 // ceiling. No ticks elapse between the renderer's allocation and our checks.
 extra=true;
 const big=bytesOf(expanded.mesh),fit=Math.floor(limit/big);
 assert(fit>0&&fit<maxFaces);
 for(let i=0;i<5;i++)show('p'+(40+i));
 assert.equal(p.cache.size,fit);extra=false;
 const last=show('p0');
 idle(150);assert(gone(last));assert.equal(p.cache.size,0);
 assert.equal(p.bytes,streetBytes,'Street retained a face, lens or close shadow');
 const reloaded=show('p0');assert.notEqual(reloaded,last);
 assert(gone(last)&&alive(reloaded));
 // Warm only speech, using a real nonzero expression chart from the bind
 // pose. Check that reusing the mesh writes to the new texture in place.
 const previousBytes=p.bytes,requests=builds;
 assert(reloaded.done.every(n=>n===0));
 for(let i=0;i<4&&!reloaded.done[0];i++)assert.equal(show('p0'),reloaded);
 assert.equal(reloaded.done[0],1);assert(speechPixels?.some(n=>n!==0));
 assert.equal(builds,requests);assert.equal(p.bytes,previousBytes);
 gpu.clear();assert(gone(reloaded));assert.equal(p.cache.size,0);
 assert.equal(p.meshBytes,0);assert.equal(p.bytes,fixed);
 // Renderer-wide shader programs and the main shadow map outlive a scene.
 assert.equal(allocatedHandles().length,fixedHandles.length);
 for(const h of fixedHandles)assert(p.live.has(h),'Unexpected replacement of persistent GL resources');
 console.log({mode,frames,builds,triangles:samples.anime.mesh.ids.length/3,burstPeakMiB:mb(burstPeak),
  maxFaces:p.peakCache,maxFaceMiB:mb(maxFaceBytes),peakMiB:mb(p.peakBytes),streetMiB:mb(streetBytes),clearedMiB:mb(p.bytes)})
}
exercise(false);exercise(true);
console.log('PASS: album count and byte limits, style/age isolation, LRU, idle eviction, reopening, speech upload and release.');
