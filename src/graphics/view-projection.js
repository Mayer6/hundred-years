'use strict';
// Local view-dependent texture projection for an indexed visual hull. The
// caller supplies calibration and pixels as separate objects. Source images
// never enter the exported model. No fetch, storage or external dependencies.
// WebGL 2. layout 3 is the unshaped XYZ position, units 1 body height.
// The image convention in both CPU & GPU is upper-left origin, y downward.
const ViewProjection=(()=>{
 const limit=5,radians=Math.PI/180;
 const finite=Number.isFinite;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 // Measure the outline of the *unshaped* mesh projected into one plate.
 // Only projected edges are needed. This pass uses two scalars per row
 // and avoids retaining a second depth buffer on the CPU.
 function scanlines(positions,indices,view,size){
  const l=new Float32Array(size).fill(size+1),r=new Float32Array(size).fill(-1),pixel=new Float32Array(positions.length/3*2);
  const angle=view.angle*radians,c=Math.cos(angle),s=Math.sin(angle);
  for(let i=0,j=0;i<positions.length;i+=3,j+=2){
   pixel[j]=(positions[i]*c+positions[i+2]*s+view.offsetX)*size-.5;
   pixel[j+1]=((1-positions[i+1])*view.extentY+view.offsetY)*size-.5
  }
  function edge(i,j){
   let y0=pixel[i+1],y1=pixel[j+1];
   if(y0>y1){const tmp=i;i=j;j=tmp;y0=pixel[i+1];y1=pixel[j+1]}
   const first=Math.max(0,Math.ceil(y0)),last=Math.min(size-1,Math.floor(y1));
   if(first>last)return;
   const start=pixel[i],k=(pixel[j]-start)/Math.max(1e-8,y1-y0);
   for(let y=first;y<=last;y++){
    const x=start+(y-y0)*k;
    if(x<l[y])l[y]=x;if(x>r[y])r[y]=x
   }
  }
  for(let i=0;i<indices.length;i+=3){
   const a=2*indices[i],b=2*indices[i+1],d=2*indices[i+2];
   edge(a,b);edge(b,d);edge(d,a)
  }
  return {l,r}
 }
 // Estimate image drift separately from physical dimensions. The user
 // calibration, geometric mesh, depth camera and original plate stay
 // unchanged. Only oblique texture samples are fitted. If a plate is
 // already aligned or evidence is sparse use its original samples.
 function registration(mesh,f,j){
  const views=mesh.reference.views,view=views[j],positions=mesh.reference.positions;
  const a=view.angle*radians;
  if(Math.abs(Math.cos(a)*Math.sin(a))<.14)return null;
  const size=f.width,p=f.pixels,srcL=new Float32Array(size).fill(size+1),srcR=new Float32Array(size).fill(-1);
  const {l,r}=scanlines(positions,mesh.indices,view,size);
  for(let y=0,k=3;y<size;y++)for(let x=0;x<size;x++,k+=4){
   if(p[k]<128)continue;
   if(x<srcL[y])srcL[y]=x;if(x>srcR[y])srcR[y]=x
  }
  const values=new Float32Array(size*4),deviations=[];
  for(let y=0;y<size;y++){
   const a=srcL[y],b=srcR[y],c=l[y],d=r[y];
   if(b-a<.026*size||d-c<.026*size)continue;
   const shift=(a+b-c-d)*.5;
   values[4*y]=clamp(shift,-.051*size,.051*size);
   values[4*y+1]=clamp((b-a)/(d-c),.72,1.28);
   values[4*y+2]=(c+d)*.5;values[4*y+3]=1;
   deviations.push(Math.abs(shift));
  }
  deviations.sort((a,b)=>a-b);
  const median=deviations[Math.floor(deviations.length/2)]/size;
  if(deviations.length<size*.42||!(median>.007))return null;
  const profile=new Float32Array(size*3),radius=Math.max(2,Math.round(.018*size));
  for(let y=0;y<size;y++){
   let count=0,shift=0,ratio=0,middle=0;
   for(let z=Math.max(0,y-radius);z<=Math.min(size-1,y+radius);z++){
    const weight=(radius+1-Math.abs(z-y))*values[4*z+3];
    shift+=weight*values[4*z];ratio+=weight*values[4*z+1];middle+=weight*values[4*z+2];count+=weight
   }
   if(!count)continue;
   profile[3*y]=shift/count;profile[3*y+1]=ratio/count;profile[3*y+2]=middle/count;
  }
  return {profile,median}
 }
 function corrected(pixels,fit){
  if(!fit)return pixels;
  const src=pixels,out=new Uint8Array(pixels.length),profile=fit.profile,size=profile.length/3;
  for(let y=0;y<size;y++){
   const offset=y*size*4,shift=profile[3*y],scale=profile[3*y+1],cx=profile[3*y+2];
   if(!scale){out.set(src.subarray(offset,offset+size*4),offset);continue}
   for(let x=0;x<size;x++){
    const tx=(x-cx)*scale+cx+shift,ix=Math.floor(tx),mix=tx-ix;
    if(ix<0||ix>=size-1)continue;
    const a=offset+4*ix,d=offset+4*x;
    for(let k=0;k<4;k++)out[d+k]=Math.round(src[a+k]*(1-mix)+src[a+k+4]*mix)
   }
  }
  return out
 }
 function setup(mesh,frames){
  const positions=mesh?.reference?.positions,views=mesh?.reference?.views;
  if(!(positions instanceof Float32Array)||!positions.length||
   positions.length!==mesh?.positions?.length||!Array.isArray(views))
   throw Error('当前网格没有投影校准信息。请从原始视图重新生成。');
  if(!Array.isArray(frames)||!frames.length||frames.length>limit||frames.length!==views.length)
   throw Error('参考图数量与模型不一致，请重新生成。');
  for(let j=0;j<positions.length;j++)if(!finite(positions[j])||Math.abs(positions[j])>12)
   throw Error('投影坐标超出有效范围。');
  const side=frames[0]?.width;
  if(!Number.isInteger(side)||side<8||side>1024)throw Error('暂不支持该投影图尺寸。');
  const camera=new Float32Array(limit*4),correction=new Float32Array(limit*2);
  for(let j=0;j<views.length;j++){
   const v=views[j],f=frames[j],src=f?.pixels;
   if(!(src instanceof Uint8ClampedArray||src instanceof Uint8Array)||src.length!==side*side*4||
    f.width!==side||f.height!==side||!finite(f.angle)||!finite(v?.angle)||
    !finite(v.offsetX)||!finite(v.offsetY)||!finite(v.extentY)||Math.abs(v.offsetX)>2||
    Math.abs(v.offsetY)>2||v.extentY<.1||v.extentY>2||
    Math.abs(Math.sin((f.angle-v.angle)*radians*.5))>.0001)
    throw Error('投影视角或图片尺寸不匹配，请重新生成。');
   const a=v.angle*radians;
   camera.set([Math.cos(a),Math.sin(a),v.offsetX,v.offsetY],4*j);
   correction.set([v.extentY,0],2*j)
  }
  const person=(mesh.reference.human??mesh.stats?.human)===true&&frames.length>=3&&
   (mesh.indices instanceof Uint32Array||mesh.indices instanceof Uint16Array);
  const fits=frames.map((f,j)=>person?registration(mesh,f,j):null);
  return {fits,adapt:fits.some(Boolean),positions,camera,correction,side,count:frames.length,
    tolerance:1/clamp(Number(mesh.reference.resolution??mesh.stats?.resolution)||144,48,512)}
 }
 // With misregistered plates, leave the residual probability unassigned.
 // The stable surface blend can then take over between two real cameras.
 function affinities(spec,degrees){
  const a=degrees*radians,c=Math.cos(a),s=Math.sin(a);
  let total=0;
  for(let i=0;i<spec.count;i++){
   const d=clamp(c*spec.camera[4*i]+s*spec.camera[4*i+1],-1,1);
   const w=Math.pow(Math.max(0,(d+.7)/1.7),spec.adapt?83:42);
   spec.correction[i*2+1]=w;total+=w
  }
  const scale=1/Math.max(total,spec.adapt?1:1.e-5);
  for(let i=0;i<spec.count;i++)spec.correction[2*i+1]*=scale;
  return spec.correction
 }
 const vertex=`
 layout(location=3) in vec3 undeformed;
 out vec3 vpPoint,vpNormal;
 `;
 const setVertex='vpPoint=undeformed;vpNormal=normal;';
 const common=`
 // XY = normalised source image UV. Z = depth in [0, 1], smaller is nearer.
 vec3 vpProject(vec3 p,vec4 cam,float height){
  return vec3(dot(p.xz,cam.xy)+cam.z,(1.-p.y)*height+cam.w,
    .5-.35*dot(p.xz,vec2(-cam.y,cam.x)));
 }
 `;
 const depthVertex=common+`
 layout(location=3) in vec3 undeformed;
 uniform vec4 viewCamera;
 uniform float viewHeight;
 void main(){gl_Position=vec4(vpProject(undeformed,viewCamera,viewHeight)*2.-1.,1.);}
 `;
 const fragment=common+`
 in vec3 vpPoint,vpNormal;
 uniform highp sampler2DArray vpPixels;
 uniform highp sampler2DArray vpDepth;
 uniform int vpCount;
 uniform vec4 vpCamera[5];
 uniform vec2 vpCorrect[5];
 uniform float vpUnit;
 uniform float vpPerson;
 vec3 vpColour(vec3 fallback){
  vec3 n=normalize(vpNormal+vec3(1.e-7));
  vec3 sum=vec3(0.),preferred=vec3(0.);
  float weight=0.,priority=0.;
  // The same hip may sit behind a glove in profile and be visible from
  // the front. A second visible clothing ray prevents a duplicate hand.
  float crown=vpPerson*smoothstep(.817,.882,vpPoint.y);
  float lock=smoothstep(.022,.040,vpPoint.z)*crown*(1.-smoothstep(.025,.045,abs(vpPoint.x)));
  float overlap=vpPerson*smoothstep(.404,.474,vpPoint.y)*(1.-smoothstep(.595,.662,vpPoint.y))*(1.-smoothstep(.106,.118,abs(vpPoint.x)));
  float carry=overlap*(1.-smoothstep(.093,.113,abs(vpPoint.x)))*smoothstep(.24,.92,abs(n.x))*smoothstep(.047,.069,abs(vpPoint.x));
  vec3 dx=dFdx(vpPoint),dy=dFdy(vpPoint);
  for(int i=0;i<5;i++){
   if(i>=vpCount)break;
   vec4 view=vpCamera[i];
   vec2 setting=vpCorrect[i];
   float facing=dot(n.xz,vec2(-view.y,view.x));
   vec2 tx=vec2(dot(dx.xz,view.xy),-dx.y*setting.x);
   vec2 ty=vec2(dot(dy.xz,view.xy),-dy.y*setting.x);
   vec3 q=vpProject(vpPoint,view,setting.x);
   if(any(lessThan(q.xy,vec2(0.)))||any(greaterThanEqual(q.xy,vec2(1.))))continue;
   if(carry>.001&&abs(view.x)>.997){
    vec3 borrow=vec3(view.z+sign(vpPoint.x)*min(.074,abs(vpPoint.x)*.888)*view.x,q.y,float(i));
    if(textureLod(vpDepth,borrow,0.).r<.99999){
     vec4 sampleCol=textureGrad(vpPixels,borrow,tx,ty);
     if(sampleCol.a>.18){
      float bias=carry*smoothstep(-.023,.027,vpPoint.z*view.x)*.48;
      vec3 c=clamp(sampleCol.rgb/max(.001,sampleCol.a),0.,1.);
      weight+=bias;sum+=c*c*bias;
     }
    }
   }
   if(facing<-.086||(vpPerson<.5&&setting.y<=.00008))continue;
   vec3 uv=vec3(q.xy,float(i));
   float front=textureLod(vpDepth,uv,0.).r;
   float delta=(q.z-front)/.35;
   float tol=vpUnit*mix(1.64,.84,smoothstep(.05,.55,facing))+.5/float(textureSize(vpDepth,0).x);
   float cover=1.-smoothstep(.26*tol,1.16*tol,delta);
   if(cover<.003||front>.99999)continue;
   vec4 color=textureGrad(vpPixels,uv,tx,ty);
   if(color.a<.18)continue;
   vec3 clean=clamp(color.rgb/max(.0001,color.a),0.,1.);
   float slope=smoothstep(-.086,.153,facing);
   float quality=cover*slope*smoothstep(.18,.86,color.a);
   if(vpPerson<.5){
    float w=quality*setting.y*(.19+.81*max(.0,facing));
    sum+=w*clean*clean;weight+=w;continue;
   }
   float axis=1.-vpPerson*.94*smoothstep(.02,.25,abs(view.x*view.y));
   float torso=abs(view.x)>.997?overlap*smoothstep(-.009,.009,vpPoint.z*view.x)*.93:0.;
   float anchor=view.x>.997?lock*.80:0.;
   float score=max(max(anchor,torso),facing+.079);
   float sq=score*score;
   float trust=(view.x>.997?1.+3.1*crown:1.-lock)*(abs(view.y)>.02?1.-overlap:1.);
   float w=quality*sq*sq*sq*sq*axis*trust;
   sum+=w*clean*clean;weight+=w;
   // Near a photographed angle, use a single sharp source. Between
   // photographs the stable surface blend takes over. This removes the
   // double eyes produced by cross-fading two photographed faces.
   float rayGain=setting.y*quality;
   if(rayGain>priority){priority=rayGain;preferred=clean;}
  }
  vec3 projected=sqrt(max(sum/max(weight,.0000001),vec3(0.)));
  if(vpPerson<.5)return mix(fallback,projected,smoothstep(.012,.154,weight));
  vec3 regular=mix(fallback,projected,smoothstep(.000001,.00032,weight));
  return mix(regular,preferred,mix(smoothstep(.045,.53,priority),smoothstep(.305,.386,priority),crown));
 }
`;
 // Keep already-clean RGBA buffers zero-copy. Other callers may supply
 // hidden RGB beneath transparency. Premultiply before mipmap generation
 // to prevent background colours leaking across the silhouette.
 function preparePixels(pixels,fit){
  const src=new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);
  let out=null;
  for(let k=0;k<src.length;k+=4){
   const a=src[k+3];
   if(a===255||a===0&&!src[k]&&!src[k+1]&&!src[k+2])continue;
   if(!out)out=src.slice();
   out[k]=a<128?0:Math.round(src[k]*a/255);
   out[k+1]=a<128?0:Math.round(src[k+1]*a/255);
   out[k+2]=a<128?0:Math.round(src[k+2]*a/255);
   if(a<128)out[k+3]=0
  }
  return corrected(out||src,fit)
 }
 function create(gl,compile,mesh,frames,gpu){
  const spec=setup(mesh,frames);
  const {side,count,camera,positions,correction}=spec;
  const target=gl.TEXTURE_2D_ARRAY;
  let vao=null,body=null,buffer=null,pixels=null,depth=null,program=null,fbo=null;
  function releaseDepthPass(){
   if(program)gl.deleteProgram(program.p);
   if(fbo)gl.deleteFramebuffer(fbo);
   if(vao)gl.deleteVertexArray(vao);
   program=fbo=vao=null
  }
  function dispose(){
   releaseDepthPass();
   if(body)gl.deleteVertexArray(body);
   if(buffer)gl.deleteBuffer(buffer);
   if(pixels)gl.deleteTexture(pixels);
   if(depth)gl.deleteTexture(depth);
   body=pixels=depth=buffer=null
  }
  function position(){
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.vertexAttribPointer(3,3,gl.FLOAT,false,0,0);
   gl.enableVertexAttribArray(3)
  }
  function allocate(tex,isDepth){
   gl.bindTexture(target,tex);
   gl.texStorage3D(target,isDepth?1:Math.floor(Math.log2(side))+1,
    isDepth?gl.DEPTH_COMPONENT24:gl.RGBA8,side,side,count);
   gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,isDepth?gl.NEAREST:gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,isDepth?gl.NEAREST:gl.LINEAR);
   gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  }
  try{
   vao=gl.createVertexArray();body=gl.createVertexArray();buffer=gl.createBuffer();fbo=gl.createFramebuffer();
   depth=gl.createTexture();pixels=gl.createTexture();
   if(!vao||!body||!buffer||!fbo||!depth||!pixels)throw Error('显存不足，无法开启高分辨率投影。');
   program=compile(gl,depthVertex,'void main(){}');
   gl.activeTexture(gl.TEXTURE1);allocate(pixels,false);
   for(let i=0;i<count;i++){
    const src=preparePixels(frames[i].pixels,spec.fits[i]);
    gl.texSubImage3D(target,0,0,0,i,side,side,1,gl.RGBA,gl.UNSIGNED_BYTE,src)
   }
   gl.generateMipmap(target);
   allocate(depth,true);gl.bindTexture(target,null);
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.bufferData(gl.ARRAY_BUFFER,positions,gl.STATIC_DRAW);position();
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gpu.index);
   gl.bindVertexArray(body);
   for(let loc=0;loc<3;loc++){
    gl.bindBuffer(gl.ARRAY_BUFFER,gpu.buffers[loc]);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,loc===2?gl.UNSIGNED_BYTE:gl.FLOAT,loc===2,0,0)
   }
   position();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gpu.index);
   gl.bindVertexArray(vao);
   gl.useProgram(program.p);gl.viewport(0,0,side,side);
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.clearDepth(1);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
   const type=mesh.indices instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT;
   for(let i=0;i<count;i++){
    gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,depth,0,i);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
     throw Error('当前显卡无法创建多视图深度纹理。');
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform4fv(program.u('viewCamera'),camera.subarray(i*4,i*4+4));
    gl.uniform1f(program.u('viewHeight'),correction[i*2]);
    gl.drawElements(gl.TRIANGLES,mesh.indices.length,type,0)
   }
  }catch(error){dispose();throw error}
  finally{
   gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(target,null);gl.activeTexture(gl.TEXTURE0);
   gl.useProgram(null);releaseDepthPass()
  }
  // bind() selects a private VAO and keeps texture unit 0 for shadows.
  function bind(pass,angle){
   gl.bindVertexArray(body);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(target,pixels);
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(target,depth);
   gl.activeTexture(gl.TEXTURE0);
   const u=pass.u;
   gl.uniform1i(u('vpPixels'),1);gl.uniform1i(u('vpDepth'),2);
   gl.uniform1f(u('vpPerson'),spec.adapt?1:0);
   gl.uniform1i(u('vpCount'),count);gl.uniform1f(u('vpUnit'),spec.tolerance);
   gl.uniform4fv(u('vpCamera[0]'),camera);
   gl.uniform2fv(u('vpCorrect[0]'),affinities(spec,angle))
  }
  return {bind,dispose}
 }
 return {create,glsl:{vertex,setVertex,fragment,depthVertex},setup,affinities,preparePixels}
})();

