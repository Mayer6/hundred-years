'use strict';
// Node-only tests. There is no browser, no network, and no real database.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const entry=path.join(__dirname,'../src/core/npc-costumes.js');
const source=fs.readFileSync(fs.existsSync(entry)?entry:path.join(__dirname,'npc-costumes.js'),'utf8');
function api(store){
 return Function('indexedDB',source+';return {lib:NPCCostumes,build:buildVisitorMesh,glsl:visitorMotionGLSL}')(store)
}
const world={era:'tang',seed:618729,environment:'都城'};
const local={id:'p0',age:31,generation:0,job:4,kind:'织工',traits:{age:31}};
const remote={id:999999,personId:'n999999g1',generation:1,age:23,jobId:6,job:'先生'};
const name='试装　小院';
function model(n=13,m=15){
 const l=(m+1)*n,positions=new Float32Array(l*3),normals=new Float32Array(l*3),
  colors=new Uint8Array(l*3),indices=new Uint32Array(6*n*m);
 let v=0,t=0;
 for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
  const h=j/m,k=i/n*Math.PI*2,s=Math.sin(k),c=Math.cos(k);
  const radius=.21+.047*Math.sin(h*Math.PI*3),x=s*radius,y=h*1.716,z=c*.146;
  positions.set([x,y,z],v);normals.set([s,0,c],v);colors.set([i%256,j%256,(i+j)%256],v);v+=3;
  if(j===0)continue;
  const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
  indices.set([a,b,a+n,b,b+n,a+n],t);t+=6
 }
 return {positions,normals,colors,indices,stats:{path:'source-file.png'},source:'local-photo.png'}
}
function identity(lib){
 assert.equal(lib.key(world,local),'tang/618729/p0g0');
 assert.equal(lib.key(world,{...local,id:'p89'}),'tang/618729/p89g0');
 assert.equal(lib.key(world,{personId:'p0',id:0,job:'织工',age:31}),'tang/618729/p0g0');
 assert.equal(lib.key(world,remote),'tang/618729/n999999g1');
 const teacher={id:'n999999g1',kind:'先生',job:6,age:23,generation:1};
 assert.equal(lib.key(world,teacher),lib.key(world,remote));
 assert.equal(lib.key(world,{...teacher,job:12}),null);
 assert.equal(lib.key(world,{...teacher,worldPerson:true}),null);
 assert.equal(lib.key(world,{id:0,personId:'p0',jobId:6,age:21}),null);
 assert.equal(lib.key(world,{id:'n999999g1',number:999999,worldPerson:true,traits:{age:21}}),lib.key(world,remote));
 assert.notEqual(lib.key(world,local),lib.key({...world,seed:1},local));
 assert.notEqual(lib.key(world,local),lib.key({...world,era:'qin'},local));
 assert.notEqual(lib.key(world,local),lib.key(world,{...local,generation:1}));
 assert.equal(lib.key(world,{...local,age:18,traits:{age:18}}),lib.key(world,local));
 for(const f of [null,{},3,{...local,age:17},{...local,child:true},{...local,traits:{age:16}},
     {...local,historic:true},{...local,job:6},{...local,age:NaN},{...local,generation:-1},{...local,generation:1.2},
     {...remote,id:999998},{...remote,age:16},{...remote,jobId:12},{...remote,personId:'p25'},
     ...['p25','p90','p2r','p2g03','p-1','p9g999','p11x','p0\n','n0g0','n1000000g0','n999g3x',
      'n999999g999','alert()','<img src=x>','constructor','__proto__','p01'].map(id=>({...local,id}))]){
   assert.equal(lib.key(world,f),null,'accepted invalid identity '+JSON.stringify(f))
 }
 for(const invalid of [null,{era:'../',seed:14},{era:'tang',seed:-1},{era:'custom',seed:2**32}]){
  assert.equal(lib.key(invalid,local),null)
 }
 console.log('PASS: adult, child and household generation checks, era/seed and valid scene identity.')
}
function validate(lib,build,glsl){
 const first=model(),p=lib.check(first),bytes=lib.encode(p,name);
 assert(!Object.hasOwn(p,'source'));assert(!Object.hasOwn(p.stats,'path'));
 assert(!Buffer.from(bytes).includes('source-file.png'));assert(!Buffer.from(bytes).includes('local-photo.png'));
 const donor=new Uint8Array(bytes.byteLength+13);donor.set(new Uint8Array(bytes),7);
 const copy=lib.decode(donor.subarray(7,7+bytes.byteLength));
 assert.deepEqual(copy.model,p);assert.equal(copy.label,'试装 小院');
 assert.equal(lib.maxBytes,64*1024*1024);assert(lib.maxTriangles<=640000);
 assert.throws(()=>lib.decode('hello'));
 assert.throws(()=>lib.decode(bytes.slice(0,bytes.byteLength-1)));
 for(const i of [0,2,4,6,8,12,17,23,24,25,28,30,33,39,40,55,114,bytes.byteLength-1]){
  const bad=bytes.slice(0);new Uint8Array(bad)[i]^=32;
  assert.throws(()=>lib.decode(bad),'unnoticed damage at '+i)
 }
 for(const label of [' ','<script>','img.jpg','/tmp/test','<img src=x>','&','\0','ab\u202ec',
  'x'.repeat(33),'A "B"','<','"onclick','😀',42])assert.throws(()=>lib.encode(p,label));
 for(const f of [q=>q.positions[1]=NaN,q=>q.positions[2]=Infinity,q=>q.normals[3]=NaN,
  q=>q.normals.fill(0),q=>q.positions.fill(0),q=>q.positions=new Float64Array(q.positions),
  q=>q.indices[1]=q.indices[0],q=>q.indices[1]=q.positions.length,q=>q.colors=q.colors.slice(0,-1),
  q=>q.positions[2]=-7,q=>q.indices=q.indices.slice(0,-2),
  q=>q.indices=new Uint32Array(3*640001),q=>q.indices=null]){
   const m=model();f(m);assert.throws(()=>lib.check(m))
 }
 const g={data:[],material:7,bone:5,uvFace:null};
 const result=build(g,p,1);
 assert(g.data instanceof Float32Array);
 assert.equal(result.triangles,p.indices.length/3);
 assert.equal(g.data.length,9*p.indices.length);assert.equal(g.bones.length,p.indices.length);
 assert.equal(g.types.length,p.indices.length);
 const packedSource=[path.join(__dirname,'packed-geometry.js'),path.join(__dirname,'../src/graphics/packed-geometry.js')].find(f=>fs.existsSync(f));
 if(packedSource){
  const Packed=Function('rng',fs.readFileSync(packedSource,'utf8')+';return PackedGeometry')(()=>()=>0);
  const target=new Packed(1);build(target,p,1);
  for(const k of ['data','bones','types'])assert.deepEqual(target[k],g[k]);
  assert.equal(target.uvs,null)
 }
 assert(g.data.every(Number.isFinite));assert(g.types.every(m=>m===0));
 assert.equal(g.material,7);assert.equal(g.bone,5);assert.equal(g.uvFace,null);
 for(let i=0;i<6;i++)assert(g.bones.includes(i),'missing motion channel '+i);
 const height=g.data.filter((_,i)=>i%9===1);assert(Math.abs(Math.max(...height)-1.74)<1e-6);assert.equal(Math.min(...height),0);
 assert.match(glsl,/uniform vec4 visitorPose/);assert.match(glsl,/void visitorPosition/);
 assert(!/https?:\/\/|XMLHttpRequest|\bfetch\s*\(/.test(source));
 const custom=model();custom.positions[0]+=.13;const compact=lib.encode(custom, '户一');
 assert.notDeepEqual(Buffer.from(bytes),Buffer.from(compact));
 console.log('PASS: strict typed geometry, face budget, bounds, finite normals, archive integrity, safe names and no source images.')
}
function density(lib,build){
 // Above 65,536 vertices the binary stream must use full 32-bit indices.
 const large=lib.check(model(319,359));
 const packet=lib.encode(large,'归来');
 assert.equal(new DataView(packet).getUint32(28,true),4);
 assert.deepEqual(lib.decode(packet).model.indices,large.indices);
 const sizes=[];
 for(const [quality,max] of [[.24,18000],[.5,80000],[1,220000],[2,640000]]){
  const shaped=lib.prepare(large,quality);
  assert(shaped.stats.triangles<=max&&shaped.stats.triangles>1000);
  assert.strictEqual(shaped,lib.prepare(large,quality));
  assert.equal(shaped.positions.length,shaped.normals.length);
  assert.equal(shaped.positions.length,shaped.colors.length);
  assert(shaped.indices.every(i=>i<shaped.positions.length/3));sizes.push(shaped.stats.triangles);
  const g={data:[]};build(g,large,quality);
  assert.equal(g.data.length/27,shaped.stats.triangles);
  let lo=1e5,hi=-1e5;
  for(let i=1;i<g.data.length;i+=9){lo=Math.min(lo,g.data[i]);hi=Math.max(hi,g.data[i])}
  assert(Math.abs(lo)<1e-6&&Math.abs(hi-1.74)<1e-6,'floating or truncated mesh')
 }
 assert(sizes[1]<sizes[2]&&sizes[0]<sizes[1]);
 console.log('PASS: binary 32-bit archive, indexed mesh levels, fixed sole contact and original geometry.',sizes)
}

function atlasFor(mesh,side=1024){
 // Split every corner to exercise UV seams. Topology remains identical.
 const count=mesh.indices.length,indices=Uint32Array.from(mesh.indices,(_,i)=>count-1-i);
 const uv=new Float32Array(count*2),source=new Uint32Array(count),pixels=new Uint8Array(side*side*4);
 for(let i=0;i<count;i++){
  const at=indices[i];source[at]=mesh.indices[i];
  uv[at*2]=((i*7)%997)/997;uv[at*2+1]=((i*13)%1297)/1297
 }
 for(let i=0;i<pixels.length;i+=4*37)pixels.set([i%251,(i+17)%137,(i+7)%213,255],i);
 mesh.atlas={width:side,height:side,pixels,indices,source,uv,stats:{name:'private-photo.png'}};return mesh
}
async function texture(lib,build){
 // A tiny original v1 fixture, kept here independently of the new writer.
 const old=Buffer.from('SFlMSwEAKAADAAAAAQAAAAYAAACFAAAA3wUrNgIAAAAAAAAAAAAAAOaXp+iho83MTL4AAAAAj8L1Pc3MTD4Sg0A+j8L1vQAAAABSuN4/CtcjPgAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAP48tKWYgKcqPeAAAAQACAA==','base64');
 const legacy=lib.decode(old);assert.equal(legacy.label,'旧衣');assert(!legacy.model.atlas);
 assert(Buffer.from(lib.encode(legacy.model,legacy.label)).equals(old));
 const m=atlasFor(model()),a=m.atlas,packet=lib.encode(m,'图集甲'),header=new DataView(packet);
 assert.equal(header.getUint16(4,true),2);assert.equal(header.getUint32(32,true),1024);
 assert.equal(header.getUint32(36,true),a.source.length);
 assert(!Buffer.from(packet).includes('private-photo.png'));
 assert(!Object.hasOwn(lib.decode(packet).model.atlas,'stats'));
 const held=lib.check(m);
 assert.deepEqual(lib.decode(packet).model,held);
 for(const i of [4,32,36,header.getUint32(20,true)-1,packet.byteLength-a.pixels.byteLength-1]){
  const bad=packet.slice(0);new Uint8Array(bad)[i]^=1;assert.throws(()=>lib.decode(bad))
 }
 for(const edit of [a=>a.width=4096,a=>a.height=-1,a=>a.height=2048,a=>a.width='1024',
  a=>a.pixels=a.pixels.subarray(4),a=>a.indices=a.indices.subarray(1),a=>a.source=a.source.subarray(1),
  a=>a.uv=a.uv.subarray(1),a=>a.source[0]=321456,a=>a.uv[4]=NaN,a=>a.uv[7]=1.01,a=>a.uv[8]=-.12,
  a=>a.uv[2]=Infinity,a=>a.indices[0]=a.indices[1],a=>a.indices[4]=0xffffffff,a=>a.pixels[4]=240,
  a=>a.pixels.fill(0),a=>a.uv=new Uint32Array(a.uv)]){
  const bad={...a,uv:a.uv.slice(),indices:a.indices.slice(),source:a.source.slice(),pixels:a.pixels.slice()};
  edit(bad);assert.throws(()=>lib.check({...m,atlas:bad}))
 }
 const near={data:[],uvs:null},far={data:[],uvs:null},n=build(near,held,1),f=build(far,held,.5);
 assert(n.textured&&n.textureSize===1024&&n.triangles===m.indices.length/3);
 assert(!f.textured&&f.textureSize===0&&far.uvs===null);
 assert.equal(near.uvs.length,2*m.indices.length);
 for(let i=0;i<m.indices.length;i++)for(let c=0;c<2;c++)assert.equal(near.uvs[i*2+c],a.uv[2*a.indices[i]+c]);
 const full=atlasFor(model(151,173),2048);
 const second=lib.encode(full,'图集乙'),read=lib.decode(second).model;
 assert(read.atlas.source.length>65536&&read.atlas.width===2048);
 assert.deepEqual(read,lib.check(full));
 const idb=fakeDatabase(),worldA=api(idb).lib,worldB=api(idb).lib;
 const wait=worldA.installPacket(world,remote,new Uint8Array(packet));
 new Uint8Array(packet).fill(0);const record=await wait;
 assert(record.persistent&&record.textureSize===1024);
 assert.equal((await worldB.refresh(world))[0].textureSize,1024);
 const loaded=await worldB.load(world,remote);
 assert.deepEqual(loaded.model,held);
 await assert.rejects(worldA.installPacket(world,{...remote,age:15},second));
 await assert.rejects(worldA.installPacket(world,remote,packet));
 assert.equal((await worldA.get(record.key)).label,'图集甲');
 assert.deepEqual(lib.decode(await (await worldB.pack(record.key)).arrayBuffer()).model,held);
 assert(await worldB.remove(record.key));
 console.log('PASS: old v1 fixture, 1K/2K v2 textures, UV seams, two index widths, safe packet transfer, corruption and level-of-detail.')
}

function reconstruction(lib,build){
 const location=['visual-hull.js','../src/graphics/visual-hull.js','../src/core/visual-hull.js','../src/characters/visual-hull.js','../src/ui/visual-hull.js']
   .map(name=>path.resolve(__dirname,name)).find(name=>fs.existsSync(name));
 if(!location)return;
 const hull=Function(fs.readFileSync(location,'utf8')+';return MultiHull')();
 const baked=['hull-atlas.js','../src/characters/hull-atlas.js'].map(n=>path.resolve(__dirname,n)).find(f=>fs.existsSync(f));
 const texture=baked?Function(fs.readFileSync(baked,'utf8')+';return HullAtlas')():null;
 // Parametric adult, five orthographic silhouettes. No source photographs.
 function matter(deg){
 const w=256,h=256,c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180),pixels=new Uint8ClampedArray(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=(i+.5-w*.5)*1.87/w,y=1.774-(j+.5)*1.87/h;
  const ell=(cx,cy,cz,a,b,d)=>((x-cx*c-cz*s)/Math.hypot(a*c,d*s))**2+((y-cy)/b)**2<1;
  let active=ell(0,1.618,-.005,.092,.121,.104)||ell(0,1.46,0,.061,.10,.064)||ell(0,1.204,0,.178,.279,.117)||ell(0,1.027,0,.159,.162,.114);
  for(const side of [-1,1])active||=ell(side*.194,1.211,0,.052,.22,.062)||ell(side*.231,.975,0,.045,.183,.06)||ell(side*.08,.723,0,.071,.287,.08)||ell(side*.08,.321,0,.057,.282,.064)||ell(side*.08,.066,.048,.057,.066,.143);
  if(active)pixels.set(y>1.45?[200,139,82,255]:y>.9?[160,49,35,255]:[23,31,40,255],4*(j*w+i))
 }
 return {angle:deg,pixels,width:w,height:h}
}

 const source=[0,90,180,270,47].map(matter),sizes=[];
 for(const resolution of [96,144,208,280]){
  const model=hull.build(source,{resolution,height:1.72,align:false,projection:resolution===144});
  if(texture&&resolution===144){
   model.atlas=texture.bake(model,source,{size:1024});
   const {model:saved}=lib.decode(lib.encode(model,'视图重建行装'));
   assert(!saved.reference);assert.deepEqual(saved.atlas.source,model.atlas.source);
   const near={data:[]};
   assert(build(near,saved,1).textured);assert.equal(near.uvs.length,saved.indices.length*2)
  }
  const valid=lib.check(model),encoded=lib.encode(valid,'本地成年角色'),{model:decoded}=lib.decode(encoded);
  assert.deepEqual(decoded,valid);assert(!Object.hasOwn(decoded,'pixels'));
  const g={data:[]},detail=build(g,decoded,.5);
  assert(detail.triangles<=80000);assert.equal(new Set(g.bones).size,6);
  sizes.push([valid.stats.triangles,detail.triangles])
 }
 console.log('PASS: five synthetic views, indexed hull, archive and all motion channels.',sizes)
}
// A small, in-memory IndexedDB stand-in. It clones written records,
// commits only on complete, and can deliberately abort a transaction.
function fakeDatabase(){
 const stores=new Map(),db={objectStoreNames:{contains:n=>stores.has(n)},createObjectStore:n=>stores.set(n,new Map()),
  transaction(names,mode){
   const workspace=new Map([...stores].map(([k,v])=>[k,new Map(v)])),tx={
    objectStore:n=>({
     get:k=>({result:structuredClone(workspace.get(n).get(k))}),
     getAll:()=>({result:structuredClone([...workspace.get(n).values()])}),
     put:(value,key=value.key)=>{workspace.get(n).set(key,structuredClone(value));return {result:key}},
     delete:k=>{workspace.get(n).delete(k);return {result:undefined}}
    }),abort:()=>tx.failed=true
   };
   queueMicrotask(()=>{
    if(tx.failed||mode==='readwrite'&&db.fail){
     tx.error=Error('write denied');tx.onabort();return
    }
    if(mode==='readwrite')for(const [k,v] of workspace)stores.set(k,v);
    tx.oncomplete()
   });return tx
  },close(){}};
 return {db,stores,open(){
  const req={result:db};
  queueMicrotask(()=>{req.onupgradeneeded?.();req.onsuccess()});return req
 }}
}
async function storage(){
 const idb=fakeDatabase(),first=api(idb).lib,second=api(idb).lib;
 assert.equal((await first.refresh(world)).length,0);
 await assert.rejects(first.install(world,{...local,age:12},model(),'少年'));
 const item=model(),original=item.positions[0],wait=first.install(world,local,item,'行装一');
 item.positions[0]=1234;
 const a=await wait;assert(a.persistent);assert.equal(a.model.positions[0],original);
 assert.equal(first.lookup(world,local).revision,a.revision);
 assert.equal(first.has(world,local),true);
 assert.equal(first.has(world,{...local,generation:1}),false);
 assert(!second.has(world,local));
 const meta=await second.refresh(world);
 assert(meta.length===1&&!Object.hasOwn(meta[0],'model'));
 assert(second.has(world,local));assert.equal(second.lookup(world,local),null);
 const [x,y]=await Promise.all([second.load(world,local),second.load(world,local)]);
 assert.strictEqual(x,y);assert.equal(x.label,'行装一');assert.deepEqual(x.model,a.model);
 const blob=await first.pack(a.key),data=await blob.arrayBuffer();
 const parsed=second.decode(data);
 assert.equal(parsed.label,a.label);assert.deepEqual(parsed.model,x.model);
 assert.equal((await second.install(world,remote,parsed.model,'归来')).id,remote.personId);
 assert.equal((await first.list(world)).length,2);
 assert.equal((await first.list({...world,seed:0})).length,0);
 const b=await first.install(world,local,model(),'行装二');assert.notEqual(b.revision,a.revision);
 await second.refresh(world);assert.equal(second.lookup(world,local),null);
 assert.equal((await second.load(world,local)).label,'行装二');
 await assert.rejects(first.install(world,local,model(),'<img>'));assert.equal((await second.get(a.key)).label,'行装二');
 assert(await second.remove(a.key));assert.equal(await first.remove(a.key),false);
 await first.refresh(world);assert(!first.has(world,local));assert(!first.lookup(world,local));
 assert(!(await first.get(a.key)));
 const noDb=api(null).lib,unsaved=await noDb.install(world,local,parsed.model,parsed.label);
 assert.equal(unsaved.persistent,false);assert(noDb.has(world,local));assert.equal((await noDb.list()).length,1);
 assert.deepEqual(noDb.decode(await (await noDb.pack(unsaved.key)).arrayBuffer()).model,parsed.model);
 assert(await noDb.remove(unsaved.key));assert(!noDb.has(world,local));
 idb.db.fail=true;const fallback=await first.install(world,local,model(),'暂存');
 assert(!fallback.persistent);assert(!idb.stores.get('geometry').has(fallback.key));
 assert.equal((await first.refresh(world)).find(z=>z.key===fallback.key).label,'暂存');
 idb.db.fail=false;assert(await first.remove(fallback.key));
 const old=await first.get(first.key(world,remote));
 new Uint8Array(idb.stores.get('geometry').get(old.key))[42]^=64;
 const third=api(idb).lib;await third.refresh(world);
 await assert.rejects(third.load(world,remote));
 assert(!third.has(world,remote));assert((await third.list(world))[0].damaged);
 assert(await third.remove(old.key));assert.deepEqual(await third.list(),[]);
 console.log('PASS: atomic storage, cross-page refresh, stable generation, memory rescue, corruption and removal.')
}
(async()=>{
 const {lib,build,glsl}=api(null);
 identity(lib);validate(lib,build,glsl);density(lib,build);reconstruction(lib,build);await storage();await texture(lib,build)
})().catch(e=>{console.error(e.stack);process.exitCode=1});
