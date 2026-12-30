'use strict';
function renderer(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
 if(!gl)return null;
 const cache=new Map();
 function program(v,f){
  const p=gl.createProgram();
  for(let [t,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   let h=gl.createShader(t);gl.shaderSource(h,'#version 300 es\nprecision highp float;\n'+source);gl.compileShader(h);
   if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h);gl.deleteShader(h)
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const loc={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){let k=gl.getActiveUniform(p,i).name;loc[k]=gl.getUniformLocation(p,k)}
  return {p,...loc}
 }
 let lens=null,rain=null;
 try{lens=makeLens(gl,program)}catch(err){console.warn('Lens unavailable, rendering directly',err.message)}
 const sky=program(`out vec2 uv;
 void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(uv,1,1);}`,
 skyFragment);
 const local=`layout(location=0)in vec3 vertex;layout(location=1)in vec3 normal;layout(location=2)in vec3 color;layout(location=3)in float surfaceType;
 uniform vec4 pos; uniform float size;
 uniform float motion,clock,fold;
 vec3 tilt(vec3 p){
  if(motion==1.){
   float a=clock*.284;
   p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;
  }
  return p;
 }
 vec3 rotateY(vec3 v){float a=cos(pos.w),b=sin(pos.w);return vec3(a*v.x+b*v.z,v.y,a*v.z-b*v.x);}
 vec3 worldPos(){
  vec3 v=vertex;
  if(motion==5.){
   // Bring both hands and the lamp back from nearby walls. The upper
   // sleeves interpolate to stationary shoulders. Feet stay in place.
   float grip=smoothstep(.035,.29,-v.z)*smoothstep(.75,1.17,v.y);
   v.z+=fold*grip;v.y-=fold*.37*grip;
  }
  vec3 q=rotateY(tilt(v))*size+pos.xyz;
  if(motion==2.){
   float wave=sin(q.x*.7+clock*1.53)+sin(q.z*1.29+clock*2.36)*.45;
   q.xz+=vec2(.064,.024)*wave*smoothstep(1.4,5.7,vertex.y);
  }else if(motion==3.){
   // Slight shoulder movement from breathing. The feet always stay grounded.
   q.y+=.0031*sin(clock*2.56+pos.x)*smoothstep(.88,1.55,vertex.y);
  }else if(motion==4.)q.y+=.036*sin(clock*1.86+pos.z);
  else if(motion==6.&&vertex.y>.1&&abs(vertex.z)<4.4){
   q.x+=.049*sin(2.76*clock+q.x*.75+q.z*.41)*smoothstep(.1,.92,vertex.y);
  }
  return q;
 }
 uniform vec3 center,sun;
 vec3 toLight(vec3 v){vec3 l=sun;vec3 r=normalize(cross(l,vec3(0,1,0)));vec3 u=cross(r,l);
 return vec3(dot(v,r)/28.,dot(v,u)/28.,-dot(v,l)/88.);}
 `;
 const depth=program(local+`void main(){gl_Position=vec4(toLight(worldPos()-center),1.);}`,`void main(){}`);
 const main=program(local+`uniform vec3 eye,rightV,upV,front;
 uniform float aspect,focal;
 out vec3 N,C,P,L,localPoint;flat out float material;
 void main(){
 material=surfaceType;localPoint=vertex;P=worldPos();vec3 rel=P-eye;float d=dot(front,rel);
 gl_Position=vec4(dot(rightV,rel)*focal/aspect,dot(upV,rel)*focal,d*1.00026-.083,d);
 L=toLight(P-center)*.5+.5;N=rotateY(tilt(normal));C=color;}`,
 surfaceFragment);
 const shadowSize=min(gl.getParameter(gl.MAX_TEXTURE_SIZE),matchMedia('(pointer:coarse)').matches?1024:2048);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,shadowSize,shadowSize);
 for(let [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 function dispose(m){gl.deleteBuffer(m.b);if(m.mat)gl.deleteBuffer(m.mat);gl.deleteVertexArray(m.vao)}
 function mesh(key,gen){
  if(cache.has(key)){const m=cache.get(key);m.seen=tick;return m}
  const g=new Geometry(123);gen(g);
  return upload(key,new Float32Array(g.data),g.types?new Uint8Array(g.types):null)
 }
 function upload(key,vertices,materials){
  if(cache.has(key))return cache.get(key);
  const vao=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,b);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}
  let mat=null;
  if(materials){
   mat=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,mat);
   gl.bufferData(gl.ARRAY_BUFFER,materials,gl.STATIC_DRAW);
   gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,1,gl.UNSIGNED_BYTE,false,1,0)
  }
  const m={vao,b,mat,key,seen:tick,count:vertices.length/9};cache.set(key,m);return m
 }
 let tick=0,lastLens=-1,lastShadow=-1,lastCount=0,center=[0,0,0],direction=[0,1,1];
 const portraits=portraitPool(upload,key=>{
  const m=cache.get(key);
  if(m)m.seen=tick;
  return m
 });
 const lampData=new Float32Array(28);
 function render(camera,objects,time,hour,day=0,quality=1){
  tick++;
  const scale=min(devicePixelRatio,1.5,2060/innerWidth,1440/innerHeight)*quality;
  const w=max(1,floor(innerWidth*scale)),h=max(1,floor(innerHeight*scale));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const {x,y,z,yaw:a,pitch:p}=camera;
  const right=[cos(a),0,sin(a)],front=[sin(a)*cos(p),sin(p),-cos(a)*cos(p)],up=cross(right,front);
  const focal=camera.focal||1.44,skyData=skyState(hour,day);
  const {source,daylight,twilight,altitude}=skyData;
  const lights=(objects.lights||[]).slice(0,7);
  for(let i=0;i<lights.length;i++){
    lampData.set(lights[i].slice(0,4),i*4);
    if(!lights[i][4])lampData[i*4+3]*=objects.inside?.94-daylight*.51:1.-daylight*.96
  }
  function prepare(shader){
   gl.useProgram(shader.p);gl.uniform3fv(shader.rightV,right);gl.uniform3fv(shader.front,front);gl.uniform3fv(shader.upV,up);
   gl.uniform1f(shader.aspect,w/h);gl.uniform1f(shader.focal,focal);
   gl.uniform1f(shader.skyTime,time);gl.uniform3fv(shader.sun,direction);
   gl.uniform2f(shader.moisture,objects.rain||0,objects.fog||0);
   gl.uniform4f(shader.weather,daylight,twilight,altitude,objects.inside?1:0)
  }
  function draw(shader,isShadow){
   gl.uniform1f(shader.fold,objects.fold||0);gl.uniform1f(shader.clock,time);gl.uniform3fv(shader.center,center);gl.uniform3fv(shader.sun,direction);
   const tangent=w/(h*focal);
   for(let o of objects){
    let dx=o.x-x,dz=o.z-z,r=o.radius||9;
    if(isShadow){
     if(o.flat||o.mesh.key==='peaks'||abs(dx)>45+r||abs(dz)>45+r)continue
    }else{
     if(o.onlyShadow||dx*dx+dz*dz>(164+r)**2)continue;
     const forward=dx*front[0]+dz*front[2]+((o.y||0)-y)*front[1];
     if(forward< -r||abs(dx*right[0]+dz*right[2])>max(forward,0)*tangent+r*(1+tangent))continue;
     gl.uniform1f(shader.category,o.mesh.key==='peaks'?-2:o.flat?-1:o.portrait?2:o.person?1:0)
    }
    const id=o.mesh.key;
    const motion=id.startsWith('lod:farm:')?6:o.hands?5:o.wheel?1:id.startsWith('lod:foliage')||id.startsWith('tree')?2:id.startsWith('actor:face:')||id.startsWith('actor:portrait:')?3:id.startsWith('lod:town:boat')?4:0;
    gl.uniform1f(shader.motion,motion);
    gl.uniform4f(shader.pos,o.x,o.y||0,o.z,o.rot||0);gl.uniform1f(shader.size,o.scale||1);
    gl.bindVertexArray(o.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,o.mesh.count)
   }
   gl.bindVertexArray(null)
  }
  gl.enable(gl.DEPTH_TEST);
  if(lastShadow<0||time-lastShadow>.065||hypot(center[0]-x,center[2]-z)>1.55||objects.length!==lastCount||hypot(...vec(source,direction))>.015){
   direction=source;lastShadow=time;lastCount=objects.length;center=[Math.round(x),0,Math.round(z)];
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,shadowSize,shadowSize);gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.useProgram(depth.p);draw(depth,true);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  }
  const post=quality>=1&&lens&&(camera.focusAt||quality>1||daylight<.52)&&lens.begin(w,h);
  gl.viewport(0,0,w,h);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);prepare(sky);
  gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);prepare(main);gl.uniform3f(main.eye,x,y,z);
  gl.uniform1i(main.atlas,0);gl.uniform1f(main.texel,1/shadowSize);
  gl.uniform4fv(main['lamps[0]'],lampData);gl.uniform1i(main.lightCount,lights.length);
  draw(main,false);
  if(objects.rain>.01&&!objects.sheltered&&Stream.request('rain')){
   rain??=makeRain(gl,program);
   rain.draw(camera,right,front,up,w/h,focal,time,daylight,objects.rain)
  }else if(!objects.rain&&rain){rain.release();rain=null}
  if(post){
   lens.end(camera.focusAt||0,daylight,quality);lastLens=tick
  }else if(lastLens>=0&&(quality<1||tick-lastLens>=120)){
   // Drop the full-resolution MSAA and depth targets after a short grace
   // period. Retain shader programs so the next portrait can restart.
   lens.release();lastLens=-1
  }
  // Only dynamic, unreferenced meshes may expire. Cell and town base meshes
  // are held by the current world and freed together on quit / reload.
  if(tick%24===0)for(let [key,m] of cache){
    if(objects.speaker&&key.startsWith('actor:portrait:'+objects.speaker+'_')){m.seen=tick;continue}
    if(tick-m.seen>(key.startsWith('actor:portrait:')?35:90)&&/^(lod:|actor:|avatar:)/.test(key)){dispose(m);cache.delete(key)}
  }
 }
 return {mesh,portrait:portraits.request,render,clear(){portraits.release();lens?.release();rain?.release();rain=null;for(let m of cache.values())dispose(m);cache.clear();lastShadow=lastLens=-1;tick=0}}
}
