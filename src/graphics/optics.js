'use strict';
// A depth texture lets a close-up keep individual hairs sharp while the
// street behind the speaker drops out of focus. The canvas is the fallback.
// Include the single-sample resolve target in the budget. D24 commonly
// occupies four bytes per pixel, plus four bytes of RGBA8 colour.
function lensSampleCount(w,h,colourOptions,depthOptions){
 const budget=96*1024*1024;
 return [4,2].find(n=>colourOptions.includes(n)&&depthOptions.includes(n)&&
  (1+n)*w*h*8<=budget)||0
}
function makeLens(gl,program){
 const lens=program(`out vec2 tex;
 void main(){
  tex=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(tex*2.-1.,0.,1.);
 }`,`
 in vec2 tex;
 uniform highp sampler2D image,depthMap;
 uniform vec2 inverseSize;
 uniform float focusAt,night,clarity,projectionScale,edgeCorrection,painted,lunarClock;
 out vec4 frag;
 // Inverse of the projection in renderer.js. Positive depth is in metres.
 float metres(vec2 p){
  return .0415/max(.00013,1.00013-texture(depthMap,p).r);
 }
 float brightness(vec3 color){return dot(color,vec3(.219,.698,.083));}
 // Screen-space approximation of light diffusion in skin. Convert the
 // scattering radii (metres) to projected pixels at the current surface.
 // Compare each neighbour with its expected tangent-plane depth. A nose
 // silhouette never bleeds through a cheek, nor a cheek into the eyes.
 vec3 skinScatter(vec3 center,float z,vec2 plane){
  vec3 total=center*center*vec3(.78,1.38,2.4);
  vec3 weights=vec3(.78,1.38,2.4);
  float ppm=projectionScale/max(.21,z);
  vec2 axis=vec2(.169,.9856);
  for(int i=0;i<12;i++){
   float radius=i<5?.00078:i<9?.00198:.0038;
   vec2 offset=axis*min(18.,radius*ppm);
   vec2 at=tex+offset*inverseSize;
   vec4 sampleCol=texture(image,at);
   float delta=abs(metres(at)-z-dot(plane,offset));
   float keep=(1.-smoothstep(.001,.0056+radius*.44,delta))*(1.-smoothstep(.05,.64,sampleCol.a));
   // Hemoglobin absorbs green and blue over shorter distances.
   vec3 result=i<5?vec3(.27,.315,.196):i<9?vec3(.161,.062,.019):vec3(.052,.011,.004);
   vec3 w=keep*result;
   total+=sampleCol.rgb*sampleCol.rgb*w;weights+=w;
   axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
  }
  vec3 diffused=sqrt(max(vec3(.0),total/weights));
  // Retain the lipid highlights and fine pore contrast at the surface.
  float energy=1.-smoothstep(.048,.22,abs(brightness(diffused-center)));
  return mix(center,diffused,vec3(.49,.33,.25)*energy);
 }
 vec3 lensBlur(float z,vec3 center){
  // Only the background participates. Sample rejection avoids halos at the
  // edge of the speaker's silhouette even on thin hair and ear ornaments.
  float range=z-focusAt;
  if(focusAt<=0.||range<.15)return center;
  float disk=smoothstep(.15,1.3,range)*min(10.,.0107/inverseSize.y);
  vec3 sum=center;
  float weights=1.;
  vec2 axis=vec2(.19,.982);
  for(int i=0;i<17;i++){
   axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
   vec2 point=tex+axis*sqrt((float(i)+.5)/17.)*disk*inverseSize;
   // Colour uses a linear sampler and depth uses a nearest sampler.
   // Sample the same texel centres so a background tap cannot bring in
   // fragments from a foreground strand just across a depth edge.
   point=(floor(point/inverseSize)+.5)*inverseSize;
   float w=smoothstep(.15,.32,metres(point)-focusAt);
   vec3 c=texture(image,point).rgb;
   w*=1.+1.2*smoothstep(.77,.98,brightness(c));
   sum+=c*w;weights+=w;
  }
  return sum/weights;
 }
 // Fallback for targets beyond the sample budget. The four-tap gradient
 // estimates the edge tangent. Never average away an isolated catchlight.
 vec3 contour(vec3 c,float z){
  vec2 u=vec2(inverseSize.x,0.),v=vec2(0.,inverseSize.y);
  float left=brightness(texture(image,tex-u).rgb);
  float right=brightness(texture(image,tex+u).rgb);
  float up=brightness(texture(image,tex+v).rgb);
  float down=brightness(texture(image,tex-v).rgb);
  float high=max(max(left,right),max(up,down));
  float low=min(min(left,right),min(up,down));
  float center=brightness(c);
  if(center>high+.085||center<low-.085)return c;
  vec2 gradient=vec2(right-left,up-down);
  float contrast=high-low;
  if(contrast<max(.044,high*.122)||dot(gradient,gradient)<.00027)return c;
  vec2 tangent=normalize(vec2(-gradient.y,gradient.x))*inverseSize*.72;
  vec3 a=texture(image,tex-tangent).rgb,b=texture(image,tex+tangent).rgb;
  vec3 filtered=(a+b)*.5;
  float weight=.395*smoothstep(.045,.265,contrast);
  return mix(c,clamp(filtered,vec3(low-.03),vec3(high+.03)),weight);
 }
 // Trace only the foreground side, so a focus pull never drags an
 // outline from a distant building over a nearer cheek. Sample pairs
 // reject slopes. Attenuate subpixel hems as they go into the distance.
 vec3 drawnEdge(vec3 c,float z,float mask){
  float stepPx=clamp(projectionScale/max(z,.2)*.00052,.80,1.54);
  float width=max(.0018,z/projectionScale*3.6);
  vec2 radius=inverseSize*stepPx;
  float edge=.0;
  for(int i=0;i<2;i++){
   vec2 a=i==0?vec2(radius.x,0.):vec2(0.,radius.y);
   float p=metres(tex+a)-z,m=metres(tex-a)-z;
   float jump=max(p,m)-.71*min(abs(p),abs(m));
   edge=max(edge,smoothstep(width,4.2*width,jump));
  }
  float strength=mask<.295?.36:mask<.468?.43:mask<.63?.37:.11;
  float falloff=1.-smoothstep(3.,12.,z);
  vec3 stroke=mask<.295?vec3(.362,.144,.18):vec3(.075,.049,.094);
  return mix(c,min(c,stroke),strength*falloff*edge);
 }
 // Soft firefly circles appear behind, not across, the portrait. Two
 // depth bands use separate cell sizes and drift with independent phases.
 vec3 fireflies(vec2 coord,float t,float layer){
  vec2 base=coord*(layer==0.?5.1:7.3)+vec2(.39,.02)*layer;
  vec2 tile=floor(base);
  float k=fract(52.982*fract(dot(tile,vec2(.06711056,.00583715))+layer*.143));
  vec2 p=fract(base)-.5;
  float phase=t*(.22+.33*k)+76.53*k;
  p-=vec2(.291*sin(phase*.72),.271*cos(phase*.51+k));
  float r=length(p),on=smoothstep(.419,.852,k);
  float pulse=.45+.55*sin(phase*2.63+17.*k);
  float size=.042+.061*k+.013*sin(phase*1.32);
  float disk=1.-smoothstep(.79*size,size,r);
  float glow=exp(-r*r*57.);
  vec3 color=mix(vec3(.42,.836,.867),vec3(1.,.837,.327),step(.666,k));
  return color*on*pulse*(.39*disk+.236*glow+.37*exp(-r*r*715.));
 }
 void main(){
  float z=metres(tex);
  vec2 plane=vec2(dFdx(z),dFdy(z));
  vec4 sampleCol=texture(image,tex);
  vec3 center=sampleCol.rgb;
  bool skin=focusAt>0.&&sampleCol.a<.08&&z<focusAt+.22;
  if(skin)center=skinScatter(center,z,plane);
  bool drawing=painted>.5&&sampleCol.a>.17&&sampleCol.a<.805;
  if(drawing&&z<12.&&(focusAt==0.||z<focusAt+.175))center=drawnEdge(center,z,sampleCol.a);
  if(edgeCorrection>.5&&focusAt>0.&&z<focusAt+.175)center=contour(center,z);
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
   c*=1.-ao*(drawing?.018:skin?.032:.037);
   if(skin){
    // Cavity shading over the larger scale of an eye socket or alar fold.
    vec2 axis=vec2(.5,.866);
    float occ=0.,coverage=0.;
    for(int i=0;i<6;i++){
     vec2 px=axis*clamp(.009*projectionScale/z,2.,32.);
     vec2 at=tex+px*inverseSize;
     float delta=metres(at)-z;
     float w=1.-smoothstep(.013,.044,abs(delta));
     occ+=w*smoothstep(.0012,.0071,dot(plane,px)-delta);
     coverage+=w;
     axis=mat2(.5,.866,-.866,.5)*axis;
    }
    c*=1.-vec3(.082,.124,.146)*occ/max(coverage,2.);
   }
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
  if(lunarClock>=.0&&z>focusAt+.235){
   vec2 q=(tex-.5)*vec2(inverseSize.y/inverseSize.x,1.);
   float mask=smoothstep(.235,.766,z-focusAt);
   float haze=exp(-dot(q-vec2(.329,.207),q-vec2(.329,.207))*4.1);
   c=mix(c,c*vec3(.55,.81,1.056)+vec3(.012,.04,.086),mask);
   c+=mask*(vec3(.033,.109,.164)*haze+.80*fireflies(q,lunarClock,.0)+.56*fireflies(q,lunarClock,1.));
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
  }else{
   const choices=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)||[]);
   const depthSamples=choices(gl.DEPTH_COMPONENT24);
   const samples=lensSampleCount(w,h,choices(gl.RGBA8),depthSamples);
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
 function end(focus,daylight,clarity,focal=1.44,painted=false,lunarClock=-1){
  if(target.ms){
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target.fb);
   gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);gl.useProgram(lens.p);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,target.color);gl.uniform1i(lens.image,1);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,target.depth);gl.uniform1i(lens.depthMap,2);
  gl.uniform2f(lens.inverseSize,1/width,1/height);
  gl.uniform1f(lens.edgeCorrection,target.ms?0:1);
  gl.uniform1f(lens.painted,painted?1:0);gl.uniform1f(lens.lunarClock,lunarClock);
  gl.uniform1f(lens.projectionScale,height*.5*focal);
  gl.uniform1f(lens.focusAt,focus);gl.uniform1f(lens.night,1-daylight);gl.uniform1f(lens.clarity,clarity);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0)
 }
 return {begin,end,release}
}
