'use strict';
// Original geometry -> transparent plates -> actual editor calibration ->
// hull -> export. No canvas, browser, input image or project save required.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const root=[path.join(__dirname,'../src'),path.join(__dirname,'../dev81/src')].find(p=>fs.existsSync(path.join(p,'core/math.js')));
function read(file){
 const local=path.join(__dirname,path.basename(file)+'.js');
 return fs.readFileSync(fs.existsSync(local)?local:path.join(root,file+'.js'),'utf8')
}
const head='characters/sample-views';
const source=['core/math','graphics/geometry','graphics/packed-geometry','core/traveler-profile','characters/traveler-body',
 'characters/traveler-gear','characters/natural-head',head].map(read).join('\n');
function generate(n){
 const samples=Function(source+';return SampleViews')(),progress=[];
 const frames=samples.build(n,(f,label)=>{assert(f>=0&&f<=1&&f>=(progress.at(-1)??0));assert(label);progress.push(f)});
 assert.equal(progress[0],0);assert.equal(progress.at(-1),1);assert(progress.length>=6);
 for(const bad of [0,-2,24.5,NaN,Infinity,1025,'82',null])assert.throws(()=>samples.build(bad));
 assert.throws(()=>samples.build(128,'progress'));return frames
}
if(!isMainThread){
 const frames=generate(workerData);parentPort.postMessage(frames,frames.map(f=>f.pixels.buffer))
}
function worker(n){
 return new Promise((resolve,reject)=>{
  const w=new Worker(__filename,{workerData:n});w.on('error',reject);w.on('message',resolve);
  w.on('exit',status=>{if(status)reject(Error('Sample worker exited with '+status))})
 })
}
function validate(frames,n){
 assert.deepEqual(frames.map(f=>f.angle),[0,90,180,-90,33]);
 assert.equal(new Set(frames.map(f=>f.pixels.buffer)).size,5);
 const bounds=frames.map(f=>{
  const p=f.pixels;
  assert(p instanceof Uint8ClampedArray);assert.equal(p.length,n*n*4);
  assert.equal(f.width,n);assert.equal(f.height,n);
  let x0=n,y0=n,x1=0,y1=0,cover=0,edge=0,skin=0,dark=0,red=0;
  for(let i=0;i<n*n;i++){
   const j=4*i,alpha=p[j+3];
   if(!alpha){assert.equal(p[j]+p[j+1]+p[j+2],0);continue}
   if(alpha<255)edge++;if(alpha<128)continue;
   const x=i%n,y=Math.floor(i/n),r=p[j],g=p[j+1],b=p[j+2];
   x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);cover++;
   if(r>152&&g>90&&r>g&&g>b)skin++;if(r+g+b<227)dark++;if(r>85&&r>g*1.8&&r>b*1.4)red++
  }
  assert(x0>0&&y0>0&&x1<n-1&&y1<n-1,'clipped');
  assert(cover>.045*n*n&&cover<.23*n*n&&edge>n&&skin>n&&dark>n&&red>n*.23);
  assert(Math.abs((y1-y0+1)/n-.938)<.012);
  return {x0,y0,x1,y1,cover}
 });
 assert.equal(new Set(bounds.map(b=>b.y0)).size,1);assert.equal(new Set(bounds.map(b=>b.y1)).size,1);
 for(const [a,b] of [[0,2],[1,3]]){
  assert(Math.abs(bounds[a].cover-bounds[b].cover)<n*.08);
  assert(Math.abs(bounds[a].x0+bounds[b].x1-(n-1))<=1);
  const p=frames[a].pixels,q=frames[b].pixels;
  let errors=0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if((p[(y*n+x)*4+3]>=128)!==(q[(y*n+n-1-x)*4+3]>=128))errors++;
  assert(errors<n*.1,'opposite views use inconsistent registration')
 }
 console.log('PASS: five orthographic views, centred common axis, visible boots and hair, coverage and colour.',bounds.map(b=>b.cover))
}
function calibrate(frames,n){
 // Mount the real editor with only the no-paint path. UI behaviour and
 // file input are tested separately by reference-views-test.cjs.
 const {mount}=Function(read('ui/reference-views')+';return ReferenceViews')();
 const node=()=>({ownerDocument:doc,dataset:{},setAttribute(){},addEventListener(){},getContext:()=>null,
  replaceChildren(c){c.parentNode=this},querySelector:node,querySelectorAll:()=>[]});
 const doc={createElement:node};let status;
 const editor=mount(node(),{onChange:(count,ready)=>status={count,ready}});
 editor.load(frames);assert.deepEqual(status,{count:5,ready:true});
 const aligned=editor.frames(n);assert.equal(aligned.length,5);
 for(let j=0;j<5;j++){
  assert.equal(aligned[j].angle,frames[j].angle);
  const p=frames[j].pixels,q=aligned[j].pixels;
  for(let i=3;i<p.length;i+=4)assert.equal(p[i]>=128,q[i]===255)
 }
 editor.reset();assert.equal(editor.frames().length,0);
 return aligned
}
async function test(){
 const code=read(head);assert(!/\b(?:fetch|XMLHttpRequest|document|window|indexedDB|localStorage)\b/.test(code));
 const plates=await worker(384);validate(plates,384);
 const aligned=calibrate(plates,384);
 const repeat=generate(384);
 for(let j=0;j<5;j++)assert(Buffer.from(plates[j].pixels).equals(Buffer.from(repeat[j].pixels)));
 const {M,N}=Function(read('characters/visual-hull')+'\n'+read('core/npc-costumes')+';return {M:MultiHull,N:NPCCostumes}')();
 const counts=[];
 for(const resolution of [96,144,208,280]){
  const mesh=M.build(aligned,{resolution,height:1.74,align:false});
  const checked=N.check(mesh),b=checked.stats;
  assert(Math.abs(b.height-1.74)<1e-5);assert(b.width>.51&&b.width<.63);assert(b.depth>.36&&b.depth<.49);
  assert(b.triangles>(counts.at(-1)||6000));counts.push(b.triangles);
  const packet=N.encode(checked,'本地示范'),copy=N.decode(packet);assert.deepEqual(copy.model,checked)
 }
 console.log('PASS: worker transfer, deterministic full render, editor, archive and increasing reconstruction detail.',counts)
}
if(isMainThread)test().catch(e=>{console.error(e.stack?.slice(0,1000));process.exitCode=1});
