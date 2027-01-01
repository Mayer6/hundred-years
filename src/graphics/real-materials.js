'use strict';
// Local CC0 texture atlases. See docs/ASSET-SOURCES.md for provenance.
// The normal atlas packs tangent XY, roughness and occlusion into RGBA.
// Texture coordinates preserve the existing vertex/face charts and rig.
const realMaterialGLSL=`
uniform highp sampler2D realTint,realNormal;
uniform float realReady;
vec2 realAtlasUV(vec2 p,float tile,bool repeatUV){
 vec2 cell=vec2(mod(tile,3.),2.-floor(tile/3.));
 vec2 q=repeatUV?fract(p):clamp(p,0.,1.);
 return (cell+vec2(4./512.)+q*(504./512.))/3.;
}
vec4 realColor(vec2 p,float tile,bool repeatUV){
 vec2 u=realAtlasUV(p,tile,repeatUV);
 return textureGrad(realTint,u,dFdx(p)*(504./1536.),dFdy(p)*(504./1536.));
}
vec4 realRelief(vec2 p,float tile,bool repeatUV){
 vec2 u=realAtlasUV(p,tile,repeatUV);
 return textureGrad(realNormal,u,dFdx(p)*(504./1536.),dFdy(p)*(504./1536.));
}
vec3 realSkinTint(vec3 base,vec2 uv,float female,float strength){
 // This is a reprojected skin albedo field with apertures masked, never an
 // overlay of a photograph's eyes, lips or identity on the animated face.
 vec4 skin=realColor(uv,female>.5?7.:8.,false);
 vec3 tint=skin.rgb-.502;
 tint=mix(vec3(dot(tint,vec3(.2126,.7152,.0722))),tint,.48);
 return base*(1.+realReady*skin.a*strength*tint);
}
vec3 realMaterialNormal(vec3 n,vec3 point,vec2 uv,vec2 xy,float strength){
 vec3 q1=dFdx(point),q2=dFdy(point);vec2 s1=dFdx(uv),s2=dFdy(uv);
 vec3 a=cross(q2,n),b=cross(n,q1),t=a*s1.x+b*s2.x,k=a*s1.y+b*s2.y;
 float scale=inversesqrt(max(max(dot(t,t),dot(k,k)),1e-22));
 return normalize(n+(t*(xy.x*2.-1.)+k*(xy.y*2.-1.))*scale*strength);
}`;
// Local, optional colour and micro-surface maps. Texture units 9 and 10
// belong to portrait shadows and blend shapes, 11 to workshop costumes.
function makeRealMaterialBank(gl,invalidate){
 const units=[12,13];
 const M=gl.TEXTURE_2D;
 let texture=null,tier=0,disposed=false,loading=false,sources=null,failed=false,epoch=0;
 const free=pair=>{if(pair)for(const t of pair)if(t)gl.deleteTexture(t)};
 const update=()=>{if(!disposed&&typeof invalidate==='function')invalidate()};
 function acquire(){
  if(disposed||loading||sources||failed||typeof Image==='undefined')return;
  loading=true;
  const id=epoch;
  // Same-origin classic scripts also work from a double-clicked offline
  // archive. Each one owns its result on its own script element, so two
  // studios may decode concurrently without names or global callbacks.
  const query=typeof location!=='undefined'&&/^https?:$/.test(location.protocol)?'?v=0.9.1':'';
  const readPart=(key,n)=>new Promise((resolve,reject)=>{
   const tag=document.createElement('script');
   tag.async=true;tag.referrerPolicy='no-referrer';
   tag.src='src/textures/'+key+'-'+n+'.js'+query;
   function finish(ok){
    const data=tag.hyAtlasData;
    tag.onload=tag.onerror=null;tag.hyAtlasData=undefined;tag.remove();
    if(ok&&typeof data==='string'&&data.length>0&&data.length<=655360)resolve(data);
    else reject(Error('Missing local material data'))
   }
   tag.onload=()=>finish(true);tag.onerror=()=>finish(false);
   document.head.append(tag)
  });
  const decode=async(key,count,bytes)=>{
   const pieces=await Promise.all(Array.from({length:count},(_,i)=>readPart(key,i+1)));
   if(disposed||id!==epoch||pieces.reduce((sum,s)=>sum+s.length,0)!==Math.ceil(bytes/3)*4)
    throw Error('Incomplete local atlas');
   return new Promise((resolve,reject)=>{
    const node=new Image();
    node.decoding='async';node.referrerPolicy='no-referrer';
    node.onload=()=>{
     if(node.naturalWidth!==1536||node.naturalHeight!==1536)reject(Error('Unexpected atlas dimensions'));
     else resolve(node)
    };
    node.onerror=()=>reject(Error('Texture unavailable'));
    node.src='data:image/webp;base64,'+pieces.join('')
   })
  };
  Promise.all([decode('color',1,465694),decode('normal',8,3862108)]).then(images=>{
   if(id!==epoch||disposed)return;
   sources=images;loading=false;update()
  },()=>{
   if(id!==epoch||disposed)return;
   loading=false;failed=true;update()
  })
 }
 function convert(source,size){
  if(source.naturalWidth===size)return source;
  const c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d',{alpha:true});if(!ctx)throw Error('No downsampling canvas');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,0,0,size,size);return c
 }
 function prepare(quality){
  acquire();
  if(disposed||!sources||failed)return;
  const size=quality<1?768:1536;
  if(size===tier||gl.getParameter(gl.MAX_TEXTURE_SIZE)<size)return;
  const next=[];
  try{
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
   for(let i=0;i<2;i++){
    const img=convert(sources[i],size),t=gl.createTexture();next.push(t);
    if(!t)throw Error('No texture memory');
    gl.activeTexture(gl.TEXTURE0+units[i]);gl.bindTexture(M,t);
    gl.texParameteri(M,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(M,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(M,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(M,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(M,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    // Padding between tiles is four texels. Bound the lower LODs to
    // avoid a distant surface bleeding into the neighboring material.
    gl.texParameteri(M,gl.TEXTURE_MAX_LEVEL,size===768?5:6);
    gl.generateMipmap(M)
   }
   free(texture);texture=next;tier=size
  }catch{
   free(next);failed=true
  }finally{
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.BROWSER_DEFAULT_WEBGL);
   gl.activeTexture(gl.TEXTURE0)
  }
 }
 function bind(shader){
  if(texture)for(let i=0;i<2;i++){
   gl.activeTexture(gl.TEXTURE0+units[i]);gl.bindTexture(M,texture[i])
  }
  // The game binds a regular 2D material on slot 3. In the studio
  // there is no world bank, so keep one neutral texture on slot 12.
  if(!texture&&typeof invalidate==='function'&&!neutral){
   neutral=gl.createTexture();gl.activeTexture(gl.TEXTURE0+units[0]);gl.bindTexture(M,neutral);
   gl.texImage2D(M,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,0]));
   gl.texParameteri(M,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  }
  if(!texture&&neutral){
   gl.activeTexture(gl.TEXTURE0+units[0]);gl.bindTexture(M,neutral)
  }
  const fallback=neutral?units[0]:3;
  gl.uniform1i(shader.realTint,texture?units[0]:fallback);
  gl.uniform1i(shader.realNormal,texture?units[1]:fallback);
  gl.uniform1f(shader.realReady,texture?1:0);
  gl.activeTexture(gl.TEXTURE0)
 }
 let neutral=null;
 function destroy(){
  free(texture);texture=null;tier=0;
  if(neutral){gl.deleteTexture(neutral);neutral=null}
 }
 function dispose(){disposed=true;epoch++;loading=false;sources=null;destroy()}
 return {prepare,bind,destroy,dispose,get ready(){return !!texture},get size(){return tier},get loading(){return loading},get failed(){return failed}}
}
