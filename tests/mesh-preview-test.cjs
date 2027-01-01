'use strict';
// Node.js, no DOM/GL dependency. The instrumented canvas verifies the actual
// draw sequence, transforms, resources and pointer events. A real GL driver
// is still needed to evaluate shading and compile the GLSL.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function load(name,variable,vp){
 const file=['../src/characters','../src/graphics','../dev81/src/characters','../dev81/src/graphics','.']
  .map(dir=>path.resolve(__dirname,dir,name+'.js')).find(f=>fs.existsSync(f));
 assert.ok(file,'Missing source '+name);
 return Function('Projector', (vp?'const ViewProjection=Projector;':'')+fs.readFileSync(file,'utf8')+';return '+variable)(vp)
}
const projection=load('view-projection','ViewProjection');
const MeshPreview=load('mesh-preview','MeshPreview',projection),MultiHull=load('visual-hull','MultiHull');
function picture(angle){
 const w=96,pixels=new Uint8ClampedArray(w*w*4);
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
  const wide=angle===90?8:14,d=Math.abs(x-47.5);
  if(d<(y<17?7:wide)&&!(y>56&&d<3&&angle===0))
   pixels.set(y<17?[66,37,21,255]:[165,121,75,255],4*(x+w*y))
 }
 return {width:w,height:w,angle,pixels}
}
const mesh=MultiHull.build([picture(0),picture(90)],{resolution:56});
assert.ok(mesh.stats.triangles>1000);
function mock({shadow=true,compile=true}={}){
 let next=0,currentFbo=null,activeVA=null,currentProgram=null,buffers=new Map(),ids=new Set(),passes=[],raf=new Map();
 const code=[],updates=[],attrs=new Map(),pointers=new Set(),listeners=new Map();
 const fresh=kind=>{const item={kind,n:++next};ids.add(item);return item};
 const constants=new Map();
 const gl=new Proxy({
  deleteResource(v){assert.ok(ids.delete(v),'Resource must be released once')},
  getShaderParameter(){return compile},getShaderInfoLog(){return 'TEST'},
  shaderSource(id,s){code.push(s);assert.match(s,/^#version 300 es\n/);assert.match(s,/void main\s*\(/)},
  getProgramParameter(){return true},getParameter(){return 4096},
  checkFramebufferStatus(){return shadow?gl.FRAMEBUFFER_COMPLETE:0},
  useProgram(p){currentProgram=p;if(p)p.uniforms??={}},
  bindFramebuffer(_,fbo){currentFbo=fbo},
  bindVertexArray(vao){activeVA=vao},
  bindBuffer(target,b){
   buffers.set(target,b);
   if(target===gl.ELEMENT_ARRAY_BUFFER&&activeVA)activeVA.ebo=b
  },
  bufferData(target,data){const v=buffers.get(target);v.length=data.length;v.data=data.slice()},
  bufferSubData(target,offset,data,start=0,length=data.length){
   const v=buffers.get(target);assert.ok(ids.has(v));assert.equal(target,gl.ARRAY_BUFFER);
   assert.equal(offset%4,0);assert.ok(start+length<=data.length&&offset/4+length<=v.length);
   assert.equal(v.data.BYTES_PER_ELEMENT,4);v.data.set(data.subarray(start,start+length),offset/4);
   updates.push({buffer:v,offset,length})
  },
  vertexAttribPointer(slot,n,type,normalized){
   assert.equal(n,slot===4?2:3);assert.equal(normalized,slot===2);assert.equal(type,slot===2?gl.UNSIGNED_BYTE:gl.FLOAT);
   assert.equal(buffers.get(gl.ARRAY_BUFFER).data.BYTES_PER_ELEMENT,slot===2?1:4)
  },
  getUniformLocation(program,name){return {program,name}},
  drawArrays(which,first,count){
   assert.equal(activeVA,null);assert.equal(currentFbo,null);assert.equal(which,gl.TRIANGLES);
   if(count===6){passes.push({kind:'brush',...currentProgram.uniforms});return}
   assert.equal(count,3);passes.push({kind:'stage',...currentProgram.uniforms})
  },
  drawElements(which,count,type,offset){
   assert.ok(ids.has(activeVA.ebo));assert.equal(activeVA.ebo.length,count);
   assert.equal(type,activeVA.ebo.data.BYTES_PER_ELEMENT===4?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT);assert.equal(offset,0);
   passes.push({kind:currentFbo?'light':which===gl.TRIANGLES?'body':'wire',count,...currentProgram.uniforms})
  }
 },{
  get(object,id){
   if(id in object)return object[id];
   if(/^create/.test(id))return ()=>fresh(id.slice(6));
   if(/^delete/.test(id))return object.deleteResource;
   if(/^uniform/.test(id))return (u,...parts)=>{
    assert.equal(currentProgram,u.program);
    const value=parts.at(-1);
    const nums=typeof value==='number'?parts:Array.from(value);
    assert.ok(nums.every(Number.isFinite),String(id)+' '+u.name);
    currentProgram.uniforms[u.name]=nums
   };
   if(/^[A-Z]/.test(id)){
    if(!constants.has(id))constants.set(id,++next);
    return constants.get(id)
   }
   return ()=>{}
  }
 });
 const win={
  devicePixelRatio:2,
  requestAnimationFrame(fn){raf.set(++next,fn);return next},cancelAnimationFrame(id){raf.delete(id)},
  setTimeout(fn){fn()},
  URL:{createObjectURL(){win.urls=(win.urls||0)+1;return 'blob:test'},revokeObjectURL(){--win.urls}}
 };
 const canvas={
  style:{touchAction:'pan-x'},getContext(name){assert.equal(name,'webgl2');return gl},
  getBoundingClientRect(){return {width:480,height:600,left:0,top:0}},
  getAttribute(k){return attrs.get(k)??null},setAttribute(k,v){attrs.set(k,v)},removeAttribute(k){attrs.delete(k)},
  hasPointerCapture(id){return pointers.has(id)},setPointerCapture(id){pointers.add(id)},releasePointerCapture(id){pointers.delete(id)},
  addEventListener(k,f){listeners.set(k,f)},removeEventListener(k,f){assert.equal(listeners.get(k),f);listeners.delete(k)},
  ownerDocument:{defaultView:win,createElement(tag){assert.equal(tag,'a');return {click(){win.clicked=this.download}}}},
  toBlob(fn,type){assert.equal(type,'image/png');assert.equal(this.height,2560);fn(new Uint8Array(4))}
 };
 function emit(name,event={}){
  const e={type:name,button:0,pointerId:1,clientX:120,clientY:200,preventDefault(){this.cancelled=true},...event};
  if(name==='webglcontextlost'){ids.clear();currentProgram=activeVA=null;buffers.clear();pointers.clear()}
  listeners.get(name)?.(e);return e
 }
 function step(time=0){
  const requests=Array.from(raf.values());raf.clear();passes.length=0;
  assert.ok(requests.length<2,'Updates should be coalesced');
  for(const fn of requests)fn(time);
  return passes.map(p=>p.kind)
 }
 return {canvas,win,gl,passes,ids,attrs,pointers,listeners,step,emit,code,raf,updates}
}
async function run(){
 assert.throws(()=>MeshPreview.create({getContext:()=>null}),/WebGL/);
 const fail=mock({compile:false});assert.throws(()=>MeshPreview.create(fail.canvas),/TEST/);assert.equal(fail.ids.size,0);
 const {canvas,win,passes,ids,attrs,pointers,listeners,step,emit,code,raf}=mock();
 let current;
 const view=MeshPreview.create(canvas,{onView:(...args)=>current=args});
 const initial=ids.size;
 assert.equal(canvas.style.touchAction,'none');assert.equal(attrs.get('tabindex'),'0');
 assert.equal(code.length,6);assert.deepEqual(step(),['stage']);
 assert.equal(await view.download(),false);
 assert.equal(view.setMesh(mesh),true);assert.deepEqual(step(),['light','stage','body']);
 assert.equal(passes.at(-1).count,mesh.indices.length);
 assert.equal(canvas.width,960);assert.equal(canvas.height,1200);
 assert.ok(Math.abs(passes[2].pivot[3]-1/1.72)<1e-5);
 const first=ids.size;
 view.setMode('clay');assert.deepEqual(step(),['stage','body']);assert.deepEqual(passes[1].mode,[1]);
 view.setMode('raw');assert.deepEqual(step(),['stage','body']);assert.deepEqual(passes[1].mode,[3]);
 assert.equal(view.setMode('fake'),false);
 view.setMode('wire');assert.deepEqual(step(),['stage','body','wire']);
 assert.equal(passes[2].count,mesh.indices.length*2);
 view.setView(90,120,20);assert.deepEqual(current,[90,7.5,78]);assert.deepEqual(step(),['light','stage','body','wire']);
 assert.ok(Math.abs(passes[2].yaw[2]-1)<1e-6,'+90° maps +Z to +X');
 assert.equal(passes[2].eye[1]>0,true);
 view.setMode('color');view.setView(90,0,1);
 assert.deepEqual(step(),['stage','body']);assert.deepEqual(passes[1].mode,[0]);
 view.setMesh({...mesh,indices:new Uint16Array(mesh.indices)});assert.equal(ids.size,first);
 assert.deepEqual(step(),['light','stage','body']);
 for(const bad of [{positions:null},{indices:Uint32Array.of(1,0,9999999)},{normals:new Float32Array(mesh.normals.length).fill(NaN)},{colors:new Uint8Array(1)}])
  assert.throws(()=>view.setMesh({...mesh,...bad}));
 assert.equal(ids.size,first);
 view.reset();assert.deepEqual(current,[0,1,0]);step();
 emit('pointerdown');emit('pointermove',{clientX:200,clientY:260});emit('pointerup');
 assert.ok(current[0]>45&&current[2]>10);assert.equal(pointers.size,0);step();
 const before=current[0];
 emit('pointerdown',{button:2});emit('pointermove',{clientX:180});emit('pointerup');
 assert.equal(current[0],before);step();assert.ok(passes[1].pan[0]>0);
 assert.ok(emit('wheel',{deltaY:-100,deltaMode:0}).cancelled);assert.ok(current[1]>1);
 emit('pointerdown');emit('pointerdown',{pointerId:2,clientX:240});
 emit('pointermove',{pointerId:2,clientX:360});emit('pointerup',{pointerId:2});emit('pointercancel');
 assert.ok(current[1]>2);assert.equal(pointers.size,0);
 emit('keydown',{key:'Home'});assert.deepEqual(current,[0,1,0]);
 emit('keydown',{key:'ArrowRight'});emit('keydown',{key:'ArrowUp'});assert.deepEqual(current,[5,1,5]);
 emit('keydown',{key:'ArrowRight',shiftKey:true});step();assert.ok(passes.at(-1).pan[0]>.04);
 view.spin(true);step(0);step(100);assert.ok(current[0]>6);view.spin(false);step(200);assert.equal(raf.size,0);
 assert.equal(await view.download(),true);assert.match(win.clicked,/color\.png$/);assert.equal(win.urls,0);
 assert.deepEqual([canvas.width,canvas.height],[960,1200]);
 assert.ok(emit('webglcontextlost').cancelled);
 assert.equal(view.draw(),false);view.setMesh(mesh);assert.equal(raf.size,0);
 emit('webglcontextrestored');assert.deepEqual(step(),['light','stage','body']);
 view.setMesh(null);assert.equal(ids.size,initial);assert.deepEqual(step(),['stage']);
 view.setMesh(mesh);view.spin(true);view.dispose();view.dispose();
 assert.equal(ids.size,0);assert.equal(attrs.size,0);assert.equal(listeners.size,0);assert.equal(raf.size,0);
 assert.equal(canvas.style.touchAction,'pan-x');assert.equal(view.draw(),false);
 const flat=mock({shadow:false}),view2=MeshPreview.create(flat.canvas);
 view2.setMesh(mesh);assert.deepEqual(flat.step(),['stage','body']);assert.equal(flat.code.some(s=>s.includes('sampler2DShadow')),false);
 view2.dispose();assert.equal(flat.ids.size,0);
 const pictures=[0,90,180,-90,33].map(picture);
 const original=MultiHull.build(pictures,{projection:true,resolution:56,head:1.2,depth:.82});
 const spec=projection.setup(original,pictures);
 const cal=projection.affinities(spec,0);assert.ok(cal[1]>.97);
 const cal2=projection.affinities(spec,90);assert.ok(cal2[3]>.99);
 assert.notDeepEqual(original.positions,original.reference.positions);
 const alpha=Uint8Array.of(255,0,255,0,120,255,100,128,211,111,80,255);
 assert.deepEqual(Array.from(projection.preparePixels(alpha)),[0,0,0,0,60,128,50,128,211,111,80,255]);
 assert.equal(alpha[0],255);
 assert.throws(()=>projection.setup(original,pictures.slice(0,2)));
 assert.throws(()=>projection.setup(original,[...pictures.slice(0,4),picture(55)]));
 assert.throws(()=>projection.setup(mesh,pictures));
 const rich=mock(),pv=MeshPreview.create(rich.canvas);
 assert.equal(pv.setFrames(pictures),false);
 pv.setMesh(original);rich.step();
 const count=rich.ids.size;
 assert.ok(pv.setFrames(pictures));rich.step();assert.equal(rich.passes.at(-1).vpCount[0],5);
 assert.equal(rich.passes.at(-1).vpDepth[0],2);assert.equal(rich.passes.at(-1).vpCamera?.length,undefined);
 assert.equal(rich.passes.at(-1)['vpCamera[0]'].length,20);
 const withTextures=rich.ids.size;assert.ok(withTextures>count);
 assert.throws(()=>pv.setFrames(pictures.slice(1)));assert.equal(rich.ids.size,withTextures);
 pv.setMode('clay');rich.step();assert.equal(rich.passes.at(-1).vpCount,undefined);
 pv.setMode('wire');assert.deepEqual(rich.step(),['stage','body','wire']);
 pv.setMode('raw');pv.setView(90);rich.step();assert.equal(rich.passes.at(-1).vpCount[0],5);
 assert.ok(rich.passes.at(-1)['vpCorrect[0]'][3]>.98);
 rich.emit('webglcontextlost');rich.emit('webglcontextrestored');rich.step();
 assert.equal(rich.passes.at(-1).vpCount[0],5);
 assert.ok(pv.setFrames(null));rich.step();assert.equal(rich.passes.at(-1).vpCount,undefined);
 assert.ok(rich.ids.size<withTextures);
 pv.setFrames(pictures);pv.setMesh(mesh);rich.step();assert.equal(rich.passes.at(-1).vpCount,undefined);
 pv.dispose();assert.equal(rich.ids.size,0);
 const atlas=load('hull-atlas','HullAtlas').bake(original,pictures,{size:1024});
 const baked=mock(),show=MeshPreview.create(baked.canvas);
 show.setMesh({...original,atlas});assert.deepEqual(baked.step(),['light','stage','body']);
 assert.equal(baked.passes.at(-1).hasDye[0],1);
 assert.equal(baked.passes.at(-1).cloth[0],4);
 assert.equal(show.setFrames(pictures),false,'Atlas and reference use different vertex orders');
 show.setMode('wire');assert.deepEqual(baked.step(),['stage','body','wire']);
 assert.equal(baked.passes.at(-1).hasDye[0],0);
 show.setMode('clay');baked.step();assert.equal(baked.passes.at(-1).hasDye[0],0);
 show.setMode('raw');baked.step();assert.equal(baked.passes.at(-1).hasDye[0],1);
 baked.emit('webglcontextlost');baked.emit('webglcontextrestored');baked.step();
 assert.equal(baked.passes.at(-1).hasDye[0],1);
 show.setMesh(original);baked.step();assert.equal(baked.passes.at(-1).hasDye[0],0);
 show.dispose();assert.equal(baked.ids.size,0);
 const old=mock({shadow:false}),basic=MeshPreview.create(old.canvas);
 basic.setMesh(original);assert.throws(()=>basic.setFrames(pictures),/深度纹理/);
 old.step();assert.equal(old.passes.at(-1).vpCount,undefined);
 basic.dispose();assert.equal(old.ids.size,0);
 console.log('PASS mesh preview · '+mesh.stats.triangles+' triangles · modes, input, shadow fallback, PNG, context loss, teardown, multi-view projection and baked atlas')
}
module.exports={load,mock,picture};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});

