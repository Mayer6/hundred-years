'use strict';
// Lightweight CPU/GL contract checks. These inspect actual instance records
// and production gait samples without requiring a GPU or native packages.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src');
const read=id=>fs.readFileSync(path.join(root,id+'.js'),'utf8');
const source=read('graphics/foot-contact');
const {makeFootContact,humanPose,buildDraftHorse,Geometry}=Function(['core/math','graphics/geometry',
 'characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/humans','scenes/carriage'].map(read).join('\n')+
 '\n'+source+'\nreturn {makeFootContact,humanPose,buildDraftHorse,Geometry}')();
const close=(a,b,msg,eps=2e-6)=>assert(Math.abs(a-b)<eps,msg+' ('+a+' vs '+b+')');
const state={alive:new Set(),uniforms:new Map(),attribs:[],passes:0,updates:0,blend:false,depth:false,writable:true};
const allocate=kind=>{const value={kind};state.alive.add(value);return value};
const free=value=>assert(state.alive.delete(value),'resource freed twice');
const gl={
 ARRAY_BUFFER:1,DYNAMIC_DRAW:2,STATIC_DRAW:3,FLOAT:4,TRIANGLE_STRIP:5,
 DEPTH_TEST:6,BLEND:7,SRC_ALPHA:8,ONE_MINUS_SRC_ALPHA:9,
 createVertexArray:()=>allocate('vao'),createBuffer:()=>allocate('buffer'),
 deleteBuffer:free,deleteVertexArray:free,deleteProgram:free,
 bindVertexArray(v){state.vao=v},bindBuffer(target,v){assert.equal(target,1);state.buf=v},
 bufferData(target,array,usage){assert.equal(target,1);state.buf.usage=usage;state.buf.length=array.length},
 bufferSubData(target,offset,data,start,count){
  assert.equal(target,1);assert.equal(offset,0);assert.equal(start,0);
  assert.equal(state.buf.usage,gl.DYNAMIC_DRAW);assert(count<=state.buf.length&&count>0);
  if(state.original)assert.equal(data,state.original,'new CPU instance buffer every frame');
  state.original=data;state.last=Array.from(data.subarray(0,count));state.updates++;
  assert(state.last.every(Number.isFinite),'non-finite shadow transform')
 },
 enableVertexAttribArray(){},vertexAttribDivisor(i,d){state.attribs[i].divisor=d},
 vertexAttribPointer(i,count,type,normalized,stride,offset){
  assert(state.vao&&state.buf);state.attribs[i]={count,type,normalized,stride,offset,buffer:state.buf}
 },
 useProgram(p){assert(state.alive.has(p))},
 uniform3f(name,...data){state.uniforms.set(name,data)},uniform1f(name,v){state.uniforms.set(name,v)},
 enable(flag){if(flag===gl.BLEND)state.blend=true;if(flag===gl.DEPTH_TEST)state.depth=true},
 disable(flag){if(flag===gl.BLEND)state.blend=false;if(flag===gl.DEPTH_TEST)state.depth=false},
 blendFunc(a,b){assert.equal(a,gl.SRC_ALPHA);assert.equal(b,gl.ONE_MINUS_SRC_ALPHA)},
 depthMask(enabled){state.writable=enabled},
 drawArraysInstanced(primitive,first,n,count){
  assert.equal(primitive,gl.TRIANGLE_STRIP);assert.equal(first,0);assert.equal(n,4);
  assert(state.vao&&state.depth&&state.blend&&!state.writable,'incorrect depth or blending state');
  assert.equal(state.last.length,count*8);assert(count<=384);state.passes++;
 }
};
const program=(vs,fs)=>{
 assert(vs.includes('1.00026-.083')&&vs.includes('dot(upV,rel)'),'projection mismatch');
 assert(fs.includes('discard')&&fs.includes('smoothstep'),'missing coverage clipping');
 const p={p:allocate('program')};
 for(const u of ['front','upV','rightV','eye','aspect','focal','daylight','quay'])p[u]=u;
 return p
};
const ground=makeFootContact(gl,program);
assert.equal(state.attribs[0].divisor,1);assert.equal(state.attribs[1].divisor,1);
assert.equal(state.attribs[0].buffer,state.attribs[1].buffer);assert.equal(state.attribs[0].stride,32);
assert.equal(state.attribs[2].buffer.length,8);assert.equal(state.alive.size,4);
const cam={x:0,y:1.57,z:7,yaw:0,pitch:-.15};
const draw=(objects,camera=cam,daylight=.9)=>{
 const passes=state.passes,updates=state.updates;
 const count=ground.draw(camera,objects,1920,1080,daylight);
 assert.equal(state.passes-passes,count?1:0,'more than one draw');
 assert.equal(state.updates-updates,count?1:0,'unexpected GPU upload');
 assert(state.writable&&!state.blend&&!state.vao,'opaque pass state not restored');
 return Array.from({length:count},(_,i)=>state.last.slice(i*8,i*8+8))
};
const obj=(key,x=0,z=0,extra={})=>({mesh:{key},x,z,y:0,rot:0,scale:1,...extra});
assert.equal(draw([obj('peaks'),obj('lod:cart:drivergrain'),obj('lod:parcel:p1'),obj('avatar:head')]).length,0);
const actors=[];
for(let j=0;j<89;j++){
 const joints=humanPose(j%3?'weaver':'child',38+j,'walk',1.5,j*.213);
 actors.push(obj('actor:face:p'+j,(j%9-4)*.16,-Math.floor(j/9)*.25,{joints,rot:.57}))
}
const bulk=draw(actors);
assert.equal(bulk.length,267);assert.equal(state.passes,1);
assert.equal(state.original.byteLength,12288);
const closeCamera={x:0,y:1.57,z:0,yaw:.35,pitch:-.42,focal:1.7};
const dir=state.uniforms;
for(const action of ['idle','walk','run','cower']){
 for(let frame=0;frame<16;frame++){
  const joints=humanPose('child',912,action,.3,frame*Math.PI/8);
  const o=obj('actor:body:p9',.14,-.53,{joints,rot:.57});
  const [base,left,right]=draw([o]);
  assert(base&&left&&right);
  const h=joints[240],b=joints[241],s=Math.sin(o.rot),c=Math.cos(o.rot);
  for(const [i,mark] of [left,right].entries()){
   const k=(11+i)*16;
   const sole=a=>joints[k+a]*(i?1:-1)*.102*h*b+joints[k+a+8]*.042*h+joints[k+12+a];
   close(mark[0],o.x+c*sole(0)+s*sole(2),'foot x');
   close(mark[2],o.z+c*sole(2)-s*sole(0),'foot z');
   close(mark[3],Math.max(0,sole(1)),'foot elevation');
   close(mark[6],o.rot,'shoe direction');
   assert(mark[7]>.2&&mark[7]<.65);
  }
  assert(Math.min(left[3],right[3])<.00001,'no planted foot');
  if(action==='run'&&frame===4)assert(right[3]>.15&&left[3]<.001,'swing phase reversed')
 }
}
const staticActor=obj('actor:portrait:p1_rig',0,0,{portrait:true,footTall:.75,footBreadth:.91});
const [,shoe]=draw([staticActor]);close(shoe[0],-.102*.75*.91,'portrait breadth');
const room=draw([obj('lod:room:house0',.15,.25,{rot:Math.PI/2}),staticActor]);
assert(room[1][1]>.058&&room[1][1]<.068,'floorboards must receive the shadow');
const bridge=draw([obj('actor:far:p0',42,0)],{...cam,x:42});
assert(bridge[0][1]>.066&&bridge[0][1]<.08);
const quayCam={...cam,x:40,z:12};
assert.equal(draw([obj('actor:far:p0',40,5)],quayCam).length,0,'water should not receive contacts');
assert.equal(draw([obj('actor:far:p0',40,5),obj('lod:harbor')],quayCam).length,3,'missing pier shadows');
assert.equal(dir.get('quay'),1);
assert.equal(draw([obj('actor:far:p0',40,-7),obj('lod:harbor')],quayCam).length,0);
assert.equal(draw([obj('actor:far:p0',296,5)],{...quayCam,x:296}).length,0,'repeated valley water');
assert.equal(draw([obj('lod:cart:wheel',0,0,{y:.48,angle:2}),obj('lod:cart:bodygrain')]).length,2);
assert.equal(draw([obj('dog1'),obj('horse-1'),obj('hen6')]).length,13);
assert.equal(draw([obj('dog2',0,14),obj('horse-1',0,-40),obj('hen0',0,0,{onlyShadow:true})]).length,0);
const player=draw([obj('avatar:walk4mobile',0,0,{hands:true})],{...closeCamera,pitch:-1.28});
assert.equal(player.length,2);assert(player[0][2]!==player[1][2]);
assert.equal(draw([obj('avatar:walk4mobile',0,0,{hands:true,y:-.76})],{...closeCamera,pitch:-1.28}).length,0);
for(let k=-1;k<16;k++){
 const g=new Geometry(1);buildDraftHorse(g,'tang',k<0?null:k*Math.PI/8);
 const marks=draw([obj('lod:cart:horse'+k)]).slice(1);
 assert.equal(marks.length,4);assert(marks.filter(m=>m[3]<.0001).length>=2,'horse missing stance support');
 // Compare each actual hoof cap centre to its own projected shadow.
 for(const m of marks){
  let closest=Infinity;
  for(let i=0;i<g.data.length;i+=9){
   const x=g.data[i],y=g.data[i+1],z=g.data[i+2];
   closest=Math.min(closest,Math.abs(x-m[0])+Math.abs(y-m[3])+Math.abs(z-m[2]));
  }
  assert(closest<.000001,'hoof and footprint out of step '+k+' '+closest)
 }
}
draw([obj('dog2',1,-3)],closeCamera,.1);
close(dir.get('focal'),closeCamera.focal,'focal length');
close(dir.get('daylight'),.1,'ambient daylight');
const front=dir.get('front'),up=dir.get('upV'),right=dir.get('rightV');
for(const [a,b] of [[front,up],[front,right],[right,up]])close(a.reduce((s,x,i)=>s+x*b[i],0),0,'camera orthogonality');
ground.release();ground.release();
assert.equal(state.alive.size,0,'leaked GL handles');assert.equal(draw(actors).length,0);
console.log('PASS: 89 residents in one batch, 64 foot poses, 17 horse samples, terrain masks, render state and cleanup.');
