'use strict';
// Local orthographic character stage. Each angle draws the same triangles.
// Soft studio lighting, directional depth shadow, contact AO and a continuous
// sweep backdrop stay separate from the historical world's sun.
function makeTravelerStudio(canvas,invalidate){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 if(!gl)throw Error('角色展厅需要 WebGL 2。');
 const {min,max,floor,sin,cos,PI}=Math;
 const programs=[];
 let ready=false,pieces=[],disposed=false;
 function program(v,f,feedback=null){
  const p=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   const code=gl.createShader(type);
   gl.shaderSource(code,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+source);
   gl.compileShader(code);
   if(!gl.getShaderParameter(code,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(code));
   gl.attachShader(p,code);gl.deleteShader(code)
  }
  if(feedback)gl.transformFeedbackVaryings(p,feedback,gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const l={p};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
   const name=gl.getActiveUniform(p,i).name;l[name]=gl.getUniformLocation(p,name)
  }
  programs.push(p);return l
 }
 const stage=program(`out vec2 screen;
 void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  screen=p;gl_Position=vec4(p,0.,1.);
 }`,`in vec2 screen;
 uniform vec3 tint;
 uniform float floorLine,grain;
 out vec4 frag;
 float noise(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
 }
 void main(){
  vec2 uv=screen*.5+.5;
  float h=uv.y-floorLine;
  float wall=.84+.105*(1.-uv.y)+.12*exp(-dot(screen*vec2(.82,.68),screen*vec2(.82,.68))*2.);
  float ground=1.-smoothstep(-.04,.117,h);
  float center=.106*(1.-smoothstep(.0,1.27,length(screen*vec2(.9,.65))));
  vec3 color=tint*(wall+ground*.162+center)-vec3(.041,.034,.015)*uv.y;
  color+=.018*exp(-h*h*8.);
  color+=(noise(gl_FragCoord.xy)-.5)*grain;
  frag=vec4(color,1.);
 }`);
 const plane=program(`out vec2 uv;
 void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(uv,0.,1.);
 }`,`in vec2 uv;
 uniform float sizeX,sizeY,centerY,angle;
 out vec4 frag;
 float contact(vec2 a,vec2 r){vec2 u=a/r;return exp(-dot(u,u));}
 void main(){
  vec2 p=vec2(uv.x*sizeX*.5,uv.y*sizeY*.5+centerY);
  float c=cos(angle),s=sin(angle);
  float shadowAlpha=contact(p-vec2(.056,-.002),vec2(.39,.035))*.15;
  shadowAlpha+=contact(p-vec2(.125,.005),vec2(.59,.075))*.061;
  for(int i=0;i<2;i++){
   float side=i==0?1.:-1.;
   float x=side*.147;
   vec2 a=vec2(c*x+s*.038,-(-s*x+c*.038)*.048);
   shadowAlpha+=contact(p-a,vec2(.093+.041*abs(s),.0125))*.45;
   shadowAlpha+=contact(p-a-vec2(.021,.003),vec2(.172,.024))*.13;
  }
  frag=vec4(.075,.064,.059,min(.55,shadowAlpha));
 }`);
 const project=`layout(location=0)in vec3 pos;
 layout(location=4)in float partId;
 ${travelerExpressionGLSL}
 uniform float angle;
 mat3 rotateY(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
 uniform mat3 shadowBasis;
 uniform vec3 key;
 vec4 toLight(vec3 p){
  vec3 q=shadowBasis*(p-vec3(0.,.89,0.));
  return vec4(q.x*.98,q.y*.98,-q.z*.77,1.);
 }
 `;
 const depth=program(project+`layout(location=1)in vec3 normal;
 layout(location=3)in float surfaceId;layout(location=5)in vec2 tex;
 out vec2 cardUV;flat out float card;
 void main(){
  vec3 n=normal;
  vec3 p=trShape(travelerExpression(pos,partId),surfaceId,n);
  gl_Position=toLight(rotateY(angle)*(p*trBuild.x));cardUV=tex;card=surfaceId;
 }`,`in vec2 cardUV;flat in float card;
 ${travelerCutoutGLSL}
 void main(){trCut(card,cardUV);}`);
 const face=program(project+`layout(location=1)in vec3 normal;
 layout(location=2)in vec3 tint;
 layout(location=3)in float surfaceId;
 layout(location=5)in vec2 tex;
 uniform float centerY,sizeX,sizeY;
 out vec3 normalWS,dye,localP,castCoord,renderedP;
 out vec2 chart;
 flat out float code;
 void main(){
  mat3 t=rotateY(angle);vec3 n=normal;
  vec3 p=t*trShape(travelerExpression(pos,partId),surfaceId,n)*trBuild.x;
  gl_Position=vec4(p.x*2./sizeX,((p.y-centerY)-p.z*.039)*2./sizeY,-p.z*.89,1.);
  dye=tint;normalWS=t*n;localP=pos;renderedP=p;
  chart=tex;code=surfaceId;
  castCoord=toLight(p).xyz*.5+.5;
 }`,`in vec3 normalWS,dye,localP,castCoord,renderedP;
 in vec2 chart;
 flat in float code;
 uniform vec3 key,keyColor,fillColor,edge,edgeColor;
 uniform highp sampler2DShadow sun;
 uniform float footprint,ambient;
 out vec4 frag;
 ${realMaterialGLSL}
 ${travelerSurfaceGLSL}
 float shade(vec3 n){
  float a=0.,bias=.000189+.00046*(1.-max(0.,dot(n,key)));
  vec3 gx=dFdx(castCoord),gy=dFdy(castCoord);
  float den=gx.x*gy.y-gx.y*gy.x;
  vec2 tilt=abs(den)<1.e-12?vec2(0.):clamp(vec2(gx.z*gy.y-gy.z*gx.y,gx.x*gy.z-gy.x*gx.z)/den,-2.9,2.9);
  vec2 slope=vec2(.31,.95);
  for(int i=0;i<12;i++){
   slope=mat2(-.737,.676,-.676,-.737)*slope;
   float r=footprint*sqrt(float(i)+.12);
   a+=texture(sun,castCoord+vec3(slope*r,dot(tilt,slope*r)-bias));
  }
  return a/12.;
 }
 void main(){
  vec3 n=normalize(normalWS),v=normalize(vec3(0.,.048,1.));
  if(dot(n,v)<0.)n=-n;
  float sunVis=shade(n);
  if(code==1.&&localP.y>1.49){
   // Replace the sparse shadow noise on the curved temples with a broad
   // soft source. Profile shadows retain a subtle warm shape.
   float filterFace=smoothstep(1.488,1.542,localP.y);
   sunVis=mix(sunVis,mix(.81,1.,smoothstep(-.15,.39,dot(n,key))),filterFace*(.305+.43*smoothstep(.046,.075,abs(localP.x))));
  }
  float ao=.926+.074*sunVis;
  ao*=.965+.035*n.y;
  float shadow=.361+.639*sunVis;
  vec3 c=trShade(dye,localP,renderedP,n,v,code,chart,key,keyColor,fillColor,edge,edgeColor,shadow,ao,ambient,1.018);
  frag=vec4(c,code==1.?0.:1.);
 }`);
 const depthSize=min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
 const map=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,map);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,depthSize,depthSize);
 for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
   [gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],
   [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('角色影图不可用。');
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const film=makePortraitFilm(gl,program);
 // The studio can be idle when the offline maps finish decoding. Ask the
 // owner for one redraw, including when the preview is already at rest.
 const realBank=makeRealMaterialBank(gl,()=>{
  if(!disposed&&typeof invalidate==='function')invalidate()
 });
 function release(list){
  for(const item of list){gl.deleteVertexArray(item.vao);for(const buf of item.buffers)gl.deleteBuffer(buf)}
  list.length=0
 }
 function upload(i,quality,appearance){
  const reserve=quality>.72?[360448,327680,appearance?.style?490000:983040]:[98304,81920,163840];
  const g=new PackedGeometry(reserve[i],617);
  TravelerProfile.drawPiece(g,i,quality,appearance);
  const total=g.data.length/9;
  if(!total||g.types?.length!==total||g.uvs&&g.uvs.length!==2*total)throw Error('角色网格的属性数量不完整。');
  const vao=gl.createVertexArray(),buffers=[];gl.bindVertexArray(vao);
  function buffer(array){
   const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,array,gl.STATIC_DRAW)
  }
  buffer(g.data);
  for(let j=0;j<3;j++){gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,3,gl.FLOAT,false,36,j*12)}
  buffer(g.types);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,1,gl.UNSIGNED_BYTE,false,0,0);
  if(g.bones){buffer(g.bones);gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,1,gl.UNSIGNED_BYTE,false,0,0)}
  if(g.uvs){buffer(g.uvs);gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,2,gl.FLOAT,false,0,0)}
  gl.bindVertexArray(null);return {vao,buffers,total}
 }
 function buildPart(index,quality=1,appearance=null){
  if(disposed)return;
  const id=[TravelerProfile.bodyKey,TravelerProfile.kitKey,TravelerProfile.headKey][index](appearance);
  const prev=pieces[index];
  if(prev&&prev.id===id&&prev.quality>=quality)return;
  const part=upload(index,quality,appearance);
  part.id=id;part.quality=quality;
  if(prev)release([prev]);
  pieces[index]=part;ready=!!(pieces[0]&&pieces[1]&&pieces[2])
 }
 function geometry(){
  gl.vertexAttrib2f(5,-2,-2);gl.vertexAttrib1f(4,0);
  for(const part of pieces){
   gl.bindVertexArray(part.vao);gl.drawArrays(gl.TRIANGLES,0,part.total)
  }
  gl.bindVertexArray(null)
 }
 // Project a small set of anatomical guides with exactly the same
 // expression and landmark warp as the visible face. No color framebuffer
 // is read, and this optional pass is never active during ordinary play.
 let guide=null;
 function disposeGuide(){
  if(guide){
   gl.deleteVertexArray(guide.vao);gl.deleteBuffer(guide.seed);gl.deleteBuffer(guide.result);
   gl.deleteTransformFeedback(guide.target)
  }
  guide=null
 }
 function projectFace(points,appearance,expression){
  if(!ready||disposed||guide===false||!points.length)return null;
  if(points.length>48)throw RangeError('面部控制点过多');
  let capturing=false;
  try{
   if(!guide){
    const pass=program(project+`layout(location=3) in float mat;
     out vec3 anchor;
     void main(){
      vec3 n=vec3(0.,0.,1.);
      anchor=trShape(travelerExpression(pos,partId),mat,n);
      gl_Position=vec4(anchor,1.);
     }`,`out vec4 frag;void main(){frag=vec4(0.);}`,['anchor']);
    guide={pass,vao:gl.createVertexArray(),target:gl.createTransformFeedback(),
     seed:gl.createBuffer(),result:gl.createBuffer(),points:new Float32Array(48*5),out:new Float32Array(48*3)};
    if(!guide.vao||!guide.target||!guide.seed||!guide.result)throw Error('控制点不可用');
    gl.bindVertexArray(guide.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,guide.seed);gl.bufferData(gl.ARRAY_BUFFER,guide.points.byteLength,gl.DYNAMIC_DRAW);
    for(const [a,n,offset] of [[0,3,0],[3,1,12],[4,1,16]]){
     gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,gl.FLOAT,false,20,offset)
    }
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,guide.result);
    gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,guide.out.byteLength,gl.DYNAMIC_READ);
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,null)
   }
   const {pass,vao,seed,result,target,points:input,out}=guide;
   for(let i=0;i<points.length;i++)input.set(points[i],5*i);
   gl.useProgram(pass.p);applyTravelerIdentity(gl,pass,appearance);
   const exp=expression==='smile'?[0,.00012,.81,.089]:expression==='rest'?[0,-.00006,-.09,.053]:[0,.000095,.18,.037];
   gl.uniform4fv(pass.trExpression,exp);
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,seed);
   gl.bufferSubData(gl.ARRAY_BUFFER,0,input,0,points.length*5);
   gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,target);
   gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,result);
   gl.enable(gl.RASTERIZER_DISCARD);
   gl.beginTransformFeedback(gl.POINTS);capturing=true;
   gl.drawArrays(gl.POINTS,0,points.length);gl.endTransformFeedback();capturing=false;
   gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
   gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
   gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,result);
   gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,out,0,points.length*3);
   const active=out.subarray(0,points.length*3);
   if(!active.every(Number.isFinite)||active[1]<1.4)throw Error('无法投影控制点');
   return active
  }catch{
   if(capturing)gl.endTransformFeedback();
   disposeGuide();guide=false;return null
  }finally{
   gl.disable(gl.RASTERIZER_DISCARD);
   gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
   gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,null);
   gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.bindVertexArray(null)
  }
 }
 function render({angles,zoom=1,center=.879,light='neutral',width,height,expression='soft',gazeX=0,gazeY=0,blink=0,appearance=null}){
  if(!ready||disposed)return;
  realBank.prepare(2);
  if(width!==canvas.width)canvas.width=width;
  if(height!==canvas.height)canvas.height=height;
  const w=canvas.width,h=canvas.height;
  const warm=light==='gold',cool=light==='moon';
  const key=unit(warm?[-.93,.49,.31]:cool?[.84,.69,.48]:[-.91,.69,.94]);
  const edge=unit(warm?[.4,.48,-1]:cool?[-.52,.49,-1]:[.78,.74,-.62]);
  const right=unit(cross([0,1,0],key)),up=unit(cross(key,right));
  const basis=new Float32Array([right[0],up[0],key[0],right[1],up[1],key[1],right[2],up[2],key[2]]);
  const v3=(loc,val)=>gl.uniform3fv(loc,val);
  const f=(loc,val)=>gl.uniform1f(loc,val);
  const factor=(appearance?.height||174)/174;
  center*=factor;zoom/=factor;
  const n=angles.length;
  // Three simultaneously rendered facial angles must fit the widest
  // profile, even if the editor is tall and each view is very narrow.
  const span=n===3?.251*factor:.749/zoom;
  const sizeY=max(1.978/zoom,span*h*n/w),sizeX=sizeY*w/h/n;
  const line=.5-center/sizeY;
  const post=film.begin(w,h);
  if(!post)gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.disable(gl.SCISSOR_TEST);
  gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(stage.p);
  v3(stage.tint,warm?[.736,.665,.611]:cool?[.274,.32,.391]:[.687,.671,.69]);
  f(stage.floorLine,line);f(stage.grain,.0051);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  for(let i=0;i<n;i++){
   const angle=angles[i]*PI/180;
   const aim=-clamp(Math.sin(angle)*.00064,-.00059,.00059);
   const exp=expression==='smile'?[aim+gazeX,.00012+gazeY,.81,.089]:expression==='rest'?[gazeX,-.00006+gazeY,-.09,.053]:
    [aim+gazeX,.000095+gazeY,.18,.037];
   if(n===1&&blink>0){
    const shut=clamp(blink,0,1);
    exp[3]+=(.965-exp[3])*shut;
    exp[0]*=1.-.5*shut;exp[1]-=.00014*shut;
   }
   const a=floor(i*w/n),b=floor((i+1)*w/n);
   gl.viewport(a,0,b-a,h);
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.DEPTH_TEST);
   gl.useProgram(plane.p);f(plane.angle,angle);f(plane.sizeX,sizeX);f(plane.sizeY,sizeY);f(plane.centerY,center);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.BLEND);
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
   gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,depthSize,depthSize);
   gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(depth.p);
   applyTravelerIdentity(gl,depth,appearance);
   gl.uniformMatrix3fv(depth.shadowBasis,false,basis);f(depth.angle,angle);gl.uniform4fv(depth.trExpression,exp);geometry();
   if(post)film.bind();else gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.viewport(a,0,b-a,h);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,map);
   gl.useProgram(face.p);realBank.bind(face);f(face.angle,angle);f(face.sizeX,sizeX);f(face.sizeY,sizeY);f(face.centerY,center);
   applyTravelerIdentity(gl,face,appearance);
   gl.uniformMatrix3fv(face.shadowBasis,false,basis);v3(face.key,key);v3(face.edge,edge);
   v3(face.keyColor,warm?[1.32,.848,.463]:cool?[.403,.508,.75]:[1.057,1.019,.977]);
   v3(face.fillColor,warm?[.379,.283,.253]:cool?[.25,.279,.354]:[.277,.281,.333]);
   v3(face.edgeColor,warm?[1.15,.79,.51]:cool?[.90,1.12,1.57]:[1.36,1.40,1.52]);
   f(face.footprint,.72/depthSize);f(face.ambient,cool?.72:1.);
   gl.uniform1i(face.sun,0);gl.uniform4fv(face.trExpression,exp);geometry()
  }
  gl.disable(gl.DEPTH_TEST);gl.bindTexture(gl.TEXTURE_2D,null);
  if(post)film.end(h/sizeY);
  return {width:w,height:h,triangles:pieces.reduce((v,p)=>v+p.total/3,0)}
 }
 function dispose(){
  if(disposed)return;
  disposed=true;ready=false;
  release(pieces.filter(Boolean));pieces=[];film.release();realBank.dispose();gl.deleteTexture(map);gl.deleteFramebuffer(fb);
  disposeGuide();for(const p of programs)gl.deleteProgram(p);
 }
 return {render,buildPart,dispose,projectFace}
}
