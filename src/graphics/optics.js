'use strict';
// A depth texture lets a close-up keep individual hairs sharp while the
// street behind the speaker drops out of focus. The canvas is the fallback.
function makeLens(gl,program){
 const lens=program(`out vec2 tex;
 void main(){
  tex=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(tex*2.-1.,0.,1.);
 }`,`
 in vec2 tex;
 uniform highp sampler2D image,depthMap;
 uniform vec2 inverseSize;
 uniform float focusAt,night,clarity;
 out vec4 frag;
 // Inverse of the projection in renderer.js. Positive depth is in metres.
 float metres(vec2 p){
  return .0415/max(.00013,1.00013-texture(depthMap,p).r);
 }
 float brightness(vec3 color){return dot(color,vec3(.219,.698,.083));}
 vec3 lensBlur(float z,vec3 center){
  // Only the background participates. Sample rejection avoids halos at the
  // edge of the speaker's silhouette even on thin hair and ear ornaments.
  float range=z-focusAt;
  if(focusAt<=0.||range<.15)return center;
  float disk=smoothstep(.15,1.3,range)*min(11.,.012/inverseSize.y);
  vec3 sum=center;
  float weights=1.;
  vec2 axis=vec2(.19,.982);
  for(int i=0;i<17;i++){
   axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
   vec2 point=tex+axis*sqrt((float(i)+.5)/17.)*disk*inverseSize;
   float w=smoothstep(.08,.35,metres(point)-focusAt);
   vec3 c=texture(image,point).rgb;
   w*=1.+1.2*smoothstep(.77,.98,brightness(c));
   sum+=c*w;weights+=w;
  }
  return sum/weights;
 }
 void main(){
  float z=metres(tex);
  vec3 center=texture(image,tex).rgb;
  vec3 c=lensBlur(z,center);
  float nl=brightness(c);
  if(clarity>.5&&z<23.&&(focusAt==0.||z<focusAt+.18)){
   // A small bilateral contact term from opposite sample pairs. A gently
   // sloping unoccluded surface has roughly equal and opposite differences.
   float ao=0.;
   float radius=clamp(.012/(inverseSize.y*max(.7,z)),1.5,8.);
   vec2 v=vec2(.985,.172);
   for(int i=0;i<5;i++){
    vec2 off=v*radius*inverseSize*(.52+.17*float(i));
    float a=z-metres(tex-off),b=z-metres(tex+off);
    float proximity=1.-smoothstep(.21,.65,max(abs(a),abs(b)));
    ao+=proximity*smoothstep(.002+.00062*z,.034+.003*z,a+b);
    v=mat2(.809,.588,-.588,.809)*v;
   }
   c*=1.-ao*.037;
  }
  // Gentle glow around warm light sources, kept off the interface layer.
  if(night>.12&&nl<.92){
   vec3 glow=vec3(0.);
   vec2 v=vec2(.7,.715);
   for(int i=0;i<9;i++){
    vec2 p=tex+v*(.8+float(i)*1.31)*inverseSize;
    vec3 bright=texture(image,p).rgb;
    glow+=bright*smoothstep(.58,1.,bright.r)*max(0.,bright.r-bright.b);
    v=mat2(-.73737,.67549,-.67549,-.73737)*v;
   }
   c+=glow*(.023*night);
  }
  float edge=dot(tex-.5,tex-.5);
  c*=1.-smoothstep(.047,.50,edge)*(focusAt>0.?.18:.104);
  c=mix(vec3(brightness(c)),c,1.024);
  c+=c*(1.-c)*(c-.45)*.085;
  frag=vec4(clamp(c,0.,1.),1.);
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
  }else if(w*h<=2530000){
   const choices=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)||[]);
   const depthSamples=choices(gl.DEPTH_COMPONENT24);
   const samples=choices(gl.RGBA8).find(n=>n<=4&&n>1&&depthSamples.includes(n));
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
 function end(focus,daylight,clarity){
  if(target.ms){
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target.fb);
   gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.useProgram(lens.p);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,target.color);gl.uniform1i(lens.image,1);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,target.depth);gl.uniform1i(lens.depthMap,2);
  gl.uniform2f(lens.inverseSize,1/width,1/height);
  gl.uniform1f(lens.focusAt,focus);gl.uniform1f(lens.night,1-daylight);gl.uniform1f(lens.clarity,clarity);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0)
 }
 return {begin,end,release}
}
