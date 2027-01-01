'use strict';
// Offline brush integration. The two overlapping grids expose incorrect
// front/back picks, missed BVH refits and loss of seam-duplicated UV data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {mock,picture,load}=require('./mesh-preview-test.cjs');
const projector=load('view-projection','ViewProjection');
const local=path.join(__dirname,'mesh-preview-brush.js');
const Viewer=fs.existsSync(local)?Function('ViewProjection',fs.readFileSync(local,'utf8')+';return MeshPreview')(projector):
 load('mesh-preview','MeshPreview',projector);
const Sculpt=load('sculpt-brush','SculptBrush');
function grids(n,back=true){
 const sides=back?2:1,count=(n+1)**2*sides;
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
 const colors=new Uint8Array(count*3).fill(180),indices=new Uint32Array(n*n*6*sides);
 let v=0,f=0;
 for(let layer=0;layer<sides;layer++){
  for(let row=0;row<=n;row++)for(let col=0;col<=n;col++){
   positions[3*v]=(col/n-.5)*.72;positions[3*v+1]=row/n;
   positions[3*v+2]=layer?-.032:.032;normals[3*v+2]=layer?-1:1;
   if(row&&col){
    const a=v-n-2,b=v-n-1,c=v,d=v-1;
    indices[f++]=a;indices[f++]=layer?c:b;indices[f++]=layer?b:c;
    indices[f++]=a;indices[f++]=layer?d:c;indices[f++]=layer?c:d
   }
   v++
  }
 }
 return {positions,normals,colors,indices}
}
const near=(a,b,err=.00003)=>assert.ok(Math.abs(a-b)<err,a+' not near '+b);
function evaluate(hit,mesh){
 assert.ok(hit);assert.equal(hit.face,hit.triangle);
 assert.deepEqual(hit.indices,Array.from(mesh.indices.slice(hit.face*3,hit.face*3+3)));
 near(hit.barycentric.reduce((x,y)=>x+y),1);
 for(let i=0;i<3;i++){
  const v=hit.indices.reduce((s,n,k)=>s+mesh.positions[3*n+i]*hit.barycentric[k],0);
  near(v,hit.center[i])
 }
 near(Math.hypot(...hit.view),1);near(Math.hypot(...hit.normal),1)
}
const pixel=(x=240,y=300,extra={})=>({clientX:x,clientY:y,...extra});
function fixture(mesh,settings={}){
 const base=mock(),brush=Sculpt.create(mesh),events=[];
 let camera=[];
 const preview=Viewer.create(base.canvas,{onView(...args){camera=args}});
 const enable=(mode,opts={})=>preview.setBrush({brush,mode,radius:.064,strength:.73,mirror:false,
  onChange(input){events.push(input)},onEnd(changed){events.push(changed)},...settings,...opts});
 preview.setMesh(brush.mesh);base.step();
 return {...base,preview,brush,events,enable,camera:()=>camera}
}
function pickGrid(){
 const input=grids(47),v=fixture(input),p=v.preview;
 assert.equal(p.pick(-1,300),null);assert.equal(p.pick(240,Infinity),null);assert.equal(p.pick(4,31),null);
 for(const [angle,tilt] of [[0,0],[43,9],[180,0],[-147,-24],[-53,26]]){
  p.setView(angle,tilt,1.47);v.step();
  const hit=p.pick(240,300),forward=Math.abs(angle)<90?1:-1;evaluate(hit,input);
  near(hit.center[2],.032*forward);assert.ok(hit.normal[2]*forward>.99);
  near(hit.view[1],Math.sin(tilt*Math.PI/180));
  near(hit.view[0],-Math.sin(angle*Math.PI/180)*Math.cos(tilt*Math.PI/180))
 }
 p.reset();v.step();
 const split=input.positions.length/2;
 // A disconnected front triangle sheet moves behind the rear sheet.
 const changed=new Uint32Array(split/3);
 for(let j=0;j<changed.length;j++){changed[j]=j;v.brush.mesh.positions[j*3+2]=-.062}
 assert.equal(p.refresh(changed),true);near(p.pick(240,300).center[2],-.032);
 assert.equal(p.refresh([1.5]),false);assert.equal(p.refresh([-1]),false);
 assert.equal(p.refresh([input.positions.length]),false);
 p.setMesh(null);assert.equal(p.pick(240,300),null);p.dispose();assert.equal(v.ids.size,0)
}
async function sculpt(){
 const input=grids(82),v=fixture(input),{preview:p,brush,events,emit,step,updates}=v;
 assert.throws(()=>p.setBrush({brush:Sculpt.create(input)}));
 assert.throws(()=>p.setBrush({brush,mode:'no'}));
 assert.throws(()=>p.setBrush({brush,mode:'smooth',radius:NaN}));
 assert.equal(v.enable('inflate'),true);assert.equal(p.spin(true),false);step();
 emit('pointermove',pixel());assert.deepEqual(step(),['stage','body','brush']);
 near(v.passes.at(-1).indicator[0],0);near(v.passes.at(-1).indicator[1],0);
 const radius=v.passes.at(-1).brushSize[0];p.setView(0,0,2);
 emit('pointermove',pixel());step();near(v.passes.at(-1).brushSize[0],radius*2);
 p.reset();step();
 emit('pointerdown',pixel());assert.ok(brush.active);assert.ok(updates.length>=2);
 emit('pointermove',pixel(249));emit('pointerup',pixel(250));
 assert.ok(brush.canUndo&&!brush.active);assert.equal(events.at(-1),true);
 assert.ok(brush.mesh.positions.some((x,i)=>x!==input.positions[i]),'No surface delta');
 assert.ok(brush.mesh.normals.some((x,i)=>x!==input.normals[i]),'No normal delta');
 assert.ok(brush.mesh.positions.subarray(input.positions.length/2).every((x,i)=>x===input.positions[i+input.positions.length/2]));
 assert.ok(p.pick(240,300).center[2]>.0321);
 assert.ok(updates.every(u=>u.length<input.positions.length/2),'Expected a partial buffer upload');
 assert.deepEqual(step(),['light','stage','body','brush']);
 let hidden=false;
 const original=v.canvas.toBlob;
 v.canvas.toBlob=function(fn,mime){hidden=v.passes.at(-1).kind==='body';original.call(this,fn,mime)};
 assert.ok(await p.download());assert.ok(hidden,'Brush overlay in capture');
 assert.ok(brush.undo());assert.ok(p.refresh(brush.changed));near(p.pick(240,300).center[2],.032);
 assert.deepEqual(brush.mesh.positions,input.positions);
 assert.ok(brush.redo());p.refresh(brush.changed);step();
 const before=brush.mesh.positions.slice();v.enable('drag',{mirror:true});
 emit('pointerdown',pixel());emit('pointermove',pixel(249,297));assert.ok(brush.active);
 const move=events.at(-1);assert.ok(move.delta[0]>0&&move.delta[1]>0);near(move.delta[2],0);assert.ok(move.mirror);
 const escaped=emit('keydown',{key:'Escape'});assert.ok(escaped.cancelled);emit('pointerup',pixel(249,297));
 assert.equal(events.at(-1),false);assert.deepEqual(brush.mesh.positions,before);step();
 const frame=events.length;
 emit('keydown',{key:' ',code:'Space'});emit('pointerdown',pixel());emit('pointermove',pixel(260,328));
 emit('pointerup',pixel(260,328));emit('keyup',{code:'Space',key:' '});
 assert.equal(events.length,frame);assert.ok(v.camera()[0]>5);p.reset();step();
 v.enable('smooth');emit('pointerdown',pixel());emit('pointercancel',pixel());
 assert.equal(events.at(-1),false);assert.deepEqual(brush.mesh.positions,before);
 v.enable('deflate');
 emit('pointerdown',pixel(240,300,{pointerType:'touch'}));
 emit('pointerdown',pixel(300,300,{pointerType:'touch',pointerId:2}));
 assert.equal(brush.active,false);assert.deepEqual(brush.mesh.positions,before);
 emit('pointermove',pixel(362,300,{pointerType:'touch',pointerId:2}));
 emit('pointerup',pixel(362,300,{pointerType:'touch',pointerId:2}));
 emit('pointerup',pixel(240,300,{pointerType:'touch'}));
 assert.ok(v.camera()[1]>1.8);assert.equal(v.pointers.size,0);
 p.reset();step();emit('pointerdown',pixel(240,300,{pointerType:'pen',pressure:.45}));
 near(events.at(-1).pressure,.45);near(events.at(-1).strength,.73);
 emit('webglcontextlost');assert.equal(brush.active,false);assert.deepEqual(brush.mesh.positions,before);
 emit('webglcontextrestored');step();assert.equal(v.canvas.style.cursor,'crosshair');
 emit('pointerdown',pixel());emit('pointerup',pixel());assert.equal(events.at(-1),true);
 p.setBrush(null);step();assert.ok(!v.passes.some(pass=>pass.kind==='brush'));assert.equal(v.canvas.style.cursor,undefined);
 p.dispose();assert.equal(v.ids.size,0);assert.equal(v.listeners.size,0)
}
function preservedTexture(){
 const frames=[0,90].map(picture),hull=load('visual-hull','MultiHull'),atlas=load('hull-atlas','HullAtlas');
 const original=hull.build(frames,{projection:true,resolution:70,align:false});
 const dye=atlas.bake(original,frames,{size:1024});
 for(const baked of [false,true]){
  const input=baked?{...original,atlas:dye}:original;
  const v=fixture(input),p=v.preview;
  if(!baked)p.setFrames(frames);
  assert.ok(v.enable('inflate',{radius:.123}));v.step();
  const size=v.ids.size;
  v.emit('pointerdown',pixel());v.emit('pointerup',pixel());assert.equal(v.events.at(-1),true);
  assert.deepEqual(v.step(),['light','stage','body','brush']);
  const last=v.passes.at(-2);
  if(baked){
   assert.equal(last.hasDye[0],1);
   const pos=v.updates[0].buffer.data;
   for(let j=0;j<dye.source.length;j++)for(let i=0;i<3;i++)assert.equal(pos[3*j+i],v.brush.mesh.positions[3*dye.source[j]+i]);
   assert.strictEqual(v.brush.mesh.atlas,dye)
  }else assert.equal(last.vpCount[0],2);
  assert.ok(v.brush.undo());p.refresh(v.brush.changed);v.step();
  assert.equal(v.ids.size,size,'Refreshing rebuilt GPU resources');
  v.emit('webglcontextlost');v.emit('webglcontextrestored');v.step();
  const restored=v.passes.find(x=>x.kind==='body');assert.equal((baked?restored.hasDye:restored.vpCount)[0],baked?1:2);
  p.dispose();assert.equal(v.ids.size,0)
 }
}
function speedAndFloor(){
 const input=grids(93),a=fixture(input),b=fixture(input);
 for(const [v,count] of [[a,1],[b,4]]){
  v.enable('drag',{radius:.084,strength:.38});v.step();
  v.emit('pointerdown',pixel());for(let i=1;i<=count;i++)v.emit('pointermove',pixel(240+18*i/count));
  v.emit('pointerup',pixel(258));assert.equal(v.events.at(-1),true)
 }
 assert.ok(a.events.length>=3,'Fast pointer delta should be subdivided');
 let maxError=0;
 for(let i=0;i<a.brush.mesh.positions.length;i++)maxError=Math.max(maxError,
  Math.abs(a.brush.mesh.positions[i]-b.brush.mesh.positions[i]));
 assert.ok(maxError<.00005,'Fast drag differs from slow drag '+maxError);
 const floor=fixture(grids(61));
 floor.preview.reset();floor.step();const base=floor.passes[0].leftSole[0],m=floor.brush.mesh;
 const moved=[];
 for(let i=0;i<m.positions.length;i+=3){
  if(m.positions[i+1]>.04||m.positions[i]>=0)continue;
  m.positions[i]-=.037;moved.push(i/3)
 }
 floor.preview.refresh(moved);floor.step();
 const stage=floor.passes.find(x=>x.kind==='stage');near(stage.leftSole[0],base-.037,.00004);
 for(const v of [a,b,floor])v.preview.dispose()
}
function stress(){
 const input=grids(226),total=input.indices.length/3,v=fixture(input),p=v.preview;
 const begin=performance.now();v.enable('drag');const ready=performance.now();
 for(let i=0;i<1750;i++){
  const hit=p.pick(240+118*Math.cos(i*.1234),300+159*Math.sin(i*.73));
  assert.ok(hit&&hit.center[2]>.03199);if(i%112===0)evaluate(hit,input)
 }
 const end=performance.now();
 const at=p.pick(241,301),first=performance.now();
 v.emit('pointerdown',pixel(241,301));for(let i=1;i<=20;i++)v.emit('pointermove',pixel(241+i,301+i%3));
 v.emit('pointerup',pixel(261,303));assert.equal(v.events.at(-1),true);
 const done=performance.now();assert.ok(at);
 console.log('BVH '+total+' faces, construction '+(ready-begin).toFixed(1)+' ms, 1750 picks '+
  (end-ready).toFixed(1)+' ms, 20 drag increments '+(done-first).toFixed(1)+' ms.');
 p.dispose()
}
(async()=>{pickGrid();await sculpt();preservedTexture();speedAndFloor();stress();
 console.log('PASS mesh strokes, frontmost picking, rotation, pressure, cancellation, GPU subranges, atlas seams and context restore.')
})().catch(e=>{console.error(e);process.exitCode=1});

