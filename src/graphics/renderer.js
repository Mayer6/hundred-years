'use strict';
function renderer(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
 if(!gl)return null;
 let cache=new Map();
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
 let lens=null,rain=null,ground=null;
 try{lens=makeLens(gl,program)}catch(err){console.warn('Lens unavailable, rendering directly',err.message)}
 const bank=makeTextureBank(gl,program),realBank=makeRealMaterialBank(gl);
 const sky=program(`out vec2 uv;
 void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(uv,1,1);}`,
 skyFragment);
 const local=`layout(location=0)in vec3 vertex;layout(location=1)in vec3 normal;layout(location=2)in vec3 color;layout(location=3)in float surfaceType;
 layout(location=5)in vec2 chartUV;
 ${humanMotionGLSL}
 ${travelerExpressionGLSL}

 uniform vec3 faceCentre;uniform float closePass;
 ${ornamentGLSL}
 ${faceMotionGLSL}
 uniform vec4 pos; uniform float size;
 uniform float motion,clock,fold,wheelAngle;
 ${travelerMotionGLSL}
 ${visitorMotionGLSL}
 vec3 tilt(vec3 p){
  if(motion==1.||motion==8.){
   float a=motion==8.?wheelAngle:clock*.284;
   p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;
  }
  return p;
 }
 vec3 rotateY(vec3 v){float a=cos(pos.w),b=sin(pos.w);return vec3(a*v.x+b*v.z,v.y,a*v.z-b*v.x);}
 vec3 worldPos(out vec3 norm){
  vec3 v=vertex;norm=normal;
  if(motion==7.)skinHuman(v,norm);
  if(motion==9.){
   v=travelerExpression(v,boneId);
   v=trShape(v,surfaceType,norm);
   travelerPosition(v,norm,boneId,clock);
   v*=trBuild.x;
  }
  if(motion==10.)visitorPosition(v,norm,boneId,clock);
  if(motion==5.){
   // Bring both hands and the lamp back from nearby walls. The upper
   // sleeves interpolate to stationary shoulders. Feet stay in place.
   float grip=smoothstep(.035,.29,-v.z)*smoothstep(.75,1.17,v.y);
   v.z+=fold*grip;v.y-=fold*.37*grip;
  }
  if(motion==3.){
   faceBlend(v,norm);
   if(shapeRows>0)animateOrnaments(v,norm);
   // The collar blends softly into a small glance and a nod. Attachments
   // share the same pivot as the skin, so hairpins and lashes move with it.
   float h=faceCentre.y;
   float mask=smoothstep(h-.187,h-.088,v.y)*(1.-smoothstep(.127,.187,abs(v.x)));
   // The shape atlas may still be streaming. Do not reuse the last
   // speaker's facial weights before this character is ready.
   vec4 w=shapeRows>0?expression:vec4(0.);
   float yaw=(.038*(sin(clock*.88)+.47*sin(clock*1.71))+.032*w.z)*mask;
   float nod=(.017*sin(clock*1.62)+.009*sin(clock*.81)+.021*w.x+.023*max(-w.w,0.))*mask;
   float roll=(.026*w.w+.008*sin(clock*1.013+.49))*mask;
   mat2 turn=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw));
   mat2 dip=mat2(cos(nod),sin(nod),-sin(nod),cos(nod));
   vec3 pivot=vec3(0.,h-.149,-.015);
   mat2 lean=mat2(cos(roll),sin(roll),-sin(roll),cos(roll));
   v-=pivot;v.xz=turn*v.xz;v.yz=dip*v.yz;v.xy=lean*v.xy;v+=pivot;
   norm.xz=turn*norm.xz;norm.yz=dip*norm.yz;norm.xy=lean*norm.xy;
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
 vec3 toLight(vec3 v,float width,float rangeZ){vec3 l=sun;vec3 r=normalize(cross(l,vec3(0,1,0)));vec3 u=cross(r,l);
 return vec3(dot(v,r)/width,dot(v,u)/width,-dot(v,l)/rangeZ);}
 `;
 const depth=program(local+`out vec2 cardUV;flat out float card;void main(){
  cardUV=chartUV;card=motion==9.?surfaceType:0.;
  vec3 nn;vec3 P=worldPos(nn);
  gl_Position=vec4(closePass>.5?toLight(P-faceCentre,.48,1.25):toLight(P-center,28.,88.),1.);
 }`,`in vec2 cardUV;flat in float card;${travelerCutoutGLSL}\n void main(){trCut(card,cardUV);}`);
 const main=program(local+`uniform vec3 eye,rightV,upV,front;
 uniform float aspect,focal;
 out vec3 N,C,P,L,localPoint,closeLight;out vec2 surfaceUV;flat out float material,chart;
 void main(){
 vec3 norm;
 material=surfaceType;localPoint=vertex;surfaceUV=chartUV;chart=chartUV.x>=-.5?1.:0.;P=worldPos(norm);vec3 rel=P-eye;float d=dot(front,rel);
 gl_Position=vec4(dot(rightV,rel)*focal/aspect,dot(upV,rel)*focal,d*1.00026-.083,d);
 L=toLight(P-center,28.,88.)*.5+.5;closeLight=toLight(P-faceCentre,.48,1.25)*.5+.5;N=rotateY(tilt(norm));C=color;}`,
 surfaceFragment);
 const shadowSize=min(gl.getParameter(gl.MAX_TEXTURE_SIZE),matchMedia('(pointer:coarse)').matches?1024:2048);
 function shadowMap(res,unit){
 gl.activeTexture(gl.TEXTURE0+unit);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,res,res);
 for(let [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.activeTexture(gl.TEXTURE0);
 return {tex,fb,res}
 }
 const {fb}=shadowMap(shadowSize,0);
 let closeMap=null,closeSince=0;
 function dispose(m){
  for(const buf of [m.b,m.mat,m.rig,m.uv,m.samples])if(buf)gl.deleteBuffer(buf);
  if(m.delta)gl.deleteTexture(m.delta);
  if(m.outfit)gl.deleteTexture(m.outfit);
  gl.deleteVertexArray(m.vao)
 }
 function applyDye(mesh,atlas,shader){
  const slot=11;
  gl.uniform1f(shader.useCostume,atlas&&mesh.uv?1:0);
  gl.uniform1i(shader.costumeMap,atlas&&mesh.uv?slot:3);
  if(!atlas||!mesh.uv)return;
  gl.activeTexture(gl.TEXTURE0+slot);
  if(!mesh.outfit){
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   const {width,height,pixels}=atlas;
   const levels=1+Math.floor(Math.log2(width));
   gl.texStorage2D(gl.TEXTURE_2D,levels,gl.RGBA8,width,height);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.generateMipmap(gl.TEXTURE_2D);mesh.outfit=tex;mesh.bytes+=Math.ceil(width*height*16/3)
  }else gl.bindTexture(gl.TEXTURE_2D,mesh.outfit);
  gl.activeTexture(gl.TEXTURE0)
 }
 function mesh(key,gen){
  if(cache.has(key)){const m=cache.get(key);m.seen=tick;return m}
  const modern=key.startsWith('avatar:custom:')||key.startsWith('avatar:yao:');
  const n=key.includes(':face:')?(key.includes(':0.')?915000:475000):key.includes(':gear:')?300000:375000;
  const g=modern?new PackedGeometry(key.endsWith('H')?n:146000):new Geometry(123);gen(g);
  const typed=(a,T)=>a==null?null:a instanceof T?a:new T(a);
  return upload(key,typed(g.data,Float32Array),typed(g.types,Uint8Array),typed(g.bones,Uint8Array),typed(g.uvs,Float32Array))
 }
 // Reserve space before allocation. Rapid paging can generate many meshes
 // between two periodic sweeps, particularly for locally opened files.
 const portable=matchMedia('(pointer:coarse)').matches;
 function reserveFace(bytes){
  const count=portable?2:3,limit=(portable?38:58)*1048576;
  let cost=bytes;
  const faces=[];
  for(const m of cache.values())if(m.delta){faces.push(m);cost+=m.bytes}
  faces.sort((a,b)=>a.seen-b.seen);
  while(faces.length&&(faces.length>=count||cost>limit)){
   const previous=faces.shift();
   cost-=previous.bytes;dispose(previous);cache.delete(previous.key)
  }
 }
 function upload(key,vertices,materials,bones,uvs,ids=null,rows=0,toolSpan=null,pendants=null){
  if(cache.has(key))return cache.get(key);
  const bytes=vertices.byteLength+(materials?.byteLength||0)+(bones?.byteLength||0)+
   (uvs?.byteLength||0)+(ids?.byteLength||0)+(ids?512*rows*6*8:0);
  if(ids)reserveFace(bytes);
  const vao=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,b);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}
  const attribute=(data,index,components,type)=>{
   if(!data)return null;
   const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,components,type,false,0,0);
   return buffer
  };
  const mat=attribute(materials,3,1,gl.UNSIGNED_BYTE),rig=attribute(bones,4,1,gl.UNSIGNED_BYTE),
        uv=attribute(uvs,5,2,gl.FLOAT),samples=attribute(ids,6,1,gl.UNSIGNED_SHORT);
  const m={vao,b,mat,rig,uv,samples,key,rows,bytes,toolSpan,pendants,seen:tick,count:vertices.length/9};
  if(ids){
   // Half-float vertex data. NEAREST + texelFetch requires no float
   // filtering or render-to-float extension. Partially filled rows are
   // gated off until their worker transfer completes.
   m.done=new Uint8Array(6);
   m.delta=gl.createTexture();
   gl.activeTexture(gl.TEXTURE0+10);gl.bindTexture(gl.TEXTURE_2D,m.delta);
   gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,512,rows*6);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.activeTexture(gl.TEXTURE0)
  }
  cache.set(key,m);return m
 }
 let tick=0,lastLens=-1,lastShadow=-1,lastCount=0,lastFocus=null,lastTurn=0,center=[0,0,0],direction=[0,1,1];
 const lookup=key=>{
  const m=cache.get(key);
  if(m)m.seen=tick;
  return m
 };
 const crowd=makeCrowdStream(upload,lookup,mesh);
 const portraits=portraitPool(upload,lookup,(m,index,pixels)=>{
  gl.activeTexture(gl.TEXTURE0+10);gl.bindTexture(gl.TEXTURE_2D,m.delta);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,m.rows*index,512,m.rows,gl.RGBA,gl.FLOAT,pixels);
  gl.activeTexture(gl.TEXTURE0);m.done[index]=1
 });
 const ornaments=ornamentRig();
 const lampData=new Float32Array(28);
 function render(camera,objects,time,hour,day=0,quality=1){
  tick++;
  // For large displays, retain the aspect ratio but avoid super-sampling
  // an already physical-pixel portrait beyond the useful lens resolution.
  const pixels=innerWidth*innerHeight;
  const maxPixels=camera.focusAt?3276800:3740000;
  const scale=min(min(devicePixelRatio,1.5,2060/innerWidth,1440/innerHeight)*quality,
   Math.sqrt(maxPixels/max(1,pixels)));
  const photoHeight=quality<1?960:portable?1200:1600;
  const w=camera.vertical?photoHeight*.75:max(1,floor(innerWidth*scale));
  const h=camera.vertical?photoHeight:max(1,floor(innerHeight*scale));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const {x,y,z,yaw:a,pitch:p}=camera;
  const right=[cos(a),0,sin(a)],front=[sin(a)*cos(p),sin(p),-cos(a)*cos(p)],up=cross(right,front);
  const focal=camera.focal||1.44,skyData=skyState(hour,day);
  const {source,daylight,twilight,altitude}=skyData;
  bank.prepare(quality);realBank.prepare(quality);
  gl.vertexAttrib2f(5,-2,-2);
  const speaker=objects.find(o=>o.portrait);
  if(!speaker)portraits.suspend();
  const rig=speaker?.mesh.delta;
  const sway=ornaments.step(speaker,time);
  if(rig){
   gl.activeTexture(gl.TEXTURE0+10);gl.bindTexture(gl.TEXTURE_2D,rig);
   gl.activeTexture(gl.TEXTURE0)
  }
  const head=speaker?[speaker.x,speaker.eyeY||1.55,speaker.z]:[x,y,z];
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
  function draw(shader,isShadow,close=false){
   gl.uniform1i(shader.faceDeltas,rig?10:3);
   gl.uniform1i(shader.shapeRows,rig?speaker.mesh.rows:0);
   gl.uniform1i(shader.partCount,sway.count);
   if(sway.count){
    gl.uniform4fv(shader['locks[0]'],sway.spans);
    gl.uniform4fv(shader['hinges[0]'],sway.pivots)
   }
   if(rig){
    const [jaw,blink,gaze,mood]=speaker.expression,done=speaker.mesh.done;
    gl.uniform4f(shader.expression,jaw*done[0],blink*done[1],gaze*done[gaze<0?2:3],mood*done[mood>0?4:5])
   }
   gl.uniform3fv(shader.faceCentre,head);if(isShadow)gl.uniform1f(shader.closePass,close?1:0);
   gl.uniform1f(shader.fold,objects.fold||0);gl.uniform1f(shader.clock,time);gl.uniform3fv(shader.center,center);gl.uniform3fv(shader.sun,direction);
   const tangent=w/(h*focal);
   for(let o of (close?[speaker]:objects)){
    let dx=o.x-x,dz=o.z-z,r=o.radius||9;
    if(isShadow){
     if(o.flat||o.mesh.key==='peaks'||abs(dx)>45+r||abs(dz)>45+r)continue
    }else{
     if(o.onlyShadow||dx*dx+dz*dz>(164+r)**2)continue;
     const forward=dx*front[0]+dz*front[2]+((o.y||0)-y)*front[1];
     if(forward< -r||abs(dx*right[0]+dz*right[2])>max(forward,0)*tangent+r*(1+tangent))continue;
     if(o.person){
      gl.uniform1f(shader.characterArt,o.art==='anime'?1:0);
      gl.uniform1f(shader.ornament,o.ornament||0);
      const surface=o.fur?3:o.timber?2:o.female?1:0;
      gl.uniform4f(shader.phenotype,o.identity||0,o.maturity||0,o.complexion||0,surface)
     }
     if(o.costume)applyDye(o.mesh,o.wardrobe,shader);
     gl.uniform1f(shader.category,o.mesh.key==='peaks'?-2:o.flat?-1:o.costume?o.selfCamera?5:4:o.traveler?3:o.portrait?2:o.person?1:0)
    }
    const id=o.mesh.key;
    const motion=o.costume?10:o.traveler?9:o.angle!==undefined?8:o.joints?7:id.startsWith('lod:farm:')?6:o.hands?5:o.wheel?1:id.startsWith('lod:foliage')||id.startsWith('tree')?2:o.portrait||o.poseWithSpeaker?3:id.startsWith('lod:town:boat')?4:0;
    if(o.joints){
     gl.uniform1f(shader.streetAffect,o.affect||0);
     gl.uniformMatrix4fv(shader['joints[0]'],false,o.joints)
    }
    if(motion===10)gl.uniform4fv(shader.visitorPose,o.visitorPose);
    if(motion===9){
     applyTravelerIdentity(gl,shader,o.appearance);
     gl.uniform4fv(shader.travelerPose,o.pose);gl.uniform4fv(shader.trExpression,o.expression)
    }
    if(motion===8)gl.uniform1f(shader.wheelAngle,o.angle);
    gl.uniform1f(shader.motion,motion);
    gl.uniform4f(shader.pos,o.x,o.y||0,o.z,o.rot||0);gl.uniform1f(shader.size,o.scale||1);
    gl.bindVertexArray(o.mesh.vao);
    if(camera.headshot&&o.portrait&&o.mesh.toolSpan){
     const [start,end]=o.mesh.toolSpan;
     gl.drawArrays(gl.TRIANGLES,0,start);
     gl.drawArrays(gl.TRIANGLES,end,o.mesh.count-end)
    }else gl.drawArrays(gl.TRIANGLES,0,o.mesh.count)
   }
   gl.bindVertexArray(null)
  }
  gl.enable(gl.DEPTH_TEST);
  // The album suspends street simulation. Refresh the large directional
  // atlas for a new pose, camera/light change or occasional foliage drift.
  // The small face map below is always drawn for every animated frame.
  const album=camera.showcase&&speaker? speaker.mesh:null;
  const moved=album!==lastFocus||album&&abs((speaker.rot||0)-lastTurn)>.025;
  if(moved||lastShadow<0||time<lastShadow||time-lastShadow>(album?.49:.065)||hypot(center[0]-x,center[2]-z)>1.55||objects.length!==lastCount||hypot(...vec(source,direction))>.015){
   lastFocus=album;lastTurn=speaker?.rot||0;
   direction=source;lastShadow=time;lastCount=objects.length;center=[Math.round(x),0,Math.round(z)];
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,shadowSize,shadowSize);gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.useProgram(depth.p);draw(depth,true);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  }
  if(speaker){
   const res=quality<1?512:1024;
   if(closeMap&&closeMap.res!==res)releaseClose();
   closeSince=tick;closeMap??=shadowMap(res,9);
   gl.bindFramebuffer(gl.FRAMEBUFFER,closeMap.fb);gl.viewport(0,0,closeMap.res,closeMap.res);
   gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(depth.p);draw(depth,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  }else if(closeMap&&tick-closeSince>120)releaseClose();
  const post=quality>=1&&lens&&(camera.focusAt||quality>1||daylight<.52)&&lens.begin(w,h);
  gl.viewport(0,0,w,h);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);prepare(sky);
  gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);prepare(main);gl.uniform3f(main.eye,x,y,z);
  bank.bind(main);realBank.bind(main);
  gl.uniform1i(main.costumeMap,3);
  gl.uniform1i(main.portraitShadow,closeMap?9:0);
  gl.uniform1f(main.moonlit,camera.moonlit?1:0);
  gl.uniform1i(main.atlas,0);gl.uniform1f(main.texel,1/shadowSize);
  gl.uniform4fv(main['lamps[0]'],lampData);gl.uniform1i(main.lightCount,lights.length);
  draw(main,false);
  ground??=makeFootContact(gl,program);
  ground.draw(camera,objects,w,h,daylight);
  if(objects.rain>.01&&!objects.sheltered&&Stream.request('rain')){
   rain??=makeRain(gl,program);
   rain.draw(camera,right,front,up,w/h,focal,time,daylight,objects.rain)
  }else if(!objects.rain&&rain){rain.release();rain=null}
  if(post){
   lens.end(camera.focusAt||0,daylight,quality,focal,camera.style==='anime',camera.moonlit?time:undefined);lastLens=tick
  }else if(lastLens>=0&&(quality<1||tick-lastLens>=120)){
   // Drop the full-resolution MSAA and depth targets after a short grace
   // period. Retain shader programs so the next portrait can restart.
   lens.release();lastLens=-1
  }
  // Only dynamic, unreferenced meshes may expire. Cell and town base meshes
  // are held by the current world and freed together on quit / reload.
  if(tick%24===0){
   const idle=[];let people=0;
   const budget=(quality<1?69:quality>1?145:112)*1048576;
   for(const [key,m] of cache){
    if(!/^(lod:|actor:|avatar:)/.test(key))continue;
    const resident=(key.startsWith('actor:')||key.startsWith('lod:attire:'))&&!m.delta;
    const age=tick-m.seen;
    if(age>(resident?360:m.delta?35:90)){dispose(m);cache.delete(key);continue}
    if(resident){
     people+=m.bytes;
     if(age>2)idle.push(m)
    }
   }
   if(people>budget)for(const m of idle.sort((a,b)=>a.seen-b.seen)){
    dispose(m);cache.delete(m.key);people-=m.bytes;if(people<=budget)break
   }
  }
 }
 function releaseClose(){
  if(!closeMap)return;
  gl.deleteTexture(closeMap.tex);gl.deleteFramebuffer(closeMap.fb);closeMap=null
 }
 function discard(map){
  for(const m of map.values())dispose(m);
  map.clear()
 }
 function clear(){
  ornaments.reset();releaseClose();bank.destroy();realBank.destroy();portraits.release();crowd.release();lens?.release();rain?.release();rain=null;
  ground?.release();ground=null;
  discard(cache);lastFocus=null;lastShadow=lastLens=-1;tick=0
 }
 // Build a new world synchronously in a private mesh cache. Loading a
 // malformed record must leave both the old state and its GPU handles alive.
 function stage(factory){
  const previous=cache;
  cache=new Map();
  let next;
  try{next=factory()}
  catch(err){discard(cache);cache=previous;throw err}
  const fresh=cache;cache=previous;clear();cache=fresh;
  return next
 }
 function dropOutfit(key){
  if(!key.startsWith('actor:outfit:'))return;
  const old=cache.get(key);if(!old)return;
  dispose(old);cache.delete(key)
 }
 return {mesh,crowd,portrait:portraits.request,render,clear,stage,lookup,dropOutfit}
}
