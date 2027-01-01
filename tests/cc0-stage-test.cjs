'use strict';
// Node-only integration smoke test with the actual makeTravelerStudio,
// actual local texture bank, real synthesis code and an instrumented GL.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const modules=['core/math','graphics/geometry','graphics/packed-geometry','core/traveler-profile','characters/cropped-hair',
 'characters/traveler-body','characters/traveler-gear','characters/traveler-head','characters/natural-head',
 'graphics/real-materials','graphics/traveler-materials','graphics/portrait-film','graphics/character-stage'];
const source=modules.map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const tick=()=>new Promise(r=>setImmediate(r));
async function fake(){
 const constants=new Map(),alive=new Set(),calls=[],sources=[],programs=[],images=[];
 const names=['realReady','realTint','realNormal','trBuild','trCoif','sun','trSkin','trHair','trIris'];
 let counter=0,unit=0;
 class Image{set src(url){assert(url.startsWith('data:image/webp;base64,'));images.push(this)}}
 const document={
  createElement(name){assert.equal(name,'script');return {remove(){}}},
  head:{append(node){
   assert.match(node.src,/^src\/textures\/(?:color-1|normal-[1-8])\.js$/);
   const text=fs.readFileSync(path.join(root,'..',node.src),'utf8');
   node.hyAtlasData=text.slice(text.indexOf("='")+2,-3);node.onload()
  }}
 };
 const gl=new Proxy({
  getParameter(k){return k===gl.MAX_TEXTURE_SIZE?4096:16},
  getInternalformatParameter(){return []},
  getShaderParameter(){return true},
  getProgramParameter(p,k){return k===gl.ACTIVE_UNIFORMS?names.length:true},
  getActiveUniform(p,i){return {name:names[i]}},
  getUniformLocation(p,k){return k},
  checkFramebufferStatus(){return gl.FRAMEBUFFER_COMPLETE},
  shaderSource(id,text){sources.push(text)},
  uniform1i(k,v){if(k)calls.push([k,v])},uniform1f(k,v){if(k)calls.push([k,v])},
  activeTexture(u){unit=u-gl.TEXTURE0},
  texImage2D(...a){if(unit===12||unit===13)calls.push(['image',unit,a.at(-1)?.naturalWidth||1])}
 },{
  get(obj,k){
   if(k in obj)return obj[k];
   if(k.startsWith('create'))return ()=>{const handle={key:k,id:++counter};alive.add(handle);return handle};
   if(k.startsWith('delete'))return handle=>assert.ok(alive.delete(handle),'Object freed more than once: '+k);
   if(/^[A-Z]/.test(k)){if(!constants.has(k))constants.set(k,++counter);return constants.get(k)}
   return ()=>{}
  }
 });
 const canvas={width:320,height:460,getContext:k=>(assert.equal(k,'webgl2'),gl)};
 const {create,profile}=Function('Image','location','document',source+';return {create:makeTravelerStudio,profile:TravelerProfile}')(Image,{protocol:'file:'},document);
 let redraws=0;
 const view=create(canvas,()=>redraws++);
 const appearance=profile.reference(617);
 const draw=()=>view.render({angles:[0,90,33],width:320,height:460,appearance});
 const last=name=>calls.filter(c=>c[0]===name).at(-1)?.[1];
 const load=i=>{images[i].naturalWidth=images[i].naturalHeight=1536;images[i].onload()};
 const complete=()=>{load(0);load(1)};
 const close=()=>{view.dispose();view.dispose();assert.equal(alive.size,0);assert.equal(draw(),undefined)};
 assert.equal(draw(),undefined);
 for(let i=0;i<3;i++)view.buildPart(i,.5,appearance);
 assert.ok(draw().triangles>35000);
 await tick();assert.equal(images.length,2);
 assert.equal(sources.filter(s=>s.includes('uniform highp sampler2D realTint,realNormal;')).length,1);
 assert.equal(last('realReady'),0);assert.equal(last('realTint'),12);assert.equal(last('realNormal'),12);
 assert.equal(calls.filter(c=>c[0]==='image'&&c[2]===1).length,1);
 return {calls,view,images,draw,last,load,complete,close,redraws:()=>redraws}
}
async function main(){
 const good=await fake();
 good.load(1);await tick();assert.equal(good.redraws(),0);
 good.load(0);await tick();assert.equal(good.redraws(),1);
 good.draw();good.draw();
 assert.equal(good.last('realReady'),1);assert.equal(good.last('realTint'),12);assert.equal(good.last('realNormal'),13);
 assert.deepEqual(good.calls.filter(k=>k[0]==='image'&&k[2]===1536),[['image',12,1536],['image',13,1536]]);
 good.close();
 const fail=await fake();
 fail.images[0].onerror();fail.load(1);await tick();fail.draw();
 assert.equal(fail.last('realReady'),0);assert.equal(fail.last('realNormal'),12);
 fail.close();
 const late=await fake();late.close();late.complete();await tick();assert.equal(late.redraws(),0);
 console.log('PASS: three-view studio, two local WebPs, pending/failure fallback, single invalidation, no repeated uploads, stale callback and cleanup.')
}
main().catch(error=>{console.error(error);process.exitCode=1});

