'use strict';
// Orthographic, depth-aware diffusion in the character room. The alpha
// channel tags skin in the shaded pass, preventing light leaks over hair,
// eyes, clothing or the silhouette. Depth is linear in this camera.
function makePortraitFilm(gl,program){
 const lens=program(`out vec2 tex;
 void main(){tex=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(2.*tex-1.,0.,1.);}`,
 `in vec2 tex;
 uniform highp sampler2D image,depthMap;
 uniform vec2 inverseSize;
 uniform float pixelsPerMeter,edgeCorrection;
 out vec4 frag;
 float depth(vec2 t){return texture(depthMap,t).r;}
 float lum(vec3 x){return dot(x,vec3(.242,.669,.089));}
 void main(){
  vec4 c=texture(image,tex);vec3 result=c.rgb;
  float z=depth(tex);
  if(z==1.){frag=vec4(result,1.);return;}
  float skin=1.-c.a;
  vec2 one=inverseSize;
  vec2 dx=vec2(one.x,0.),dy=vec2(0.,one.y);
  vec4 up=texture(image,tex+dy),down=texture(image,tex-dy);
  vec4 right=texture(image,tex+dx),left=texture(image,tex-dx);
  vec3 m=(up.rgb+down.rgb+right.rgb+left.rgb)*.25;
  vec3 total=vec3(0.),weight=vec3(.0001);
  float ao=0.,wide=0.,detail=0.;
  vec2 axis=vec2(.964,.264);
  float radius=clamp(pixelsPerMeter*.0028,1.,11.);
  vec2 slope=vec2(depth(tex+dx)-depth(tex-dx),depth(tex+dy)-depth(tex-dy))*.5;
  slope=clamp(slope,-.0008,.0008);
  if(skin>.12){
   for(int j=0;j<14;j++){
    axis=mat2(-.737,.676,-.676,-.737)*axis;
    float t=(float(j)+.65)/14.,dist=radius*sqrt(t);
    vec2 coord=tex+axis*dist*one;
    float dz=z-depth(coord)+dot(slope,axis)*dist;
    vec4 a=texture(image,coord);
    vec3 k=exp(-t*vec3(2.,3.8,5.45))*(1.-a.a)*(1.-smoothstep(.00063,.0021,abs(dz)));
    total+=a.rgb*k;weight+=k;
    ao+=smoothstep(.0008,.003,dz)*(1.-smoothstep(.011,.026,dz));
   }
   vec3 diffused=total/weight;
   result=mix(result,diffused,skin*vec3(.34,.222,.172)*smoothstep(.36,1.3,weight));
   // The skin tag and a world-scale threshold keep the original
   // treatment for the eye, lashes, silhouette and full-length frames.
   float value=lum(c.rgb);
   float edgeTag=max(max(up.a,down.a),max(left.a,right.a));
   float skinWeight=smoothstep(.58,.98,skin)*(1.-smoothstep(.12,.77,edgeTag))*
     smoothstep(1250.,3160.,pixelsPerMeter)*(1.-smoothstep(.00027,.00059,length(slope)));
   skinWeight*=smoothstep(.071,.468,value)*(1.-smoothstep(.839,.981,value));
   skinWeight*=smoothstep(.76,1.82,min(weight.x,min(weight.y,weight.z)));
   result*=1.-min(.124,ao*.0123);
   if(skinWeight>.001){
    // A pair samples equal distances on opposite sides of this point.
    // Adding depths cancels the first-order slope of the facial plane.
    // Skin-only gates prevent a halo at hairlines and overlapping eyes.
    vec2 dir=vec2(.92388,.382683);
    float reach=clamp(pixelsPerMeter*.00736,3.6,43.);
    float mass=.001,tone=0.,curvature=0.;
    for(int j=0;j<4;j++){
     float span=reach*(j%2==0?.793:1.);
     vec2 offset=dir*span*one;
     vec4 a=textureLod(image,tex+offset,0.),b=textureLod(image,tex-offset,0.);
     vec2 dz=z-vec2(textureLod(depthMap,tex+offset,0.).r,textureLod(depthMap,tex-offset,0.).r)+
      vec2(1.,-1.)*dot(slope,dir)*span;
     vec2 l=vec2(lum(a.rgb),lum(b.rgb));
     float gate=(1.-max(a.a,b.a))*(1.-smoothstep(.00157,.00431,max(abs(dz.x),abs(dz.y))));
     gate*=1.-smoothstep(.109,.269,max(abs(value-l.x),abs(value-l.y)));
     tone+=.5*(l.x+l.y)*gate;
     curvature+=clamp(-.5*(dz.x+dz.y),-.001,.001)*gate;
     mass+=gate;
     dir=mat2(.707107,.707107,-.707107,.707107)*dir;
    }
    // The difference of the filtered luminances restores local form
    // without amplifying the high-frequency pore field or quantisation.
    float band=clamp(lum(diffused)-tone/mass,-.055,.055);
    float shape=clamp(curvature/mass*17.,-.011,.011);
    detail=(.277*band+shape)*smoothstep(1.31,3.14,mass)*skinWeight;
   }
  }
  // Wider proximity occlusion catches the collar, boot buckles and
  // hair close to the face. Suppress distant geometry and flat slopes.
  // Clamping every tap to 29 px creates one hard ring at portrait
  // magnification. Stagger the skin radii and keep non-skin sampling,
  // eye highlights and distant views unchanged.
  float portrait=smoothstep(.21,.93,skin)*smoothstep(1310.,3910.,pixelsPerMeter);
  for(int j=0;j<8;j++){
   axis=mat2(.704,.710,-.710,.704)*axis;
   float span=clamp(pixelsPerMeter*(.005+.002*float(j)),1.25,29.);
   float nearSpan=span*(.21+.67*fract((float(j)+.48)*.618034));
   span=mix(span,nearSpan,portrait);
   float dz=z-depth(tex+axis*span*one)+dot(slope,axis)*span;
   wide+=smoothstep(.001,.008,dz)*(1.-smoothstep(.016,.057,dz));
  }
  result*=1.-wide*mix(.024,.010,portrait);
  result+=detail;
  float contrast=abs(lum(c.rgb)-lum(m));
  float edges=smoothstep(.073,.35,contrast)*edgeCorrection;
  vec2 a=vec2(lum(up.rgb)-lum(down.rgb),lum(left.rgb)-lum(right.rgb));
  a=one*a/max(.003,length(a));
  vec3 edge=(texture(image,tex-.57*a).rgb+texture(image,tex+.57*a).rgb)*.5;
  result=mix(result,edge,.69*edges);
  result+=(c.rgb-m)*.084*(1.-edges);
  frag=vec4(result,1.);
 }`);
 let width=0,height=0,target=null,failed=false;
 const tex=(format,filter,w,h)=>{
  const handle=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,handle);gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return handle
 };
 function release(){
  if(!target)return;
  gl.deleteTexture(target.color);gl.deleteTexture(target.depth);gl.deleteFramebuffer(target.fb);
  if(target.ms){gl.deleteFramebuffer(target.ms);gl.deleteRenderbuffer(target.mc);gl.deleteRenderbuffer(target.md)}
  target=null
 }
 function create(w,h){
  release();width=w;height=h;
  gl.activeTexture(gl.TEXTURE1);
  const fb=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  const color=tex(gl.RGBA8,gl.LINEAR,w,h),depth=tex(gl.DEPTH_COMPONENT24,gl.NEAREST,w,h);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
  target={fb,color,depth};
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
   release();failed=true
  }else{
   const choices=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)||[]);
   const depthSamples=choices(gl.DEPTH_COMPONENT24);
   const samples=choices(gl.RGBA8).filter(n=>n>1&&n<=4&&depthSamples.includes(n)&&w*h*8*(n+1)<150*1024*1024).sort((a,b)=>b-a)[0];
   if(samples){
    const ms=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,ms);
    function sample(format,attachment){
     const rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
     gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,w,h);
     gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,rb);
     return rb
    }
    const mc=sample(gl.RGBA8,gl.COLOR_ATTACHMENT0),md=sample(gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE)Object.assign(target,{ms,mc,md});
    else{gl.deleteRenderbuffer(mc);gl.deleteRenderbuffer(md);gl.deleteFramebuffer(ms)}
    gl.bindRenderbuffer(gl.RENDERBUFFER,null)
   }
  }
  gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
 }
 function begin(w,h){
  if(failed)return false;
  if(!target||width!==w||height!==h)create(w,h);
  if(!target)return false;
  gl.bindFramebuffer(gl.FRAMEBUFFER,target.ms||target.fb);return true
 }
 function end(scale){
  if(target.ms){
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target.fb);
   gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);
  gl.disable(gl.DEPTH_TEST);gl.useProgram(lens.p);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,target.color);gl.uniform1i(lens.image,1);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,target.depth);gl.uniform1i(lens.depthMap,2);
  gl.uniform2f(lens.inverseSize,1/width,1/height);gl.uniform1f(lens.pixelsPerMeter,scale);
  gl.uniform1f(lens.edgeCorrection,target.ms?0:1);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0)
 }
 function bind(){gl.bindFramebuffer(gl.FRAMEBUFFER,target.ms||target.fb)}
 return {begin,end,release,bind}
}
