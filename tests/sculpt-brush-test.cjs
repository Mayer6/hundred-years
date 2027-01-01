'use strict';
// The synthetic plates and independent mesh checker come from hull-test.
// No user images, DOM, WebGL, storage, timers or network are required.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {MultiHull,makeView,check}=require('./hull-test.cjs');
function moduleFrom(name,symbol,dir='characters'){
 const file=[path.resolve(__dirname,'../src',dir,name+'.js'),path.join(__dirname,name+'.js')].find(x=>fs.existsSync(x));
 assert(file,'missing '+name);
 return Function(fs.readFileSync(file,'utf8')+';return '+symbol)()
}
const Brush=moduleFrom('sculpt-brush','SculptBrush');
const {abs,min,max,round,hypot}=Math;
const approx=(actual,target,tol=1e-6)=>assert(abs(actual-target)<tol,actual+' != '+target);
const snapshot=m=>({p:m.positions.slice(),n:m.normals.slice(),stats:structuredClone(m.stats)});
function same(m,s){
 assert.deepEqual(m.positions,s.p);assert.deepEqual(m.normals,s.n);assert.deepEqual(m.stats,s.stats)
}
function normals(mesh){
 const n=mesh.normals;
 for(let i=0;i<n.length;i+=3)approx(hypot(n[i],n[i+1],n[i+2]),1,2.e-6)
}
function changedExactly(b,old){
 const ids=b.changed;
 assert(ids instanceof Uint32Array&&ids.length>0);
 const seen=new Set(ids);
 assert.equal(seen.size,ids.length);
 const {positions:p,normals:n}=b.mesh;
 let moved=0,turned=0;
 for(const j of ids)assert(j<p.length/3);
 for(let i=0;i<p.length;i+=3){
  const dp=p[i]!==old.p[i]||p[i+1]!==old.p[i+1]||p[i+2]!==old.p[i+2];
  const dn=n[i]!==old.n[i]||n[i+1]!==old.n[i+1]||n[i+2]!==old.n[i+2];
  if(dp||dn)assert(seen.has(i/3),'GPU refresh missed a position or normal');
  if(dp)moved++;if(dn)turned++
 }
 assert(moved>0&&turned>0);normals(b.mesh)
}
// A second sheet is a centimetre behind the same front-facing patch.
// It is close and shares the visible normal, but not the mesh topology.
function grid(w=41,h=31,layers=2,slope=0,peak=0){
 const positions=new Float32Array(w*h*layers*3),normals=new Float32Array(positions.length);
 const colors=new Uint8Array(positions.length).fill(107),indices=[];
 const id=(x,y,l=0)=>l*w*h+y*w+x;
 for(let l=0;l<layers;l++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=id(x,y,l),dx=(x-(w-1)*.5)*.01;
  positions.set([dx,.65+y*.01,.10-.01*l+slope*dx+(x===(w-1)/2&&y===(h-1)/2?peak:0)],k*3);
  normals.set([0,0,1],k*3);
  if(x+1<w&&y+1<h)indices.push(k,k+1,k+w,k+1,k+w+1,k+w)
 }
 return {positions,normals,colors,indices:Uint32Array.from(indices),id,w,h}
}
function sample(sheet,x=28,y=15,opts={}){
 const index=sheet.id(x,y);
 return {triangle:2*((sheet.w-1)*y+x),center:Array.from(sheet.positions.slice(3*index,3*index+3)),
  radius:.049,strength:.65,view:[0,0,1],mode:'inflate',...opts}
}
function selection(){
 const source=grid(),before=snapshot(source),base=sample(source),index=source.id(28,15);
 const b=Brush.create(source),m=b.mesh,start=snapshot(m);
 assert.notEqual(m.positions,source.positions);assert.notEqual(m.normals,source.normals);
 assert.equal(m.colors,source.colors);assert.equal(m.indices,source.indices);
 assert.equal(b.begin(),true);assert.equal(b.begin(),false);assert.equal(b.active,true);
 assert(b.dab(base));assert(!b.canUndo);assert(!b.undo());assert(!b.redo());
 changedExactly(b,start);
 const ids=Array.from(b.changed);
 assert(ids.length<source.w*source.h/5);
 assert(ids.every(i=>i<source.w*source.h),'affected the disconnected sheet');
 const amount=base.radius*.083*base.strength;
 approx(m.positions[index*3+2]-start.p[index*3+2],amount);
 assert.deepEqual(m.positions.slice(source.w*source.h*3),start.p.slice(source.w*source.h*3));
 assert(b.end());assert.equal(b.undoCount,1);assert(b.canUndo);assert(b.dirty);
 const first=snapshot(m);
 assert(b.undo());same(m,start);assert(!b.canUndo&&b.canRedo&&!b.dirty);assert(b.redo());same(m,first);
 assert(b.begin());assert(b.dab({...base,mode:'deflate'}));assert(b.cancel());same(m,first);assert(!b.cancel());
 assert(b.undo());assert(b.dab({...base,mode:'deflate'}));assert(!b.canRedo);
 approx(m.positions[index*3+2]-start.p[index*3+2],-amount);
 assert(b.undo());same(m,start);
 assert(!b.dab({...base,view:[0,0,-1]}));assert.equal(b.changed.length,0);same(m,start);
 assert(!b.dab({...base,center:[3,4,5]}));same(m,start);
 assert(b.dab({...base,pressure:.5}));approx(m.positions[index*3+2]-start.p[index*3+2],amount*.5);
 same(source,before);
 const hill=grid(41,31,1,0,.004),smooth=Brush.create(hill),tip=hill.id(20,15)*3+2;
 assert(smooth.dab(sample(hill,20,15,{mode:'smooth'})));
 assert(smooth.mesh.positions[tip]<hill.positions[tip]&&smooth.mesh.positions[tip]>.1);
 const slope=grid(41,31,1,.7),shallow=Brush.create(slope),hit=sample(slope,20,15,{radius:.09,depth:.009});
 assert(shallow.dab(hit));
 assert.equal(shallow.mesh.positions[slope.id(22,15)*3+2],slope.positions[slope.id(22,15)*3+2]);
 assert.notEqual(shallow.mesh.positions[slope.id(21,15)*3+2],slope.positions[slope.id(21,15)*3+2]);
 console.log('PASS connected surface, depth gate, back-face exclusion, local normals, smoothing and pressure.')
}
function symmetry(){
 const source=grid(41,31,1),b=Brush.create(source),m=b.mesh;
 const hit=sample(source,27,15,{mode:'drag',mirror:true,delta:[.002,.001,.001]});
 const unedited=snapshot(m);
 assert(b.begin());
 for(let k=0;k<3;k++)assert(b.dab(hit));
 assert(b.end());assert.equal(b.undoCount,1);
 changedExactly(b,unedited);
 const a=3*source.id(27,15),d=3*source.id(13,15);
 approx(m.positions[a]-source.positions[a],.006*hit.strength);
 for(let k=0;k<3;k++)approx((m.positions[a+k]-source.positions[a+k])*(k===0?-1:1),m.positions[d+k]-source.positions[d+k]);
 assert(b.undo());same(m,unedited);
 const centre=sample(source,20,15,{mode:'drag',mirror:true,delta:[.002,.001,.001]});
 assert(b.dab(centre));
 const i=3*source.id(20,15);
 approx(m.positions[i],0);approx(m.positions[i+1]-source.positions[i+1],.001*hit.strength);
 assert(b.undo());
 const sparse=sample(source,20,15,{radius:.001,center:[.00333,.80333,.1]});
 assert(b.dab(sparse),'a sub-triangle brush failed to reach the nearest point');
 assert(b.changed.length<32);
 console.log('PASS symmetric drag, cached weights, single coverage across the midline and tiny brushes.')
}
function occlusion(){
 // The top layer hides the right half of the lower sheet. The brush
 // centre lies on a visible vertex of the lower layer. A radius-only
 // test would also deform the covered vertices of that same sheet.
 const g=grid(41,31,2),limit=g.w*g.h;
 for(let v=0;v<limit;v++)g.positions[3*v]+=.001;
 for(let v=0;v<limit;v++)g.positions[3*v]+=.2;
 const hit=sample(g,18,15,{radius:.087,view:[0,0,1]});
 hit.triangle+=(g.w-1)*(g.h-1)*2;
 hit.center=[-.02,.8,.09];
 const hidden=3*g.id(22,15,1)+2,visible=3*g.id(19,15,1)+2;
 const brush=Brush.create(g),loose=Brush.create(g,{occlusion:false});
 const before=snapshot(brush.mesh);
 assert(brush.dab(hit));assert(loose.dab(hit));
 assert(brush.mesh.positions[visible]>g.positions[visible]);
 assert.equal(brush.mesh.positions[hidden],g.positions[hidden]);
 assert(loose.mesh.positions[hidden]>g.positions[hidden]);
 const after=snapshot(brush.mesh);
 assert(brush.undo());same(brush.mesh,before);
 assert(brush.redo());same(brush.mesh,after);
 assert(brush.dab(hit));assert.equal(brush.mesh.positions[hidden],g.positions[hidden]);
 console.log('PASS local occlusion and refitting after undo or redo.')
}
function history(){
 const g=grid(),b=Brush.create(g,{history:3}),d=sample(g);
 const versions=[];
 for(let i=0;i<6;i++){
  assert(b.dab(sample(g,7+i*4,12)));versions.push(snapshot(b.mesh));
  assert(b.undoCount<=3&&b.historyBytes<24*1024*1024)
 }
 assert.equal(b.undoCount,3);assert(b.undo());same(b.mesh,versions[4]);assert(b.undo());same(b.mesh,versions[3]);
 assert(b.undo());same(b.mesh,versions[2]);assert.equal(b.dirty,true);assert.equal(b.canUndo,false);
 assert(b.redo());assert(b.redo());assert(b.redo());same(b.mesh,versions[5]);assert.equal(b.redoCount,0);
 const limited=Brush.create(g,{historyBytes:1024}),start=snapshot(limited.mesh);
 assert.throws(()=>limited.dab(d),/范围过大/);same(limited.mesh,start);assert(!limited.active);
 const multiple=Brush.create(g),orig=snapshot(multiple.mesh);
 assert(multiple.begin());assert(multiple.dab(sample(g,8,5)));const ids=Array.from(multiple.changed);
 assert(multiple.dab(sample(g,29,21)));ids.push(...multiple.changed);assert(multiple.end());
 assert.deepEqual(new Set(multiple.changed),new Set(ids));assert.equal(multiple.undoCount,1);
 assert(multiple.undo());same(multiple.mesh,orig);
 for(const opts of [{triangle:-1},{triangle:1.72},{triangle:g.indices.length/3},{radius:0},{radius:200},
  {center:[1,NaN,2]},{view:[0,0,0]},{pressure:-1},{mode:'warp'},{mode:'drag',delta:null},{strength:NaN}]){
  assert.throws(()=>multiple.dab({...d,...opts}));same(multiple.mesh,orig)
 }
 for(const bad of [null,{}, {...g,positions:new Float32Array(3)},{...g,normals:g.normals.slice().fill(0)},
  {...g,indices:new Uint32Array([0,1,55555])},{...g,indices:new Uint32Array([0,0,1])}])assert.throws(()=>Brush.create(bad));
 console.log('PASS grouped undo/redo, cancellation, sparse memory cap, branch history and input checks.')
}
function pick(mesh,target){
 const t=mesh.indices,p=mesh.positions,n=mesh.normals;
 let best=Infinity,triangle=-1,center=null;
 for(let i=0;i<t.length;i+=3){
  const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
  if(n[a+2]+n[b+2]+n[c+2]<1.1)continue;
  const x=(p[a]+p[b]+p[c])/3,y=(p[a+1]+p[b+1]+p[c+1])/3,z=(p[a+2]+p[b+2]+p[c+2])/3;
  const d=(x-target[0])**2+(y-target[1])**2+(z-target[2])**2;
  if(d<best){best=d;triangle=i/3;center=[x,y,z]}
 }
 assert(triangle>=0);
 return {triangle,center,view:[0,0,1],radius:.045,mode:'inflate',strength:.25}
}
function integration(){
 const wardrobe=moduleFrom('npc-costumes','NPCCostumes','core'),atlas=moduleFrom('hull-atlas','HullAtlas');
 const views=[0,90,180,-90,33].map(angle=>makeView(angle));
 const base=MultiHull.build(views,{resolution:96,align:false,projection:true});
 base.atlas=atlas.bake(base,views,{size:1024});
 const portable=wardrobe.decode(wardrobe.encode(base,'模型甲')).model;
 for(const mesh of [base,portable]){
  const b=Brush.create(mesh),original=snapshot(mesh),start=snapshot(b.mesh);
  assert.equal(b.mesh.atlas,mesh.atlas);assert.equal(b.mesh.reference,mesh.reference);
  const d=pick(mesh,[.026,1.583,.122]);
  assert(b.dab(d));assert(b.dab({...d,mirror:true}));assert(b.dab({...d,mode:'smooth'}));
  const after=snapshot(b.mesh);check(b.mesh,true);
  assert(wardrobe.check(b.mesh));assert(wardrobe.decode(wardrobe.encode(b.mesh,'模型甲')).model.atlas);
  assert(MultiHull.glb(b.mesh).byteLength>1024);assert(atlas.glb(b.mesh).byteLength>4096);
  for(let i=0;i<3;i++)assert(b.undo());same(b.mesh,start);
  for(let i=0;i<3;i++)assert(b.redo());same(b.mesh,after);same(mesh,original)
 }
 const mesh=MultiHull.build(views,{resolution:320,align:false,projection:true}),b=Brush.create(mesh);
 const d=pick(mesh,[.021,1.59,.13]),current=snapshot(mesh);
 const start=performance.now();
 for(const mode of ['drag','deflate','inflate','smooth']){
  assert(b.begin());let accepted=0;
  for(let i=0;i<20;i++){
   const moved=b.dab({...d,mode,delta:[.0004,0,.0001],strength:.18,mirror:true});
   if(moved)accepted++
  }
  assert(accepted>0);assert(b.end());assert(b.changed.length<mesh.stats.vertices*.04)
 }
 const ms=(performance.now()-start)/80;
 assert.equal(b.undoCount,4);check(b.mesh,true);wardrobe.check(b.mesh);
 for(let i=0;i<4;i++)assert(b.undo());
 same(b.mesh,current);
 console.log('PASS projected mesh, baked .hylook round-trip, GLB, manifold mesh,',mesh.stats.triangles,'faces,',ms.toFixed(2),'ms per local mirrored dab.')
}
selection();symmetry();occlusion();history();integration();

