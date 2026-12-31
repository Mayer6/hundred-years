'use strict';
// Ground contacts complement the directional shadow map at the scale of a
// sole or hoof. This pass shares the opaque pass's depth buffer and camera.
// No texture, per-actor mesh, per-frame GL object or depth readback is used.
function makeFootContact(gl,program){
 const p=program(`layout(location=0) in vec4 anchor;
 layout(location=1) in vec4 shape;
 layout(location=2) in vec2 corner;
 uniform vec3 eye,front,rightV,upV;
 uniform float focal,aspect;
 out vec2 uv,worldXZ;
 flat out float density;
 void main(){
  float a=shape.z,s=sin(a),c=cos(a);
  float lift=clamp(anchor.w,0.,.38);
  vec2 dimension=shape.xy+vec2(.31,.22)*lift;
  vec2 offset=mat2(c,-s,s,c)*(dimension*corner);
  vec3 rel=anchor.xyz+vec3(offset.x,0.,offset.y)-eye;
  float d=dot(front,rel);
  gl_Position=vec4(dot(rightV,rel)*focal/aspect,dot(upV,rel)*focal,d*1.00026-.083,d);
  uv=corner;
  worldXZ=anchor.xz+offset;
  density=shape.w/(1.+lift*(7.9+24.*lift));
 }`,`
 in vec2 uv,worldXZ;
 flat in float density;
 uniform float daylight,quay;
 out vec4 frag;
 void main(){
  float r2=dot(uv,uv);
  if(r2>=1.)discard;
  // A contact straddling the riverbank must stop at the actual shoreline,
  // including the repeated valley bridges and the two origin landing piers.
  vec2 valley=mod(worldXZ+128.,256.)-128.;
  if(valley.x>36.&&valley.x<49.&&abs(valley.y)>3.415){
   float x=worldXZ.x,z=abs(worldXZ.y);
   bool planks=quay>.5&&x>=34.91&&x<=42.71&&z>=4.&&
      (x<=37.19?z<=14.32:z<=6.35);
   if(!planks)discard;
  }
  float penumbra=1.-r2;
  float core=1.-smoothstep(.031,.418,r2);
  float a=density*(.37*core+.63*penumbra*penumbra)*(.61+.39*daylight);
  frag=vec4(mix(vec3(.019,.021,.039),vec3(.107,.065,.042),daylight),a);
 }`);
 const {sin,cos,PI,abs,min,max,hypot,round}=Math;
 const records=new Float32Array(384*8),rooms=[],fields=[];
 const vao=gl.createVertexArray(),buffer=gl.createBuffer(),corners=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,records,gl.DYNAMIC_DRAW);
 for(let i=0;i<2;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
  gl.vertexAttribDivisor(i,1)
 }
 // A static corner stream also gives WebGL an enabled non-instanced input.
 gl.bindBuffer(gl.ARRAY_BUFFER,corners);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,8,0);
 gl.bindVertexArray(null);
 let n=0,quay=false,town=false,dead=false;
 // Receiver heights match the thin walkable slabs in world.js, rooms.js
 // and harbor.js. Ground shadows do not float at the heel's animated Y.
 function surface(x,z){
  const u=x-256*round(x/256),v=abs(z-256*round(z/256)),a=abs(x),b=abs(z);
  if(u>35.53&&u<49.47&&v<3.415)return .066;
  if(quay&&x>=34.91&&x<=42.71&&b>=4&&(x<=37.19?b<=14.32:b<=6.35))return .0725;
  if(u>36&&u<49)return null;
  for(const room of rooms){
   const dx=x-room.x,dz=z-room.z;
   if(abs(dx)>4||abs(dz)>4)continue;
   const c=cos(room.rot||0),s=sin(room.rot||0);
   if(abs(dx*c-dz*s)<3.86&&abs(dx*s+dz*c)<2.86)return .058
  }
  for(const field of fields)if(abs(x-field.x)<8.48&&abs(z-field.z)<5.49)return .064;
  if(town){
   if(a>4.54&&a<5.63&&b<29)return .077;
   if(a>=6&&a<=24&&b>=4.5&&b<=17.5)return .0295
  }
  if(abs(u)<4||v<3)return .005;
  if(town&&a<33.5&&b<29.5)return -.008;
  return -.013
 }
 // Hooves use the same sixteen quantized gait samples as buildDraftHorse.
 // Precompute once so changing a wagon's stride only selects a sample.
 const hooves=new Float32Array(17*12);
 for(let frame=-1;frame<16;frame++){
  let index=(frame+1)*12;
  for(let side=-1;side<=1;side+=2)for(let fore=0;fore<2;fore++){
   const t=(frame/16+(side>0?.5:0)+(fore?.81:0)+4)%1,u=(t-.505)/.495;
   const stride=frame<0?0:2.45*.505*.5*(t<.505?1-2*t/.505:-1+2*u*u*(3-2*u)-1.96*u*(1-u)*(1-2*u));
   const air=frame<0||t<.505?0:sin(PI*u)**2;
   const angle=air*(fore?.64:.59)*cos(PI*(u-.16));
   hooves[index++]=side*(fore?.184:.218);
   hooves[index++]=(fore?.495:-.583)+stride+.012*cos(angle);
   hooves[index++]=max(0,air*(fore?.185:.165)-.012*sin(angle))
  }
 }
 let originX,originZ,rotation,s,c,scale,opacity;
 function mark(lateral,longitudinal,height,width,length,alpha,turn=0){
  if(n>=records.length||height>.42)return;
  const x=originX+scale*(c*lateral+s*longitudinal);
  const z=originZ+scale*(c*longitudinal-s*lateral);
  const y=surface(x,z);
  if(y===null)return;
  records[n++]=x;records[n++]=y+.005;records[n++]=z;records[n++]=max(0,height*scale);
  records[n++]=width*scale;records[n++]=length*scale;
  records[n++]=rotation+turn;records[n++]=alpha*opacity
 }
 function resident(o){
  const m=o.joints,tall=m?.[240]||o.footTall||1,breadth=m?.[241]||o.footBreadth||1;
  const width=tall*breadth,base=o.y||0;
  if(abs(base)>.45)return;
  mark(0,.03*tall,base,.302*width,.329*tall,.117);
  for(let i=0;i<2;i++){
   const lateral=(i?1:-1)*.102*width,z=.042*tall;
   if(m){
    // Sample the actual sole centre and local +Z axis of the shoe. The
    // foot matrices already contain ankle translation and dorsiflexion.
    const a=(11+i)*16;
    const x=m[a]*lateral+m[a+8]*z+m[a+12];
    const y=m[a+1]*lateral+m[a+9]*z+m[a+13];
    const depth=m[a+2]*lateral+m[a+10]*z+m[a+14];
    mark(x,depth,y+base,.112*width,.215*tall,.418,Math.atan2(m[a+8],m[a+10]))
   }else mark(lateral,z,base,.112*width,.215*tall,.418)
  }
 }
 function animal(key){
  const hen=key.startsWith('hen'),horse=key.startsWith('horse');
  const frame=Number(key.slice(horse?5:3));
  if(!Number.isInteger(frame)||frame< -1||frame>7)return;
  const phase=frame*PI/4,step=frame<0?0:sin(phase),swing=frame<0?0:cos(phase);
  mark(0,0,0,hen?.143:horse?.48:.196,hen?.197:horse?.879:.38,hen?.184:.13);
  for(let side=-1;side<=1;side+=2){
   if(hen){mark(side*.036,.036*step*side+.02,0,.042,.072,.284);continue}
   for(let fore=-1;fore<=1;fore+=2){
    const z=horse?(fore===1?.452:-.607):(fore===1?.19:-.248);
    const end=z+side*fore*step*(horse?.241:.096)+(horse?.024:.016);
    const h=max(0,side*fore*swing)*(horse?.128:.055);
    mark(side*(horse?.168:.066),end,h,horse?.14:.062,horse?.178:.093,.396)
   }
  }
 }
 function avatar(o,key,camera){
  // The body builder's local forward is -Z. Skip submerged or airborne
  // first-person feet and poses that lie entirely below the viewport.
  if(o.travelerBody){
   if((o.y||0)<-.15||(o.y||0)>.22)return;
   for(let side of [-1,1]){
    const a=o.pose[0]+(side<0?PI:0);
    mark(side*.147,.044+sin(a)*o.pose[1]*.36,max(.0,cos(a))*.105*o.pose[1]+max(0,o.y||0),
     .116,.23,.47,side*.09)
   }
   return
  }
  if((camera.pitch||0)>-.52||(o.y||0)<-.16||(camera.feet||0)>.13)return;
  const run=key.startsWith('avatar:run'),jump=key.startsWith('avatar:jump');
  const motion=run||key.startsWith('avatar:walk')||key.startsWith('avatar:lantern');
  let frame=-1;
  if(motion){
   const start=run?10:key.startsWith('avatar:walk')?11:14;
   frame=parseInt(key.slice(start),10)
  }
  const step=frame>=0?sin(frame*PI/8):0,swing=frame>=0?cos(frame*PI/8):0;
  for(let side=-1;side<=1;side+=2){
   const lift=jump?(side===1?.16:.065):max(0,swing*side)*(run?.153:.086);
   mark(side*(.1165+abs(step)*.018),-.104-step*side*(run?.35:.27)+(jump?.046:0),
    lift+max(0,o.y||0),.113,.213,.364,-side*.11)
  }
 }
 function draw(camera,objects,width,height,daylight){
  if(dead||!width||!height)return 0;
  n=0;rooms.length=0;fields.length=0;quay=false;town=false;
  for(const o of objects){
   const key=o.mesh.key;
   if(key==='townGround')town=true;
   else if(key==='lod:harbor')quay=true;
   else if(key.startsWith('lod:room:'))rooms.push(o);
   else if(key.startsWith('lod:farm:'))fields.push(o)
  }
  const yaw=camera.yaw||0,pitch=camera.pitch||0,cp=cos(pitch),sp=sin(pitch);
  const sy=sin(yaw),cy=cos(yaw),focal=camera.focal||1.44,aspect=width/height;
  const tx=aspect/focal,ty=1/focal,padX=hypot(1,tx),padY=hypot(1,ty);
  const eyeY=camera.y??1.57;
  for(const o of objects){
   const key=o.mesh.key;
   if(o.onlyShadow||key.startsWith('lod:parcel:')||key==='avatar:head')continue;
   const cart=key.startsWith('lod:cart:'),beast=key.startsWith('horse')||key.startsWith('dog')||key.startsWith('hen');
   const person=key.startsWith('actor:');
   if(!cart&&!beast&&!person&&!o.hands)continue;
   const dx=o.x-camera.x,dz=o.z-camera.z,dist2=dx*dx+dz*dz;
   if(!(dist2<24*24))continue;
   const forward=dx*sy-dz*cy,depth=forward*cp-eyeY*sp,r=cart||beast?1.67:.74;
   if(depth< -r||abs(dx*cy+dz*sy)>depth*tx+r*padX||
     abs(-eyeY*cp-forward*sp)>depth*ty+r*padY)continue;
   const fade=min(1,(576-dist2)/320);
   opacity=fade*fade*(3-2*fade);
   scale=o.scale||1;originX=o.x;originZ=o.z;
   rotation=o.rot||0;s=sin(rotation);c=cos(rotation);
   if(o.hands)avatar(o,key,camera);
   else if(person)resident(o);
   else if(beast)animal(key);
   else if(key==='lod:cart:wheel')mark(0,0,max(0,(o.y??.48)-.48),.12,.247,.53);
   else if(key.startsWith('lod:cart:body'))mark(0,0,0,.785,1.16,.17);
   else if(key.startsWith('lod:cart:horse')){
    const frame=Number(key.slice(14));
    if(!Number.isInteger(frame)||frame< -1||frame>15)continue;
    mark(0,-.048,0,.472,.907,.125);
    for(let i=(frame+1)*12,end=i+12;i<end;i+=3)
     mark(hooves[i],hooves[i+1],hooves[i+2],.133,.153,.451)
   }
  }
  rooms.length=fields.length=0;
  if(!n)return 0;
  gl.useProgram(p.p);
  gl.uniform3f(p.eye,camera.x,eyeY,camera.z);
  gl.uniform3f(p.rightV,cy,0,sy);
  gl.uniform3f(p.front,sy*cp,sp,-cy*cp);
  gl.uniform3f(p.upV,-sy*sp,cp,cy*sp);
  gl.uniform1f(p.aspect,aspect);gl.uniform1f(p.focal,focal);
  gl.uniform1f(p.daylight,min(1,max(0,daylight)));gl.uniform1f(p.quay,quay?1:0);
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,records,0,n);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/8);
  gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);
  return n/8
 }
 function release(){
  if(dead)return;
  dead=true;
  gl.deleteBuffer(buffer);gl.deleteBuffer(corners);
  gl.deleteVertexArray(vao);gl.deleteProgram(p.p)
 }
 return {draw,release}
}
