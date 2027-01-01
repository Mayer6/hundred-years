'use strict';
// Compact WebGL 2 viewer for a vertex-coloured, indexed visual hull.
// Object coordinates are right-handed, Y up and +Z facing the front.
// Angle 90° presents the left profile, nose pointing screen right.
const MeshPreview=(()=>{
 const {sin,cos,PI,min,max,abs,sqrt,hypot,round,exp}=Math;
 const clamp=(x,a,b)=>min(b,max(a,x)),rad=PI/180;
 const finite=(x,fallback)=>Number.isFinite(x)?x:fallback;
 const turn=a=>((a+180)%360+360)%360-180;
 const normal=a=>{const d=hypot(...a)||1;return a.map(q=>q/d)};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 function contacts(p,x,y,z,unit){
  const feet=[0,1].map(()=>({l:Infinity,r:-Infinity,t:Infinity,b:-Infinity,count:0}));
  for(let i=0;i<p.length;i+=3){
   if((p[i+1]-y)*unit>-.464)continue;
   const X=(p[i]-x)*unit,Z=(p[i+2]-z)*unit;
   const v=feet[+(X>0)];v.l=min(v.l,X);v.r=max(v.r,X);v.t=min(v.t,Z);v.b=max(v.b,Z);v.count++
  }
  return feet.map(f=>f.count?[(f.l+f.r)/2,(f.t+f.b)/2,max(.026,(f.r-f.l)*.63),max(.043,(f.b-f.t)*.58)]:[9,9,.01,.01])
 }
 const modes=['color','clay','wire','raw'];
 function inspect(mesh){
  const p=mesh?.positions,n=mesh?.normals,c=mesh?.colors,index=mesh?.indices;
  if(!(p instanceof Float32Array)||!p.length||p.length%3||p.length>5760000||
    !(n instanceof Float32Array)||n.length!==p.length||
    !(c instanceof Uint8Array||c instanceof Uint8ClampedArray)||c.length!==p.length||
    !(index instanceof Uint32Array||index instanceof Uint16Array)||!index.length||index.length%3||
    index.length>1920000)throw Error('网格缺少有效的位置、法线、颜色或三角形索引。');
  for(let i=0;i<index.length;i++)if(index[i]>=p.length/3)throw Error('三角形索引超出网格范围。');
  let l=Infinity,b=Infinity,z0=Infinity,r=-Infinity,t=-Infinity,z1=-Infinity;
  for(let i=0;i<p.length;i+=3){
   const x=p[i],y=p[i+1],z=p[i+2];
   if(!Number.isFinite(x+y+z+n[i]+n[i+1]+n[i+2]))throw Error('模型中存在无效坐标。');
   l=min(l,x);r=max(r,x);b=min(b,y);t=max(t,y);z0=min(z0,z);z1=max(z1,z)
  }
  const x=(l+r)*.5,y=(t+b)*.5,z=(z0+z1)*.5,h=t-b;
  if(!(h>1e-6&&h<10000)||r-l>6*h||z1-z0>6*h)throw Error('模型高度或比例异常，请重新校准。');
  // Contact ellipses follow the lowest vertices on either side. This
  // covers loose hems, footwear, a single pedestal and asymmetric poses.
  let span=0,radius=0;
  for(let i=0;i<p.length;i+=3){
   const X=(p[i]-x)/h,Y=(p[i+1]-y)/h,Z=(p[i+2]-z)/h;
   const d=X*X+Z*Z;span=max(span,d);radius=max(radius,d+Y*Y);
  }
  const support=contacts(p,x,y,z,1/h);
  return {pivot:new Float32Array([x,y,z,1/h]),width:(r-l)/h,depth:(z1-z0)/h,
   span:sqrt(span),radius:sqrt(radius),support}
 }
 function segments(index){
  const lines=new Uint32Array(index.length*2);
  for(let i=0,k=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],c=index[i+2];
   lines[k++]=a;lines[k++]=b;lines[k++]=b;lines[k++]=c;lines[k++]=c;lines[k++]=a
  }
  return lines
 }
 const planar=`out vec2 screen;
 void main(){
  screen=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(screen,0.,1.);
 }`;
 const attributes=`layout(location=0) in vec3 position;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec3 colour;
 uniform vec4 pivot;
 uniform mat2 yaw;
 uniform mat3 shadowBasis;
 uniform float reach;
 vec3 oriented(vec3 a){ a.xz=yaw*a.xz;return a; }
 vec3 place(){return oriented((position-pivot.xyz)*pivot.w);}
 vec3 toShadow(vec3 p){return shadowBasis*p*reach;}
 `;
 const lightVertex=attributes+`
 void main(){gl_Position=vec4(toShadow(place()),1.);}
 `;
 const modelVertex=(vp='')=>attributes+vp+`
 uniform vec2 stageSize,pan;
 uniform mat2 pitch;
 layout(location=4)in vec2 uv;
 out vec2 bakedUV;
 out vec3 pigment,N,penumbra;
 void main(){
  vec3 p=place();bakedUV=uv;
  N=oriented(normal);pigment=colour;penumbra=.5+.5*toShadow(p);
  ${vp?ViewProjection.glsl.setVertex:''}
  p.yz=pitch*p.yz;
  gl_Position=vec4(2.*(p.xy/stageSize+pan),-p.z*reach,1.);
 }
 `;
 const shadowFunction=`
 uniform highp sampler2DShadow occlusion;
 uniform float texel;
 float visibility(vec3 p,float radius,float bias){
  if(any(lessThan(p,vec3(.001)))||any(greaterThan(p,vec3(.999))))return 1.;
  float acc=0.;
  vec2 dir=vec2(.242,.97);
  for(int j=0;j<12;j++){
   float r=sqrt((float(j)+.32)/12.)*radius;
   dir=mat2(-.737,.676,-.676,-.737)*dir;
   acc+=texture(occlusion,p+vec3(dir*r*texel,-bias));
  }
  return acc/12.;
 }
 `;
 const noShadow=`float visibility(vec3 p,float radius,float bias){return 1.;}
 `;
 const world=`
 in vec2 screen;
 uniform vec2 stageSize,pan,tilt;
 uniform vec4 leftSole,rightSole;
 uniform bool hasMesh;
 uniform mat2 invYaw;
 uniform mat3 shadowBasis;
 uniform float reach;
 out vec4 fragment;
 float grain(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z)-.5;
 }
 float ellipse(vec2 p,vec2 rad){vec2 v=p/rad;return exp(-dot(v,v));}
 float sole(vec2 p,vec4 support){
  vec2 v=p-support.xy;
  return .46*ellipse(v,support.zw)+.20*ellipse(v,support.zw*1.91);
 }
 void main(){
  vec2 uv=(.5*screen-pan)*stageSize;
  float edge=.069*dot(screen,screen)*.59;
  float pool=exp(-dot((screen+vec2(.18,.31))*vec2(.72,.89),(screen+vec2(.18,.31))*vec2(.72,.89)));
  vec3 background=mix(vec3(.633,.673,.708),vec3(.865,.869,.863),pool)-edge;
  vec2 floorXY=vec2(uv.x,uv.y+.5*tilt.x);
  float flatten=max(.083,tilt.y);
  vec2 xz=vec2(floorXY.x,-floorXY.y/flatten);
  float light=1.-smoothstep(-.075,.147,floorXY.y);
  background+=vec3(.089,.081,.076)*light;
  if(hasMesh){
   vec3 p=vec3(xz.x,-.498,xz.y);
   vec3 shade=.5+.5*shadowBasis*p*reach;
   float fade=smoothstep(-.13,.026,tilt.y);
   vec3 boundary=abs(shade-.5);
   float range=length(xz);
   float supportFade=1.-smoothstep(.302,.476,max(max(boundary.x,boundary.y),boundary.z));
   supportFade*=1.-smoothstep(.12,.54,range);
   float shadow=0.;
   if(supportFade>.002)shadow=(1.-visibility(shade,8.+43.*range,.0015))*supportFade;
   float bounce=.117*ellipse(xz-vec2(.028,.073),vec2(.21,.43));
   float castShade=.194*shadow+.041*ellipse(xz,vec2(.35,.41));
   vec2 localGround=invYaw*xz;
   float contact=sole(localGround,leftSole)+sole(localGround,rightSole);
   background=mix(background,vec3(.136,.154,.168),fade*min(.79,bounce+castShade+.91*contact))
     +vec3(.005*grain(gl_FragCoord.xy));
  }
  fragment=vec4(background,1.);
 }
 `;
 const material=(isProjected=false)=>`
 in vec3 pigment,N,penumbra;
 in vec2 bakedUV;
 uniform highp sampler2D cloth;
 uniform bool hasDye;
 uniform vec3 eye,light;
 uniform int mode;
 out vec4 fragment;
 void main(){
  vec3 paint=${isProjected?'vpColour(pigment)':'pigment'};
  if(hasDye){
   // UV gutter pixels are transparent black. Re-normalize coverage
   // after mip filtering, instead of darkening a grazing surface.
   vec4 dye=texture(cloth,bakedUV);
   paint=dye.a>.054?min(vec3(1.),dye.rgb/dye.a):pigment;
  }
  if(mode==3){fragment=vec4(paint,1.);return;}
  vec3 n=normalize(N+vec3(1.e-7));
  if(dot(n,eye)<0.)n=-n;
  vec3 fill=normalize(vec3(1.,.34,.21));
  vec3 edge=normalize(vec3(.74,.62,-.74));
  float d=dot(n,light);
  float vis=visibility(penumbra,1.44,.00039+.0016*(1.-max(.0,d)));
  float incident=clamp((d+.21)/1.21,.0,1.)*(.24+.76*vis);
  float rim=pow(max(.0,dot(edge,n)),2.3);
  float top=clamp(.5+.5*n.y,.0,1.);
  vec3 tint=pow(max(vec3(.001),paint),vec3(2.2));
  vec3 base=mode==1?vec3(.656,.531,.43):mode==2?vec3(.492,.594,.584):tint;
  vec3 irradiance=mix(vec3(.39,.366,.354),vec3(.678,.694,.751),top)
   +vec3(.772,.722,.663)*incident+vec3(.136,.17,.22)*max(.0,dot(n,fill));
  float falloff=pow(1.-clamp(dot(n,eye),.0,1.),3.);
  float shine=pow(max(.0,dot(n,normalize(light+eye))),mode==1?26.:41.);
  float gloss=mode==1?.062:.025;
  // The source colours are already lit. Keep their midtones and preserve
  // surface depth using the shared ambient and low-contrast directional pass.
  if(mode==0)irradiance=mix(irradiance,vec3(1.),.29);
  vec3 result=base*irradiance+.065*rim*vec3(.71,.82,1.)+
   vec3(gloss*shine*vis)+vec3(.017,.02,.028)*falloff;
  vec3 excess=max(result-.743,vec3(.0));
  result=min(result,vec3(.743))+.257*(1.-exp(-excess/.257));
  vec3 srgb=pow(max(result,vec3(0.)),vec3(1./2.2));
  if(mode==4)srgb=mix(vec3(.045,.124,.13),vec3(.178,.306,.31),.42+.58*top);
  fragment=vec4(srgb,1.);
 }
 `;


 const sun=normal([-.68,.85,.936]),side=normal(cross([0,1,0],sun)),up=normal(cross(sun,side));
 const lightAxes=new Float32Array([side[0],up[0],-sun[0],side[1],up[1],-sun[1],side[2],up[2],-sun[2]]);
 const noModel={pivot:[0,0,0,1],radius:.5,span:.15,support:[[9,9,.01,.01],[9,9,.01,.01]]};
 function program(gl,vs,fs){
  const p=gl.createProgram(),temp=[];
  if(!p)throw Error('无法创建 WebGL 程序。');
  try{
   for(const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const shader=gl.createShader(kind);
    if(!shader)throw Error('无法创建着色器。');
    temp.push(shader);
    gl.shaderSource(shader,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))
     throw Error('预览着色器编译失败。'+gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader)
   }
   gl.linkProgram(p);
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('预览着色器链接失败。'+gl.getProgramInfoLog(p));
   const uniforms=new Map();
   return {p,u(id){
    if(!uniforms.has(id))uniforms.set(id,gl.getUniformLocation(p,id));
    return uniforms.get(id)
   }}
  }catch(error){gl.deleteProgram(p);throw error}
  finally{for(const sh of temp)gl.deleteShader(sh)}
 }
 function makeShadow(gl){
  const size=min(1536,gl.getParameter(gl.MAX_TEXTURE_SIZE)||0);
  if(size<512)return null;
  let depth=null,fbo=null,complete=false;
  try{
   depth=gl.createTexture();fbo=gl.createFramebuffer();
   if(!depth||!fbo)return null;
   const tex=gl.TEXTURE_2D;
   gl.bindTexture(tex,depth);
   gl.texStorage2D(tex,1,gl.DEPTH_COMPONENT24,size,size);
   for(const [id,val] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
    [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])
    gl.texParameteri(tex,id,val);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,tex,depth,0);
   gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
   complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
   return complete?{depth,fbo,size}:null
  }finally{
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);
   if(!complete){
    if(depth)gl.deleteTexture(depth);
    if(fbo)gl.deleteFramebuffer(fbo)
   }
  }
 }
 // Sort triangle centres on a Morton curve, then bound groups of eight
 // faces in a flat binary tree. Picking tests both windings, exactly as in
 // the two-sided preview. Vertex-to-leaf links permit incremental refits
 // without rebuilding the tree during a stroke.
 function makePicker(mesh){
  const p=mesh.positions,t=mesh.indices,n=mesh.normals,nv=p.length/3,nf=t.length/3;
  const group=8,leaves=Math.ceil(nf/group),base=2**Math.ceil(Math.log2(leaves));
  const box=new Float32Array(base*2*6),offset=new Uint32Array(nv+1),links=new Uint32Array(t.length);
  const seen=new Uint8Array(base*2),dirty=new Uint32Array(base),stack=new Uint32Array(64);
  let order;
  function morton(){
   let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
   for(let i=0;i<p.length;i+=3){
    x0=min(x0,p[i]);x1=max(x1,p[i]);y0=min(y0,p[i+1]);y1=max(y1,p[i+1]);z0=min(z0,p[i+2]);z1=max(z1,p[i+2])
   }
   const expand=v=>{
    v=(v|(v<<16))&0x030000ff;v=(v|(v<<8))&0x0300f00f;
    v=(v|(v<<4))&0x030c30c3;return (v|(v<<2))&0x09249249
   };
   const sx=341/max(.000001,x1-x0),sy=341/max(.000001,y1-y0),sz=341/max(.000001,z1-z0);
   const key=new Uint32Array(nf),counts=new Uint32Array(1024);
   let src=new Uint32Array(nf),dst=new Uint32Array(nf);
   for(let i=0,j=0;i<nf;i++,j+=3){
    const a=t[j]*3,b=t[j+1]*3,c=t[j+2]*3;
    const x=expand(((p[a]+p[b]+p[c]-3*x0)*sx)|0);
    const y=expand(((p[a+1]+p[b+1]+p[c+1]-3*y0)*sy)|0);
    const z=expand(((p[a+2]+p[b+2]+p[c+2]-3*z0)*sz)|0);
    key[i]=x|(y<<1)|(z<<2);src[i]=i;
    offset[t[j]+1]++;offset[t[j+1]+1]++;offset[t[j+2]+1]++
   }
   for(let shift=0;shift<30;shift+=10){
    counts.fill(0);
    for(let i=0;i<nf;i++)counts[(key[i]>>>shift)&1023]++;
    for(let i=0,s=0;i<1024;i++){const k=counts[i];counts[i]=s;s+=k}
    for(let i=0;i<nf;i++){const id=src[i];dst[counts[(key[id]>>>shift)&1023]++]=id}
    const tmp=src;src=dst;dst=tmp
   }
   for(let i=1;i<=nv;i++)offset[i]+=offset[i-1];
   const cursor=offset.slice();
   for(let i=0;i<nf;i++){
    const j=src[i]*3,leaf=base+(i>>>3);
    links[cursor[t[j]]++]=leaf;links[cursor[t[j+1]]++]=leaf;links[cursor[t[j+2]]++]=leaf
   }
   return src
  }
  function leaf(id){
   const start=(id-base)*group,end=min(nf,start+group),a=6*id;
   let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
   for(let j=start;j<end;j++){
    const k=order[j]*3;
    for(let i=k;i<k+3;i++){
     const h=3*t[i],x=p[h],y=p[h+1],z=p[h+2];
     x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y);z0=min(z0,z);z1=max(z1,z)
    }
   }
   box[a]=x0;box[a+1]=y0;box[a+2]=z0;box[a+3]=x1;box[a+4]=y1;box[a+5]=z1
  }
  function join(id){
   const a=id*6,b=a*2;
   for(let i=0;i<3;i++){box[a+i]=min(box[b+i],box[b+i+6]);box[a+3+i]=max(box[b+i+3],box[b+i+9])}
  }
  function refit(changed){
   if(!changed||changed.length>nv*.34){
    for(let i=base;i<base*2;i++)leaf(i);
    for(let i=base-1;i>0;i--)join(i);
    return
   }
   let count=0;
   for(let i=0;i<changed.length;i++){
    const id=changed[i];
    for(let k=offset[id];k<offset[id+1];k++){
     const a=links[k];if(!seen[a]){seen[a]=1;dirty[count++]=a}
    }
   }
   while(count){
    let next=0;
    for(let i=0;i<count;i++){
     const id=dirty[i];seen[id]=0;
     if(id>=base)leaf(id);else join(id);
     const parent=id>>>1;
     if(parent&&!seen[parent]){seen[parent]=1;dirty[next++]=parent}
    }
    count=next
   }
  }
  function cast(origin,view,distance){
   const [ox,oy,oz]=origin,dx=-view[0],dy=-view[1],dz=-view[2];
   const rx=abs(dx)<1e-14?0:1/dx,ry=abs(dy)<1e-14?0:1/dy,rz=abs(dz)<1e-14?0:1/dz;
   let top=1,best=distance,face=-1,u=0,v=0;
   const range=id=>{
    const a=6*id;
    if(box[a]>box[a+3])return Infinity;
    let lo=0,hi=best+1e-8;
    if(rx){const x=(box[a]-ox)*rx,y=(box[a+3]-ox)*rx;lo=max(lo,min(x,y));hi=min(hi,max(x,y))}
    else if(ox<box[a]||ox>box[a+3])return Infinity;
    if(lo>hi)return Infinity;
    if(ry){const x=(box[a+1]-oy)*ry,y=(box[a+4]-oy)*ry;lo=max(lo,min(x,y));hi=min(hi,max(x,y))}
    else if(oy<box[a+1]||oy>box[a+4])return Infinity;
    if(lo>hi)return Infinity;
    if(rz){const x=(box[a+2]-oz)*rz,y=(box[a+5]-oz)*rz;lo=max(lo,min(x,y));hi=min(hi,max(x,y))}
    else if(oz<box[a+2]||oz>box[a+5])return Infinity;
    return lo<=hi?lo:Infinity
   };
   stack[0]=1;
   while(top){
    const id=stack[--top];if(range(id)===Infinity)continue;
    if(id<base){
     const left=id*2,right=left+1,near=range(left),far=range(right);
     if(near<far){if(far!==Infinity)stack[top++]=right;stack[top++]=left}
     else{if(near!==Infinity)stack[top++]=left;if(far!==Infinity)stack[top++]=right}
     continue
    }
    const start=(id-base)*group,end=min(nf,start+group);
    for(let j=start;j<end;j++){
     const tri=order[j],k=tri*3,a=3*t[k],b=3*t[k+1],c=3*t[k+2];
     const x=p[a],y=p[a+1],z=p[a+2],ax=p[b]-x,ay=p[b+1]-y,az=p[b+2]-z;
     const bx=p[c]-x,by=p[c+1]-y,bz=p[c+2]-z;
     const sx=dy*bz-dz*by,sy=dz*bx-dx*bz,sz=dx*by-dy*bx;
     const det=ax*sx+ay*sy+az*sz;if(abs(det)<1e-14)continue;
     const tx=ox-x,ty=oy-y,tz=oz-z,one=(sx*tx+sy*ty+sz*tz)/det;
     if(one< -1e-7||one>1.0000001)continue;
     const qx=ty*az-tz*ay,qy=tz*ax-tx*az,qz=tx*ay-ty*ax;
     const two=(qx*dx+qy*dy+qz*dz)/det;
     if(two< -1e-7||one+two>1.0000001)continue;
     const depth=(qx*bx+qy*by+qz*bz)/det;
     if(depth<0||depth>best+1e-8||abs(depth-best)<1e-8&&tri<face)continue;
     face=tri;best=depth;u=one;v=two
    }
   }
   if(face<0)return null;
   const k=face*3,indices=[t[k],t[k+1],t[k+2]],barycentric=[1-u-v,u,v];
   const center=[ox+best*dx,oy+best*dy,oz+best*dz];
   const axis=normal([0,1,2].map(a=>n[3*indices[0]+a]*(1-u-v)+n[3*indices[1]+a]*u+n[3*indices[2]+a]*v));
   return {triangle:face,face,center,point:center,normal:axis,view,indices,barycentric}
  }
  order=morton();refit();
  return {cast,refit}
 }
 // A procedural circle drawn after the model. It is never included in
 // captures, object textures or source rasters.
 const brushVertex=`
 uniform vec2 indicator,brushSpan;
 out vec2 circle;
 void main(){
  int k=gl_VertexID;
  circle=vec2(k==1||k==2||k==4?1.:-1.,k==2||k==4||k==5?1.:-1.);
  gl_Position=vec4(indicator+circle*brushSpan,0.,1.);
 }
 `;
 const brushFragment=`
 in vec2 circle;
 uniform vec3 brushHue;
 uniform float brushSize;
 out vec4 fragment;
 void main(){
  float r=length(circle)*(brushSize+3.);
  float delta=abs(r-brushSize);
  float outer=1.-smoothstep(1.24,2.3,delta);
  float inner=1.-smoothstep(.24,.98,delta);
  float dotMask=1.-smoothstep(1.,2.,r);
  float wash=.042*(1.-smoothstep(brushSize-.8,brushSize+.8,r));
  vec3 rgb=mix(vec3(.055,.068,.075),brushHue,max(inner,dotMask));
  fragment=vec4(rgb,clamp(outer*.86+dotMask*.91+wash,0.,1.));
 }
 `;

 function create(canvas,{onView,onError}={}){
  const gl=canvas?.getContext?.('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  if(!gl)throw Error('当前浏览器无法启用 WebGL 2 三维预览。');
  const host=canvas.ownerDocument?.defaultView||globalThis;
  let floor=null,solid=null,shadow=null,shadowPass=null,shadowAngle=null,meshes=null,model=null,metric=noModel;
  let projected=null,sourceFrames=null,projection=null,neutral=null;
  let angle=0,elevation=0,zoom=1,pan=[0,0],mode=0,spinning=false,frame=0,lastTime=null;
  let lost=false,dead=false,observer=null,limit=4096;
  const points=new Map(),detach=[];
  const oldCursor=canvas.style.cursor;
  let picker=null,tool=null,stroke=null,hover=null,space=false,indicator=null;
  const previousTouch=canvas.style.touchAction,tab=canvas.getAttribute('tabindex'),label=canvas.getAttribute('aria-label');
  function freeMesh(m){
   if(!m)return;
   for(const v of m.buffers)gl.deleteBuffer(v);
   if(m.dye)gl.deleteTexture(m.dye);
   gl.deleteVertexArray(m.vao)
  }
  function release(){
   if(!lost){
    freeMesh(meshes);
    projection?.dispose();
    if(neutral)gl.deleteTexture(neutral);
    for(const x of [floor,solid,shadowPass,projected,indicator])if(x)gl.deleteProgram(x.p);
    if(shadow){gl.deleteTexture(shadow.depth);gl.deleteFramebuffer(shadow.fbo)}
   }
   meshes=floor=solid=shadow=shadowPass=shadowAngle=projection=projected=neutral=indicator=null
  }
  function init(){
   try{
    limit=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)||4096;
    shadow=makeShadow(gl);const lighting=shadow?shadowFunction:noShadow;
    floor=program(gl,planar,lighting+world);
    solid=program(gl,modelVertex(),lighting+material());
    if(tool)indicator=program(gl,brushVertex,brushFragment);
    if(shadow)shadowPass=program(gl,lightVertex,'void main(){}');
    gl.activeTexture(gl.TEXTURE0+4);neutral=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,neutral);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0);
    gl.depthFunc(gl.LEQUAL);gl.clearDepth(1);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
   }catch(error){release();throw error}
  }
  function buffer(m,target,data,dynamic=false){
   const b=gl.createBuffer();
   if(!b)throw Error('显存不足，请降低建模精度后重试。');
   m.buffers.push(b);gl.bindBuffer(target,b);gl.bufferData(target,data,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);return b
  }
  function upload(mesh){
   const m={vao:gl.createVertexArray(),buffers:[],lines:null,count:mesh.indices.length,
    type:mesh.indices instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT};
   if(!m.vao)throw Error('无法创建三维网格。');
   try{
    gl.bindVertexArray(m.vao);
    const atlas=mesh.atlas;
    let index=mesh.indices;
    const source=[mesh.positions,mesh.normals,mesh.colors];
    if(atlas){
     for(let j=0;j<3;j++){
      const v=source[j],arr=new v.constructor(3*atlas.source.length);
      for(let i=0;i<atlas.source.length;i++){
       const k=3*atlas.source[i];arr[3*i]=v[k];arr[3*i+1]=v[k+1];arr[3*i+2]=v[k+2]
      }
      source[j]=arr
     }
     buffer(m,gl.ARRAY_BUFFER,atlas.uv);gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,2,gl.FLOAT,false,0,0);
     gl.activeTexture(gl.TEXTURE0+4);m.dye=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,m.dye);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,atlas.width,atlas.height,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas.pixels);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
     gl.activeTexture(gl.TEXTURE0);
     index=atlas.indices;m.type=gl.UNSIGNED_INT;
    }
    m.mapping=atlas?.source||null;m.dynamic=[];m.streams=source.slice(0,2);
    m.blocks=new Uint8Array(Math.ceil(source[0].length/(3*256)));
    for(const [loc,data] of source.entries()){
     const handle=buffer(m,gl.ARRAY_BUFFER,data,loc<2);
     if(loc<2)m.dynamic.push(handle);
     gl.enableVertexAttribArray(loc);
     gl.vertexAttribPointer(loc,3,loc===2?gl.UNSIGNED_BYTE:gl.FLOAT,loc===2,0,0)
    }
    m.index=buffer(m,gl.ELEMENT_ARRAY_BUFFER,index);m.facets=index;
    return m
   }catch(error){freeMesh(m);throw error}
   finally{gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null)}
  }
  function setMesh(mesh){
   if(dead)return false;
   const bounds=mesh==null?noModel:inspect(mesh);
   if(stroke)stopStroke(true);
   const next=mesh==null||lost?null:upload(mesh);
   picker=tool=hover=null;space=false;canvas.style.cursor=oldCursor;
   if(!lost){projection?.dispose();freeMesh(meshes)}
   sourceFrames=projection=null;
   model=mesh||null;metric=bounds;meshes=next;shadowAngle=null;
   request();return true
  }
  function setFrames(frames){
   if(dead)return false;
   if(frames==null){
    if(!lost)projection?.dispose();
    sourceFrames=projection=null;request();return true
   }
   if(!model||lost||meshes?.dye||typeof ViewProjection==='undefined')return false;
   if(!projected){
    const vp=ViewProjection.glsl;
    projected=program(gl,modelVertex(vp.vertex),(shadow?shadowFunction:noShadow)+vp.fragment+material(true))
   }
   // Keep the current model intact if allocation or calibration fails.
   const next=ViewProjection.create(gl,program,model,frames,meshes);
   projection?.dispose();projection=next;sourceFrames=frames;request();return true
  }
  // Positions are updated in their original index order. A baked texture
  // has seam vertices. Each source vertex can therefore have several GPU
  // destinations. The UV, topology, colour and calibration buffers stay put.
  function refresh(changed){
   if(dead||!model)return false;
   const count=model.positions.length/3;
   if(changed!=null){
    if(!Array.isArray(changed)&&!(changed instanceof Uint32Array)&&!(changed instanceof Int32Array))return false;
    if(!changed.length)return true;
    for(let i=0;i<changed.length;i++)if(!Number.isInteger(changed[i])||changed[i]<0||changed[i]>=count)return false
   }
   picker?.refit(changed);
   // A stroke can move a boot without changing body height. Refit its
   // contact after the stroke or history travel while preserving framing.
   if(!stroke)metric.support=contacts(model.positions,...metric.pivot);
   if(lost||!meshes)return true;
   const m=meshes,p=model.positions,n=model.normals,mapped=m.mapping;
   const all=!changed||changed.length>count*.32;
   const span=256,blocks=m.blocks;
   if(mapped){
    if(!m.redirect){
     const head=new Int32Array(count).fill(-1),next=new Int32Array(mapped.length);
     for(let i=0;i<mapped.length;i++){const v=mapped[i];next[i]=head[v];head[v]=i}
     m.redirect={head,next}
    }
    const a=m.streams[0],b=m.streams[1];
    const remap=(i,index)=>{
     const j=3*i,k=3*index;blocks[i>>>8]=1;
     a[j]=p[k];a[j+1]=p[k+1];a[j+2]=p[k+2];
     b[j]=n[k];b[j+1]=n[k+1];b[j+2]=n[k+2]
    };
    if(all){for(let i=0;i<mapped.length;i++)remap(i,mapped[i])}
    else{
     const {head,next}=m.redirect;
     for(let j=0;j<changed.length;j++){
      const id=changed[j];
      for(let i=head[id];i!==-1;i=next[i])remap(i,id)
     }
    }
   }else if(!all)for(const id of changed)blocks[id>>>8]=1;
   const size=m.streams[0].length;
   for(let stream=0;stream<2;stream++){
    gl.bindBuffer(gl.ARRAY_BUFFER,m.dynamic[stream]);
    const data=m.streams[stream];
    if(all)gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
    else for(let i=0;i<blocks.length;){
     if(!blocks[i]){i++;continue}
     const begin=i;
     do{i++}while(i<blocks.length&&(blocks[i]||blocks[i+1]));
     const lo=begin*span*3,hi=min(i*span*3,size);
     gl.bufferSubData(gl.ARRAY_BUFFER,lo*4,data,lo,hi-lo)
    }
   }
   blocks.fill(0);gl.bindBuffer(gl.ARRAY_BUFFER,null);shadowAngle=null;request();return true
  }
  // Orthographic transform shared by drawing, picking and screen-space
  // dragging. Axes are in the mesh's unrotated metre coordinate system.
  function camera(w,h){
   const aspect=w/h,a=angle*rad,b=elevation*rad;
   const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
   const yaw=[ca,-sa,sa,ca],reach=.91/max(.525,metric.radius);
   const scale=max(1.292,2.24*metric.span/aspect,2.17*metric.radius)/zoom;
   const stage=[scale*aspect,scale];
   const right=[ca,0,sa],up=[sa*sb,cb,-ca*sb],view=[-sa*cb,sb,ca*cb];
   return {ca,sa,cb,sb,yaw,reach,stage,right,up,view}
  }
  function ray(point){
   if(!model||dead||lost)return null;
   const [w,h]=dimensions(false),{stage,view,right,up,reach}=camera(w,h);
   const k=metric.pivot,depth=1/(reach*k[3]),dx=(point.x-pan[0])*stage[0]/k[3],dy=(point.y-pan[1])*stage[1]/k[3];
   const start=[0,1,2].map(i=>k[i]+right[i]*dx+up[i]*dy+view[i]*depth);
   picker??=makePicker(model);
   return picker.cast(start,view,depth*2)
  }
  function pick(clientX,clientY){
   if(!Number.isFinite(clientX)||!Number.isFinite(clientY))return null;
   const pos=point({clientX,clientY});
   if(abs(pos.x)>.5||abs(pos.y)>.5)return null;
   return ray(pos)
  }
  function setBrush(options){
   if(dead)return false;
   if(options==null){
    stopStroke(true);tool=null;hover=null;space=false;canvas.style.cursor=oldCursor;
    request();return true
   }
   const {brush,mode='drag',radius=.04,strength=.55,mirror=false,onChange,onEnd}=options;
   if(!model||!brush?.mesh||brush.mesh.positions!==model.positions||brush.mesh.normals!==model.normals||
    brush.mesh.indices!==model.indices)throw Error('请先在预览中加载当前笔刷对应的网格。');
   if(!['drag','smooth','inflate','deflate'].includes(mode)||
    !['begin','dab','end','cancel'].every(name=>typeof brush[name]==='function'))
    throw Error('雕刻工具设置无效。');
   if(!Number.isFinite(radius)||radius<.0001||radius>4||!Number.isFinite(strength))throw Error('请检查画笔半径和力度。');
   if(!lost&&!indicator)indicator=program(gl,brushVertex,brushFragment);
   stopStroke(true);
   picker??=makePicker(model);spinning=false;lastTime=null;
   tool={brush,mode,radius,strength:clamp(strength,0,1),mirror:!!mirror,onChange,onEnd};
   canvas.style.cursor=space?'grab':'crosshair';request();return true
  }
  function showCircle(w,h,stage){
   if(!tool||!indicator||!hover||space||points.size===2||(!stroke&&points.size))return;
   const radius=max(2,tool.radius*metric.pivot[3]*h/stage[1]);
   const {p,u}=indicator;
   const color=hover.over?tool.mode==='deflate'?[1,.685,.379]:tool.mode==='smooth'?[.653,.928,1]:[1,.971,.893]:[.713,.742,.75];
   gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.useProgram(p);gl.uniform2f(u('indicator'),hover.x*2,hover.y*2);
   gl.uniform2f(u('brushSpan'),2*(radius+3)/w,2*(radius+3)/h);
   gl.uniform1f(u('brushSize'),radius);gl.uniform3fv(u('brushHue'),color);
   gl.drawArrays(gl.TRIANGLES,0,6);gl.disable(gl.BLEND)
  }
  function stopStroke(cancel=false){
   if(!stroke)return false;
   const item=stroke;stroke=null;
   const {brush,onEnd}=item.config;
   let changed=false;
   try{
    if(cancel){
     const restored=brush.cancel();
     if(restored||item.changed)refresh(brush.changed?.length?brush.changed:null)
    }else{
     const accepted=brush.end();changed=accepted===false?false:item.changed;
     if(changed)metric.support=contacts(model.positions,...metric.pivot)
    }
   }catch(error){if(typeof onError==='function')onError(error);else throw error}
   finally{if(typeof onEnd==='function')onEnd(changed)}
   return changed
  }
  function dab(hit,delta,event){
   const s=stroke;if(!s||!hit)return false;
   const {brush,mode,mirror,strength,radius,onChange}=s.config;
   const pressure=event.pointerType==='pen'&&event.pressure>0?clamp(event.pressure,.07,1):1;
   const input={...hit,mode,mirror,strength,radius,delta,pressure};
   let changed;
   try{changed=brush.dab(input)}
   catch(error){stopStroke(true);if(typeof onError==='function')onError(error);else throw error;return false}
   if(!changed)return false;
   s.changed=true;refresh(brush.changed?.length?brush.changed:null);
   if(typeof onChange==='function')onChange(input);
   return true
  }
  function advance(prev,next,e){
   const s=stroke,{stage,right,up}=camera(...dimensions(false));
   const dx=(next.x-prev.x)*stage[0]/metric.pivot[3],dy=(next.y-prev.y)*stage[1]/metric.pivot[3];
   hover=next;
   if(s.config.mode==='drag'){
    hover.over=true;
    if(dx||dy){
     // The core caps each per-vertex drag to protect triangle orientation.
     // Subdivide sparse pointer events, so a fast stroke still tracks a
     // small brush. Do not accumulate tail steps after a rejected edit.
     const steps=min(8,max(1,Math.ceil(hypot(dx,dy)/(.245*s.config.radius))));
     const delta=[0,1,2].map(i=>(dx*right[i]+dy*up[i])/steps);
     for(let i=0;i<steps&&stroke===s;i++)if(!dab(s.hit,delta,e))break
    }
   }else{
    // Even spacing avoids pressure depending on the mouse polling rate.
    const distance=hypot(dx,dy),step=max(.00025,s.config.radius*.215);
    if(distance>0){
     const stride=max(step,distance/24);
     let walked=max(0,stride-s.travel);
     while(walked<=distance&&stroke===s){
      const w=walked/distance;
      const hit=ray({x:prev.x+(next.x-prev.x)*w,y:prev.y+(next.y-prev.y)*w});
      if(hit)dab(hit,[0,0,0],e);
      walked+=stride
     }
     s.travel=clamp(stride-(walked-distance),0,step)
    }
    hover.over=!!ray(next)
   }
   request()
  }

  function bounds(){
   const rect=canvas.getBoundingClientRect();
   return {w:max(1,rect.width||canvas.clientWidth||1),h:max(1,rect.height||canvas.clientHeight||1),x:rect.left,y:rect.top}
  }
  function dimensions(capture){
   const {w,h}=bounds();
   const dpr=capture?2560/max(w,h):min(2.25,host.devicePixelRatio||1);
   const scale=min(dpr,limit/max(w,h),sqrt((capture?5600000:3700000)/(w*h)));
   return [max(1,round(w*scale)),max(1,round(h*scale))]
  }
  function render(capture=false){
   if(lost||dead)return false;
   const [w,h]=dimensions(capture);
   if(canvas.width!==w)canvas.width=w;
   if(canvas.height!==h)canvas.height=h;
   const {ca,sa,cb,sb,yaw,reach,stage}=camera(w,h),m=meshes;
   function activate(pass,lit=true){
    const {p,u}=pass;
    gl.useProgram(p);
    gl.uniformMatrix2fv(u('yaw'),false,yaw);
    gl.uniformMatrix3fv(u('shadowBasis'),false,lightAxes);
    gl.uniform4fv(u('pivot'),metric.pivot);
    gl.uniform1f(u('reach'),reach);
    if(!lit)return;
    gl.uniform2fv(u('pan'),pan);gl.uniform2fv(u('stageSize'),stage);
    if(shadow){
     gl.uniform1i(u('occlusion'),0);gl.uniform1f(u('texel'),1/shadow.size)
    }
   }
   gl.activeTexture(gl.TEXTURE0);
   if(m&&shadow&&shadowAngle!==angle){
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadow.fbo);
    gl.viewport(0,0,shadow.size,shadow.size);
    gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
    activate(shadowPass,false);gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES,m.count,m.type,0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowAngle=angle
   }
   gl.bindTexture(gl.TEXTURE_2D,shadow?.depth||null);
   gl.bindVertexArray(null);gl.viewport(0,0,w,h);
   gl.disable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
   activate(floor);
   gl.uniformMatrix2fv(floor.u('invYaw'),false,[ca,sa,-sa,ca]);
   gl.uniform2f(floor.u('tilt'),cb,sb);
   gl.uniform4fv(floor.u('leftSole'),metric.support[0]);
   gl.uniform4fv(floor.u('rightSole'),metric.support[1]);
   gl.uniform1i(floor.u('hasMesh'),m?1:0);
   gl.drawArrays(gl.TRIANGLES,0,3);
   if(!m)return true;
   gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(m.vao);
   const textured=projection&&(mode===0||mode===3),body=textured?projected:solid;
   activate(body);
   if(textured)projection.bind(body,angle);
   const dyed=m.dye&&!textured&&(mode===0||mode===3);
   gl.uniform1i(body.u('hasDye'),dyed?1:0);
   gl.uniform1i(body.u('cloth'),4);
   gl.activeTexture(gl.TEXTURE0+4);gl.bindTexture(gl.TEXTURE_2D,dyed?m.dye:neutral);gl.activeTexture(gl.TEXTURE0);
   gl.uniformMatrix2fv(body.u('pitch'),false,[cb,sb,-sb,cb]);
   gl.uniform3f(body.u('eye'),0,sb,cb);
   gl.uniform3fv(body.u('light'),sun);
   gl.uniform1i(body.u('mode'),mode);
   if(mode===2){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1)}
   gl.drawElements(gl.TRIANGLES,m.count,m.type,0);
   if(mode===2){
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if(!m.lines)m.lines=buffer(m,gl.ELEMENT_ARRAY_BUFFER,segments(m.facets));
    else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.lines);
    gl.uniform1i(solid.u('mode'),4);
    gl.drawElements(gl.LINES,m.count*2,gl.UNSIGNED_INT,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.index)
   }
   gl.bindVertexArray(null);
   if(!capture)showCircle(w,h,stage);
   return true
  }

  function notify(){
   if(typeof onView==='function')onView(angle,zoom,elevation)
  }
  function stopFrame(){
   if(frame)host.cancelAnimationFrame?.(frame);frame=0;lastTime=null
  }
  function request(){
   if(dead||lost||frame)return;
   if(typeof host.requestAnimationFrame!=='function'){render();return}
   frame=host.requestAnimationFrame(tick)
  }
  function tick(time){
   frame=0;
   if(lost||dead)return;
   if(spinning&&model&&!points.size){
    const seconds=lastTime==null?0:clamp((time-lastTime)*.001,0,.10);
    angle=turn(angle+seconds*18);lastTime=time;
    if(seconds)notify()
   }else lastTime=null;
   render();
   if(spinning&&model&&!points.size)request()
  }
  function spin(on){spinning=!!on&&!tool;lastTime=null;request();return spinning}
  function setMode(name){
   const index=modes.indexOf(name);
   if(index<0||dead)return false;
   mode=index;request();return true
  }
  function setView(degrees,pitch=0,size=1){
   if(dead)return false;
   if(stroke)stopStroke(true);hover=null;
   angle=turn(finite(degrees,0));elevation=clamp(finite(pitch,0),-78,78);
   zoom=clamp(finite(size,1),.45,7.5);pan=[0,0];
   notify();request();return true
  }
  function translate(x,y){
   // Keep the centre recoverable at wide views, while still allowing the
   // face or the feet to fill a close-up at the upper end of the zoom.
   const limit=.45+.44*zoom;pan=[clamp(x,-limit,limit),clamp(y,-limit,limit)]
  }
  function move(from,to,ratio=1){
   const target=clamp(zoom*ratio,.45,7.5),k=target/zoom;
   zoom=target;translate(to.x+(pan[0]-from.x)*k,to.y+(pan[1]-from.y)*k)
  }
  function rotate(dx,dy){
   angle=turn(angle+dx);elevation=clamp(elevation+dy,-78,78)
  }
  function point(event){
   const {w,h,x,y}=bounds();
   return {x:(event.clientX-x)/w-.5,y:.5-(event.clientY-y)/h,px:event.clientX,py:event.clientY}
  }
  function pair(){
   const [a,b]=points.values();
   return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,d:max(4,hypot(a.px-b.px,a.py-b.py))}
  }
  function pointerDown(e){
   if(e.button>2||points.size>=2)return;
   e.preventDefault();
   canvas.focus?.({preventScroll:true});
   try{canvas.setPointerCapture?.(e.pointerId)}catch{}
   const p=point(e);
   p.pan=e.button!==0||e.shiftKey;points.set(e.pointerId,p);
   lastTime=null;
   if(points.size===2){
    stopStroke(true);hover=null;
    for(const a of points.values())a.navigate=true;
    request();return
   }
   p.navigate=!!(p.pan||space||!tool);
   if(p.navigate){hover=null;request();return}
   const hit=ray(p);p.over=!!hit;hover=p;
   if(hit){
    const config=tool;config.brush.begin();
    stroke={id:e.pointerId,hit,config,travel:0,changed:false};
    if(config.mode!=='drag')dab(hit,[0,0,0],e)
   }
   request()
  }
  function pointerMove(e){
   const prev=points.get(e.pointerId);
   if(!prev){
    if(tool&&!points.size&&e.pointerType!=='touch'&&!space){
     const p=point(e);p.over=!!ray(p);hover=p;request()
    }
    return
   }
   e.preventDefault();
   const old=points.size===2?pair():null,next=point(e);
   next.pan=prev.pan;next.navigate=prev.navigate;points.set(e.pointerId,next);
   if(old){const now=pair();move(old,now,now.d/old.d)}
   else if(stroke?.id===e.pointerId){advance(prev,next,e);return}
   else if(!prev.navigate){hover=next;hover.over=!!ray(next);request();return}
   else if(prev.pan||e.shiftKey)move(prev,next);
   else rotate((next.x-prev.x)*290,(prev.y-next.y)*123);
   notify();request()
  }
  function pointerUp(e){
   const prev=points.get(e.pointerId);if(!prev)return;
   if(stroke?.id===e.pointerId){
    const cancel=e.type!=='pointerup';
    if(!cancel&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)&&(prev.px!==e.clientX||prev.py!==e.clientY))
     advance(prev,point(e),e);
    stopStroke(cancel)
   }
   points.delete(e.pointerId);
   if(e.pointerType==='touch'||e.type!=='pointerup')hover=null;
   try{if(canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId)}catch{}
   if(!points.size){lastTime=null;request()}
  }
  function wheel(e){
   e.preventDefault();
   if(stroke)return;
   const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?bounds().h:1);
   const pivot=point(e);
   move(pivot,pivot,exp(-clamp(delta*.00145,-.52,.52)));notify();request()
  }
  function key(e){
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   if(e.key==='Escape'&&stroke){
    e.preventDefault();e.stopImmediatePropagation?.();stopStroke(true);request();return
   }
   if(stroke)return;
   if(tool&&(e.code==='Space'||e.key===' ')){
    e.preventDefault();space=true;canvas.style.cursor='grab';request();return
   }
   const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
   const v=Object.hasOwn(arrows,e.key)?arrows[e.key]:null;
   if(v){
    if(e.shiftKey)translate(pan[0]+v[0]*.044,pan[1]+v[1]*.044);
    else rotate(v[0]*5,v[1]*5)
   }else if(['+','=','-','_'].includes(e.key))move({x:0,y:0},{x:0,y:0},e.key==='-'||e.key==='_'?1/1.14:1.14);
   else if(e.key==='Home'||e.key==='0'){e.preventDefault();setView(0);return}
   else return;
   e.preventDefault();notify();request()
  }
  const draw=()=>render();
  async function download(){
   if(dead||lost||!model||typeof canvas.toBlob!=='function')return false;
   let png;
   try{
    render(true);
    const file=new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    // Canvas serialisation snapshots its bitmap synchronously. Restore
    // the interactive viewport immediately, including on an encoder error.
    render();png=await file
   }catch{if(!dead&&!lost)render();return false}
   if(dead||!png||!host.URL?.createObjectURL)return false;
   const url=host.URL.createObjectURL(png);
   try{
    const link=canvas.ownerDocument.createElement('a');link.href=url;
    link.download='百年行旅-多视图建模-'+modes[mode]+'.png';
    link.click();return true
   }catch{return false}
   finally{host.setTimeout(()=>host.URL.revokeObjectURL(url),3000)}
  }
  function dispose(){
   if(dead)return;
   stopStroke(true);dead=true;spinning=false;stopFrame();observer?.disconnect();
   for(const off of detach)off();
   for(const pointerId of points.keys())pointerUp({pointerId});
   points.clear();release();model=sourceFrames=null;metric=noModel;
   picker=tool=hover=null;
   canvas.style.touchAction=previousTouch;canvas.style.cursor=oldCursor;
   if(tab==null)canvas.removeAttribute('tabindex');else canvas.setAttribute('tabindex',tab);
   if(label==null)canvas.removeAttribute('aria-label')
  }
  function listen(type,fn,options,target=canvas){
   target.addEventListener(type,fn,options);
   detach.push(()=>target.removeEventListener(type,fn,options))
  }
  init();
  canvas.style.touchAction='none';
  if(tab==null)canvas.setAttribute('tabindex','0');
  if(label==null)canvas.setAttribute('aria-label','三维模型预览。方向键旋转，按住 Shift 平移，加减键缩放，Home 复位。');
  listen('pointerdown',pointerDown);listen('pointermove',pointerMove);
  listen('pointerleave',()=>{if(!points.size&&hover){hover=null;request()}});
  const releaseSpace=()=>{
   if(!space)return;space=false;canvas.style.cursor=tool?'crosshair':oldCursor;request()
  };
  listen('keyup',e=>{if(e.code==='Space'||e.key===' ')releaseSpace()});
  listen('blur',()=>{releaseSpace();stopStroke(true);hover=null;points.clear();request()});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(type,pointerUp);
  listen('contextmenu',e=>e.preventDefault());listen('keydown',key);
  listen('wheel',wheel,{passive:false});
  listen('webglcontextlost',e=>{
   e.preventDefault();lost=true;stopStroke(true);stopFrame();points.clear();hover=null;release()
  });
  listen('webglcontextrestored',()=>{
   lost=false;
   try{init();if(model)meshes=upload(model);request()}
   catch(err){release();lost=true;if(typeof onError==='function')onError(err);return}
   if(sourceFrames)try{setFrames(sourceFrames)}
   catch(err){sourceFrames=null;if(typeof onError==='function')onError(err)}
  });
  if(typeof host.ResizeObserver==='function'){
   observer=new host.ResizeObserver(request);observer.observe(canvas)
  }
  if(host.addEventListener)listen('resize',request,undefined,host);
  request();
  return {setMesh,setFrames,setView,setMode,setBrush,refresh,pick,spin,reset:()=>setView(0),dispose,draw,download}
 }
 return {create}
})();

