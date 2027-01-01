'use strict';
// Local wardrobe. HYLK stores checked mesh attributes, an optional baked
// surface texture and a short display name. Character bindings, source
// plates, file names, arbitrary metadata and URLs never enter an export.
const NPCCostumes=(()=>{
 const {abs,hypot,min,max,floor,round,ceil,sqrt}=Math;
 const maxBytes=64*1024*1024,maxTriangles=640000,maxVertices=3*maxTriangles;
 const header=40,magic=0x4b4c5948; // HYLK, little endian
 const manifest='manifest',payload='geometry';
 const known=new Map(),cache=new Map(),fallback=new Map(),bad=new Set();
 const derived=new WeakMap(),checked=new WeakSet();
 const integer=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
 const fail=message=>{throw Error(message)};
 const scenario=/^(?:tang|qin|han|shang|ming|song|myth|custom)$/;
 function scope(c){
  if(!c||typeof c.era!=='string'||!scenario.test(c.era)||!integer(c.seed,0,4294967295))return null;
  return c.era+'/'+c.seed+'/'
 }
 const localRE=/^p([0-9]|[1-8][0-9])(?:g([0-9]|[1-9][0-9]))?$/;
 const villageRE=/^n(0|[1-9][0-9]{0,5})g([0-9]|[1-9][0-9])$/;
 function key(c,f){
  const domain=scope(c);
  if(!domain||!f||f.child||f.historic||f.jobId===12||f.kind==='孩童'||f.job==='孩童')return null;
  // For live actors and archive previews the current record takes
  // precedence over an older household relation carried by the preview.
  const age=f.age??f.traits?.age;
  if(!integer(age,18,120)||f.traits?.age!=null&&!integer(f.traits.age,18,120))return null;
  const id=typeof f.id==='string'?f.id:f.personId??f.relationId;
  if(typeof id!=='string'||id.length>14)return null;
  const p=localRE.exec(id);
  if(p){
   // Local job 6 is the child archetype. Atlas job 6 is a teacher,
   // so don't apply this check to the million-resident catalogue.
   if(f.job===6||f.jobId===6)return null;
   const slot=+p[1],alias=typeof f.relationId==='string'&&localRE.exec(f.relationId);
   const g=f.generation??(p[2]!==undefined?+p[2]:alias&&alias[2]!==undefined?+alias[2]:0);
   if(slot===25||!integer(g,0,99)||p[2]!==undefined&&+p[2]!==g)return null;
   if(c.environment==='乡村'&&slot>48||c.environment==='山林'&&![0,28,29,30].includes(slot))return null;
   return domain+'p'+slot+'g'+g
  }
  const n=villageRE.exec(id);
  if(!n||f.job===12||f.worldPerson&&f.job===6||f.generation!=null&&f.generation!==+n[2])return null;
  const reserved=c.environment==='都城'?89:c.environment==='乡村'?48:c.environment==='山林'?4:0;
  if(+n[1]<reserved||typeof f.id==='number'&&f.id!==+n[1]||f.number!=null&&f.number!==+n[1])return null;
  return domain+id
 }
 function parseKey(k){
  if(typeof k!=='string'||k.length>48)return null;
  const [era,input,id,...extra]=k.split('/'),seed=Number(input);
  if(extra.length||!id||String(seed)!==input||key({era,seed},{id,age:18})!==k)return null;
  return {era,seed,id}
 }
 function clean(input){
  if(typeof input!=='string'||input.length>128)fail('行装名称无效。');
  const label=input.normalize('NFKC').trim();
  if(!/^[\p{L}\p{M}\p{N} ·_()#-]{1,32}$/u.test(label))fail('行装名限 1 到 32 个字，可使用文字、数字、空格、间隔号、短横和圆括号。');
  return label
 }
 function validCounts(v,t){return integer(v,3,maxVertices)&&integer(t,1,maxTriangles)}
 const textureSide=n=>n===1024||n===2048;
 const oversized=()=>fail('行装包超过 64 MiB。请降低网格精度或贴图分辨率后重试。');
 function atlasSize(a,triangles,owned){
  if(!a||!textureSide(a.width)||a.height!==a.width||
    !(a.pixels instanceof Uint8Array||a.pixels instanceof Uint8ClampedArray)||
    a.pixels.length!==4*a.width*a.height||!(a.uv instanceof Float32Array)||
    !integer(a.uv.length/2,3,triangles*3)||!(a.indices instanceof Uint32Array)||a.indices.length!==triangles*3||
    !owned&&(!(a.source instanceof Uint32Array)||a.source.length!==a.uv.length/2))
   fail('行装需要 1024 或 2048 像素的方形 RGBA 贴图和完整的 UV 索引。');
  return a.pixels.byteLength+a.indices.byteLength+a.uv.byteLength*1.5
 }
 // Every texture corner must belong to exactly one source vertex. Several
 // wedges at a UV seam may refer to the same source. Reconstructing source
 // here avoids duplicating it in the file or trusting unrelated indices.
 function surface(geometry,a,owned){
  const width=a.width,height=a.height;
  const uv=owned?a.uv:new Float32Array(a.uv),indices=owned?a.indices:new Uint32Array(a.indices);
  const pixels=owned?a.pixels:new Uint8Array(a.pixels);
  const source=new Uint32Array(uv.length/2);source.fill(0xffffffff);
  for(let i=0;i<uv.length;i++)if(!Number.isFinite(uv[i])||uv[i]<0||uv[i]>1)
   fail('贴图坐标超出范围。');
  for(let i=0;i<indices.length;i++){
   const k=indices[i],point=geometry[i];
   if(k>=source.length||source[k]!==0xffffffff&&source[k]!==point||!owned&&a.source[k]!==point)
    fail('贴图与人物网格不匹配。');
   source[k]=point
  }
  if(source.includes(0xffffffff))fail('贴图含未使用的坐标。');
  let visible=false;
  for(let i=3;i<pixels.length;i+=4){
   if(pixels[i])visible=true;
   else if(pixels[i-3]||pixels[i-2]||pixels[i-1])fail('贴图的透明区域包含未清理的颜色。')
  }
  if(!visible)fail('人物贴图为空。');
  return {width,height,pixels,uv,indices,source}
 }
 function memory(m){
  const a=m.atlas;
  return m.positions.byteLength+m.normals.byteLength+m.colors.byteLength+m.indices.byteLength+
   (a?a.uv.byteLength+a.indices.byteLength+a.source.byteLength+a.pixels.byteLength:0)
 }
 function check(input){return canonical(input,false)}
 function canonical(input,owned){
  if(!input||typeof input!=='object')fail('没有可用的模型。');
  const {positions:p,normals:n,colors:c,indices:q}=input;
  if(!(p instanceof Float32Array)||!(n instanceof Float32Array)||
     !(c instanceof Uint8Array||c instanceof Uint8ClampedArray)||!(q instanceof Uint32Array))
   fail('行装需要位置、法线、RGB 顶点色与三角形索引。');
  const vertices=p.length/3,triangles=q.length/3;
  if(!validCounts(vertices,triangles)||p.length!==n.length||p.length!==c.length||
     p.byteLength+n.byteLength+c.byteLength+q.byteLength>maxBytes)
   fail('行装数据不完整，或超出 64 万面、64 MiB 的限制。');
  // Own the buffers. Subarray padding, EXIF data and unrelated metadata
  // are neither copied from the input nor included in an archive.
  if(input.atlas!=null&&p.byteLength+n.byteLength+c.byteLength+q.byteLength+
     atlasSize(input.atlas,triangles,owned)>maxBytes)oversized();
  const positions=owned?p:new Float32Array(p),normals=owned?n:new Float32Array(n);
  const colors=owned?c:new Uint8Array(c),indices=owned?q:new Uint32Array(q);
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  let footX=0,footZ=0,feet=0;
  for(let i=0;i<positions.length;i+=3){
   const x=positions[i],y=positions[i+1],z=positions[i+2];
   if(!Number.isFinite(x+y+z)||abs(x)>1.8||abs(z)>1.8||y<-.15||y>2.28)fail('模型顶点超出可用的人物范围。');
   const length=hypot(normals[i],normals[i+1],normals[i+2]);
   if(!Number.isFinite(length)||length<.0001||length>4)fail('模型法线无效。');
   if(abs(length-1)>.0000005){normals[i]/=length;normals[i+1]/=length;normals[i+2]/=length}
   minX=min(minX,x);maxX=max(maxX,x);minY=min(minY,y);maxY=max(maxY,y);
   minZ=min(minZ,z);maxZ=max(maxZ,z);
   if(y>=.068&&y<.19){footX+=x;footZ+=z;feet++}
  }
  const height=maxY-minY,width=maxX-minX,depth=maxZ-minZ;
  if(height<1.3||height>2.24||abs(minY)>.145||width<.12||width>2.63||depth<.035||depth>1.65)
   fail('请使用脚底接地、正面朝前的完整人物模型。');
  let zero=0;
  for(let i=0;i<indices.length;i+=3){
   const a=3*indices[i],b=3*indices[i+1],d=3*indices[i+2];
   if(a>=positions.length||b>=positions.length||d>=positions.length)fail('行装索引越界。');
   if(a===b||b===d||a===d)fail('模型包含重复的面顶点。');
   const x=positions[b]-positions[a],y=positions[b+1]-positions[a+1],z=positions[b+2]-positions[a+2];
   const s=positions[d]-positions[a],t=positions[d+1]-positions[a+1],u=positions[d+2]-positions[a+2];
   if((y*u-z*t)**2+(z*s-x*u)**2+(x*t-y*s)**2<1e-27)zero++
  }
  if(zero===triangles||zero>max(12,triangles*.01))fail('模型中缺少有效的三角形。');
  const centerX=feet&&abs(footX/feet)<.16?footX/feet:(maxX+minX)*.5;
  const centerZ=feet&&abs(footZ/feet)<.18?footZ/feet:(maxZ+minZ)*.5;
  const model={positions,normals,colors,indices,
   stats:{vertices,triangles,height,width,depth,base:minY,centerX,centerZ}};
  if(input.atlas!=null)model.atlas=surface(indices,input.atlas,owned);
  checked.add(model);return model
 }
 // This checksum detects accidental truncation or bit errors only.
 const table=new Uint32Array(256);
 for(let i=0;i<256;i++){
  let k=i;for(let b=0;b<8;b++)k=(k>>>1)^((k&1)?0xedb88320:0);
  table[i]=k>>>0
 }
 function checksum(bytes){
  let h=0xffffffff;
  for(let i=0;i<bytes.length;i++)if(i<24||i>=28)h=(h>>>8)^table[(h^bytes[i])&255];
  return (h^0xffffffff)>>>0
 }
 // v1 reserved the last eight bytes of the 40-byte header. v2 uses
 // these for atlas side and UV vertex count. Both index streams choose
 // their width independently. Floats and RGBA stay lossless.
 function lengthOf(v,t,n,side=0,wedges=0){
  return header+n+27*v+3*t*(v<=65536?2:4)+
   (side?8*wedges+3*t*(wedges<=65536?2:4)+4*side*side:0)
 }
 function encode(input,label='自定行装'){
  const name=clean(label);return encodeChecked(check(input),name)
 }
 function encodeChecked(model,label){
  const {positions:p,normals:n,colors:c,indices:q,stats:{vertices:v,triangles:t}}=model;
  const a=model.atlas,side=a?.width||0,wedges=a?a.source.length:0;
  const name=new TextEncoder().encode(label),size=lengthOf(v,t,name.length,side,wedges);
  if(size>maxBytes)oversized();
  const data=new ArrayBuffer(size),d=new DataView(data),bytes=new Uint8Array(data);
  d.setUint32(0,magic,true);d.setUint16(4,a?2:1,true);d.setUint16(6,header,true);
  d.setUint32(8,v,true);d.setUint32(12,t,true);d.setUint32(16,name.length,true);
  d.setUint32(20,size,true);d.setUint32(28,v<=65536?2:4,true);
  d.setUint32(32,side,true);d.setUint32(36,wedges,true);
  let offset=header;bytes.set(name,offset);offset+=name.length;
  function floats(values){
   for(let i=0;i<values.length;i++,offset+=4)d.setFloat32(offset,values[i],true)
  }
  function ids(values,count){
   if(count<=65536)for(let i=0;i<values.length;i++,offset+=2)d.setUint16(offset,values[i],true);
   else for(let i=0;i<values.length;i++,offset+=4)d.setUint32(offset,values[i],true)
  }
  floats(p);floats(n);bytes.set(c,offset);offset+=c.length;ids(q,v);
  if(a){floats(a.uv);ids(a.indices,wedges);bytes.set(a.pixels,offset)}
  d.setUint32(24,checksum(bytes),true);return data
 }
 function decode(data){
  const bytes=data instanceof Uint8Array?data:data instanceof ArrayBuffer?new Uint8Array(data):null;
  if(!bytes||bytes.byteLength<header||bytes.byteLength>maxBytes)fail('文件大小不符合行装包要求。');
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const get=i=>d.getUint32(i,true),v=get(8),t=get(12),len=get(16),step=get(28);
  const revision=d.getUint16(4,true),side=get(32),wedges=get(36);
  const supported=revision===1?!side&&!wedges:revision===2&&textureSide(side)&&integer(wedges,3,3*t);
  if(get(0)!==magic||!supported||d.getUint16(6,true)!==header||
     !validCounts(v,t)||!integer(len,1,128)||step!==(v<=65536?2:4)||get(20)!==bytes.length||
     lengthOf(v,t,len,side,wedges)!==bytes.length||get(24)!==checksum(bytes))fail('行装包格式无效或数据已损坏。');
  if(27*v+12*t+(side?12*wedges+12*t+4*side*side:0)>maxBytes)oversized();
  let offset=header;
  let name;
  try{name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(offset,offset+len))}
  catch{fail('行装包名称编码无效。')}
  const label=clean(name);
  offset+=len;
  function floats(count){
   const a=new Float32Array(count);
   for(let i=0;i<count;i++,offset+=4)a[i]=d.getFloat32(offset,true);
   return a
  }
  function ids(count){
   const a=new Uint32Array(3*t);
   if(count<=65536)for(let i=0;i<a.length;i++,offset+=2)a[i]=d.getUint16(offset,true);
   else for(let i=0;i<a.length;i++,offset+=4)a[i]=d.getUint32(offset,true);
   return a
  }
  const positions=floats(3*v),normals=floats(3*v),colors=new Uint8Array(bytes.subarray(offset,offset+3*v));
  offset+=3*v;
  const raw={positions,normals,colors,indices:ids(v)};
  if(side){
   const uv=floats(2*wedges),indices=ids(wedges),pixels=new Uint8Array(bytes.subarray(offset));
   raw.atlas={width:side,height:side,uv,indices,pixels}
  }
  return {label,model:canonical(raw,true)}
 }
 // Cluster the indexed mesh in a warped, bounded grid before the renderer
 // expands it. Finer cells protect the silhouette and face in the head band.
 // Vertex colours and normals are averaged only within the same spatial cell.
 function collapse(model,cell,limit){
  const {positions:p,normals:n,colors:c,indices:q}=model;
  const cap=min(p.length/3,limit*2+512),byCell=new Map(),slot=new Uint32Array(p.length/3);
  const detail=new Float32Array(cap*10),scale=1.74/model.stats.height;
  const base=model.stats.base;let count=0;
  for(let i=0,k=0;i<p.length;i+=3,k++){
   const y=(p[i+1]-base)*scale,above=max(0,y-1.38),dist=1+min(.62,above*2.7);
   const x=floor(((p[i]-model.stats.centerX)*dist+4)/cell),z=floor(((p[i+2]-model.stats.centerZ)*dist+4)/cell),h=floor((y+above*.6)/cell);
   const code=(x*8192+h)*8192+z;
   let group=byCell.get(code);
   if(group===undefined){
    if(count>=cap)return null;
    group=count++;byCell.set(code,group)
   }
   slot[k]=group;
   const j=group*10;
   detail[j]+=p[i];detail[j+1]+=p[i+1];detail[j+2]+=p[i+2];
   detail[j+3]+=n[i];detail[j+4]+=n[i+1];detail[j+5]+=n[i+2];
   detail[j+6]+=c[i];detail[j+7]+=c[i+1];detail[j+8]+=c[i+2];detail[j+9]++
  }
  let low=Infinity,high=-Infinity;
  const pos=new Float32Array(3*count),normals=new Float32Array(3*count),colors=new Uint8Array(3*count);
  for(let i=0,j=0;i<detail.length&&j<pos.length;i+=10,j+=3){
   const weight=1/detail[i+9],length=hypot(detail[i+3],detail[i+4],detail[i+5]);
   for(let a=0;a<3;a++){
    pos[j+a]=detail[i+a]*weight;normals[j+a]=length>.00001?detail[i+3+a]/length:a===2?1:0;
    colors[j+a]=min(255,max(0,round(detail[i+6+a]*weight)))
   }
   low=min(low,pos[j+1]);high=max(high,pos[j+1])
  }
  if(!(high-low>1.15))return null;
  const indices=new Uint32Array(3*limit);
  let m=0;
  for(let i=0;i<q.length;i+=3){
   const a=slot[q[i]],b=slot[q[i+1]],d=slot[q[i+2]];
   if(a===b||b===d||d===a)continue;
   const ia=3*a,ib=3*b,ic=3*d;
   const x=pos[ib]-pos[ia],y=pos[ib+1]-pos[ia+1],z=pos[ib+2]-pos[ia+2];
   const xx=pos[ic]-pos[ia],yy=pos[ic+1]-pos[ia+1],zz=pos[ic+2]-pos[ia+2];
   if((y*zz-z*yy)**2+(z*xx-x*zz)**2+(x*yy-y*xx)**2<1e-21)continue;
   if(m===indices.length)return null;
   indices[m++]=a;indices[m++]=b;indices[m++]=d
  }
  if(m<12)return null;
  // Recover the original contact/height range if a cluster combined the
  // sole with the toe upper. Small offsets would otherwise look airborne.
  for(let j=1;j<pos.length;j+=3)pos[j]=base+(pos[j]-low)*model.stats.height/(high-low);
  const small={positions:pos,normals,colors,indices:indices.slice(0,m),
   stats:{...model.stats,vertices:count,triangles:m/3}};
  checked.add(small);return small
 }
 function lod(input,limit=80000){
  if(!integer(limit,128,maxTriangles))fail('模型面数预算无效。');
  const model=checked.has(input)?input:check(input);
  if(model.stats.triangles<=limit)return model;
  let memo=derived.get(model);
  if(!memo){memo=new Map();derived.set(model,memo)}
  if(memo.has(limit))return memo.get(limit);
  let cell=max(.0017,1.96/sqrt(limit)),mesh=null;
  for(let pass=0;pass<8&&!mesh;pass++,cell*=1.31)mesh=collapse(model,cell,limit);
  if(!mesh){
   // Unstructured or deliberately redundant triangle soups can resist grid
   // clustering. Keep the budget absolute, even on pathological input.
   const q=model.indices,out=new Uint32Array(3*limit);
   for(let t=0;t<limit;t++){
    const i=3*floor(t*model.stats.triangles/limit);
    out[t*3]=q[i];out[t*3+1]=q[i+1];out[t*3+2]=q[i+2]
   }
   mesh={positions:model.positions,normals:model.normals,colors:model.colors,
    indices:out,stats:{...model.stats,triangles:limit}};checked.add(mesh)
  }
  if(memo.size>3)memo.delete(memo.keys().next().value);
  memo.set(limit,mesh);return mesh
 }
 let database=null,opening=null;
 function open(){
  if(database)return Promise.resolve(database);
  if(opening)return opening;
  opening=new Promise((resolve,reject)=>{
   let finished=false,req;
   const failure=()=>{if(!finished){finished=true;reject(Error('浏览器没有开放本地角色库。'))}};
   try{
    if(typeof indexedDB==='undefined'||!indexedDB){failure();return}
    req=indexedDB.open('hundred-years-costumes-v1',1)
   }catch{failure();return}
   req.onupgradeneeded=()=>{
    const db=req.result;
    if(!db.objectStoreNames.contains(manifest))db.createObjectStore(manifest,{keyPath:'key'});
    if(!db.objectStoreNames.contains(payload))db.createObjectStore(payload)
   };
   req.onerror=req.onblocked=failure;
   req.onsuccess=()=>{
    const db=req.result;
    if(finished){db.close();return}
    finished=true;database=db;
    const reset=()=>{if(database===db)database=null};
    db.onversionchange=()=>{db.close();reset()};
    db.onclose=reset;
    resolve(db)
   }
  }).finally(()=>{opening=null});
  return opening
 }
 async function transaction(stores,mode,fn){
  const db=await open();
  return new Promise((resolve,reject)=>{
   let tx,request;
   try{
    tx=db.transaction(stores,mode);
    tx.onabort=()=>reject(tx.error||Error('本地角色库没有完成写入。'));
    tx.oncomplete=()=>resolve(request?.result);
    request=fn(name=>tx.objectStore(name))
   }catch(e){
    if(tx){try{tx.abort()}catch{}}
    reject(e)
   }
  })
 }
 const getRow=k=>transaction([manifest],'readonly',store=>store(manifest).get(k));
 function safeMeta(meta){
  try{
   const who=parseKey(meta?.key);
   if(!who||!validCounts(meta.vertices,meta.triangles)||!integer(meta.bytes,header,maxBytes)||
      typeof meta.revision!=='string'||!/^[a-z0-9-]{1,56}$/.test(meta.revision)||
      !Number.isFinite(meta.height)||meta.height<1.3||meta.height>2.24)return null;
   const textureSize=meta.textureSize??0;
   if(textureSize!==0&&!textureSide(textureSize))return null;
   return {...who,key:meta.key,label:clean(meta.label),height:meta.height,revision:meta.revision,
    bytes:meta.bytes,vertices:meta.vertices,triangles:meta.triangles,textureSize,persistent:true}
  }catch{return null}
 }
 const compact=row=>{
  // Bound the live full meshes separately from the persistent manifest.
  const k=row.key;cache.delete(k);cache.set(k,row);
  let total=0;for(const value of cache.values())total+=memory(value.model);
  while(cache.size>1&&(cache.size>12||total>80*1024*1024)){
   const id=cache.keys().next().value;total-=memory(cache.get(id).model);cache.delete(id)
  }
 };
 let fifo=Promise.resolve();
 function queue(fn){
  const started=fifo.then(fn,fn);
  fifo=started.then(()=>undefined,()=>undefined);return started
 }
 async function refreshIndex(config){
  const prefix=config?scope(config):'';
  if(prefix===null)fail('游戏开局无效。');
  let rows;
  try{rows=await transaction([manifest],'readonly',s=>s(manifest).getAll())}catch{rows=null}
  if(rows){
   const fresh=new Map();
   for(let i=0;i<rows.length;i++){
    const meta=safeMeta(rows[i]);
    if(meta&&meta.key.startsWith(prefix))fresh.set(meta.key,meta)
   }
   for(const [k,meta] of known)if(k.startsWith(prefix)&&meta.persistent&&!fallback.has(k)){
    if(fresh.get(k)?.revision!==meta.revision){cache.delete(k);bad.delete(k)}
    known.delete(k)
   }
   for(const [k,meta] of fresh)if(!fallback.has(k))known.set(k,meta)
  }
  return Array.from(known.values()).filter(m=>m.key.startsWith(prefix)).map(m=>bad.has(m.key)?{...m,damaged:true}:{...m})
 }
 const refresh=config=>queue(()=>refreshIndex(config));
 const list=refresh;
 function has(c,f){if(!known.size)return false;const k=key(c,f);return !!(k&&known.has(k)&&!bad.has(k))}
 function meta(c,f){
  const k=key(c,f),item=known.get(k);
  return item&&!bad.has(k)?{...item}:null
 }
 function lookup(c,f){
  const k=key(c,f);
  if(!k||bad.has(k))return null;
  const row=cache.get(k)||fallback.get(k);
  if(!row)return null;
  if(cache.has(k)){cache.delete(k);cache.set(k,row)}
  return row
 }
 let version=0;
 async function storeModel(k,data,decoded=decode(data)){
  const {label,model}=decoded,who=parseKey(k);
  const stamp=Date.now().toString(36),suffix=(++version).toString(36);
  const revision=stamp+'-'+suffix+'-'+new DataView(data).getUint32(24,true).toString(36);
  const row={key:k,...who,label,revision,bytes:data.byteLength,height:model.stats.height,
   vertices:model.stats.vertices,triangles:model.stats.triangles,textureSize:model.atlas?.width||0,persistent:true};
  // Keep writes to the index and mesh data in one atomic transaction.
  try{
   await transaction([manifest,payload],'readwrite',store=>{
    store(payload).put(data,k);return store(manifest).put(row)
   });
   fallback.delete(k)
  }catch{
   let budget=memory(model);for(const [id,old] of fallback)if(id!==k)budget+=memory(old.model);
   if(budget>144*1024*1024||fallback.size>=256&&!fallback.has(k))fail('临时角色库空间不足，请先导出并移除不用的行装。');
   row.persistent=false;fallback.set(k,{...row,model})
  }
  known.set(k,row);bad.delete(k);
  const result={...row,model};compact(result);return result
 }
 function install(c,f,input,label='自定行装'){
  const k=key(c,f);
  if(!k)return Promise.reject(Error('只能为当前已满 18 岁的普通居民绑定行装。'));
  try{
   const name=clean(label),model=check(input),data=encodeChecked(model,name);
   return queue(()=>storeModel(k,data,{label:name,model}))
  }catch(e){return Promise.reject(e)}
 }
 // An editor can send a finished packet to the game. Copy just those
 // bytes before returning to the caller, then decode once in the queue.
 function installPacket(c,f,packet){
  const k=key(c,f);
  if(!k)return Promise.reject(Error('只能为当前已满 18 岁的普通居民绑定行装。'));
  if(!(packet instanceof ArrayBuffer||packet instanceof Uint8Array)||packet.byteLength<header||packet.byteLength>maxBytes)
   return Promise.reject(Error('文件大小不符合行装包要求。'));
  const data=packet instanceof ArrayBuffer?packet.slice(0):new Uint8Array(packet).buffer;
  return queue(()=>storeModel(k,data))
 }
 async function getModel(k){
  if(!parseKey(k)||bad.has(k))return null;
  if(fallback.has(k))return fallback.get(k);
  const hit=cache.get(k);if(hit)return hit;
  let pair=null;
  try{
   const refs=[];
   await transaction([manifest,payload],'readonly',store=>{
    refs[0]=store(manifest).get(k);refs[1]=store(payload).get(k);return refs[0]
   });
   pair=[safeMeta(refs[0].result),refs[1].result]
  }catch{
   if(known.has(k))bad.add(k);
   return null
  }
  const [meta,data]=pair;
  if(!meta){known.delete(k);return null}
  try{
   if(!(data instanceof ArrayBuffer)||data.byteLength!==meta.bytes)throw Error();
   const {label,model}=decode(data);
   if(model.stats.vertices!==meta.vertices||model.stats.triangles!==meta.triangles||label!==meta.label||
      (model.atlas?.width||0)!==meta.textureSize||abs(model.stats.height-meta.height)>.00001)throw Error();
   const result={...meta,model};known.set(k,meta);compact(result);return result
  }catch{
   bad.add(k);fail('本地行装损坏，人物将保留原装。可以移除后重新导入。')
  }
 }
 const get=k=>queue(()=>getModel(k));
 const waiting=new Map();
 function load(c,f){
  const k=key(c,f);if(!k)return Promise.resolve(null);
  if(waiting.has(k))return waiting.get(k);
  const task=get(k).finally(()=>waiting.delete(k));
  waiting.set(k,task);return task
 }
 function remove(k){
  if(!parseKey(k))return Promise.resolve(false);
  return queue(async()=>{
   const prior=fallback.has(k);
   let old=null;
   try{old=await getRow(k)}catch{if(!prior&&known.get(k)?.persistent)fail('当前无法移除已保存的行装，请稍后重试。')}
   if(old){
    await transaction([manifest,payload],'readwrite',store=>{
     store(payload).delete(k);return store(manifest).delete(k)
    })
   }
   fallback.delete(k);known.delete(k);cache.delete(k);bad.delete(k);return !!old||prior
  })
 }
 async function pack(k){
  const row=await get(k);if(!row)fail('找不到这套行装。');
  return new Blob([encode(row.model,row.label)],{type:'application/octet-stream'})
 }
 function prepare(input,detail){
  // A reduced triangle stream has different corners. Preserve the
  // original topology whenever the close-up uses the texture atlas.
  return lod(input,detail>=2||detail>=1&&input?.atlas?maxTriangles:detail>=1?220000:detail>=.5?80000:18000)
 }
 return Object.freeze({key,has,meta,lookup,load,get,list,refresh,install,installPacket,remove,pack,decode,encode,check,lod,prepare,maxBytes,maxTriangles})
})();

// Convert a standing body to the game's +Z-facing, 1.74 m bind frame.
// The original mesh stays immutable. The regular renderer takes care of
// the actor's position and yaw. Use one dedicated Geometry per costume.
function buildVisitorMesh(g,input,detail=.5){
 const model=NPCCostumes.prepare(input,detail);
 const {positions:p,normals:n,colors:c,indices:q,stats:s}=model;
 const {abs,min,max}=Math,scale=1.74/s.height;
 // A dedicated buffer avoids the unbounded peak of expanding a large
 // indexed mesh into millions of boxed JavaScript Numbers in g.data.
 const packed=typeof g.appendPacked==='function';
 const fresh=packed||Array.isArray(g.data)&&!g.data.length&&!g.bones&&!g.types&&!g.uvs;
 if(!fresh&&!Array.isArray(g.data))throw Error('请为外观模型分配独立的网格。');
 const length=q.length,xyz=fresh?new Float32Array(9*length):g.data;
 const bones=fresh?new Uint8Array(length):g.bones??=Array(g.data.length/9).fill(0);
 const types=fresh?new Uint8Array(length):g.types??=Array(g.data.length/9).fill(0);
 const first=fresh?0:xyz.length/9,atlas=detail>=1?model.atlas:null;
 const tex=atlas?(fresh?new Float32Array(length*2):g.uvs??=Array(first*2).fill(-2)):null;
 // Point-wise labels are stable across shared triangles. Do not break
 // joined hems into a vibrating collection of separately tagged faces.
 for(let i=0,j=first;i<length;i++,j++){
  const k=q[i]*3,b=j*9;
  const x=(p[k]-s.centerX)*scale,y=(p[k+1]-s.base)*scale,z=(p[k+2]-s.centerZ)*scale;
  xyz[b]=x;xyz[b+1]=max(0,y);xyz[b+2]=z;
  xyz[b+3]=n[k];xyz[b+4]=n[k+1];xyz[b+5]=n[k+2];
  xyz[b+6]=c[k]/255;xyz[b+7]=c[k+1]/255;xyz[b+8]=c[k+2]/255;
  const l=x<0?1:2;
  const arm=abs(x)>.153+min(.053,max(0,1.19-y)*.125)&&y>.751&&y<1.492;
  bones[j]=y>1.425&&abs(x)<.177?5:arm?l:y<1.036?l+2:0;
  types[j]=0;
  if(atlas){
   const off=2*atlas.indices[i];
   tex[j*2]=atlas.uv[off];tex[j*2+1]=atlas.uv[off+1]
  }else if(!fresh&&g.uvs)g.uvs.push(-2,-2)
 }
 if(packed)g.appendPacked(xyz,types,bones,tex);
 else if(fresh){g.data=xyz;g.types=types;g.bones=bones;if(tex)g.uvs=tex}
 return {...s,scale:1/scale,bindHeight:1.74,textured:!!atlas,textureSize:atlas?.width||0}
}

// The motion field uses the same bind coordinates on both sides of a seam.
// Imported meshes have no hand-authored skeleton. Bounded spatial weights
// preserve joined outfits while permitting a natural swing and head turn.
const visitorMotionGLSL=`
uniform vec4 visitorPose; // stride phase, walking speed, gesture, head yaw
mat2 villageTurn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void visitorPosition(inout vec3 p,inout vec3 n,float bone,float clock){
 float y=p.y,x=abs(p.x),direction=p.x<0.?-1.:1.;
 float speed=clamp(visitorPose.y,0.,1.36);
 float liftHand=clamp(visitorPose.z,0.,1.);
 float phase=visitorPose.x+(direction<0.?3.14159265:0.);
 float swing=sin(phase),up=max(0.,cos(phase));
 float kneeBend=up*speed*.496;
 float hipBend=-swing*speed*.376;
 float drift=.016*speed*sin(visitorPose.x);
 float inhale=sin(clock*1.72+.22)*.00275;
 float sleeveStart=.153+clamp(1.19-y,0.,.424)*.125;
 float arm=smoothstep(sleeveStart,sleeveStart+.046,x)*smoothstep(.751,.874,y)*(1.-smoothstep(1.29,1.478,y));
 // Head and upper torso share a short collar blend, never a hard slice.
 float head=smoothstep(1.434,1.528,y)*(1.-smoothstep(.127,.177,x));
 float turn=clamp(visitorPose.w,-.75,.75)*head;
 turn+=sin(clock*.963)*.028*head-speed*.071*swing*direction*smoothstep(1.01,1.385,y);
 if(bone>.5&&bone<4.5){
  float legMix=1.-smoothstep(.813,1.036,y);
  float joined=smoothstep(.0,.072,x);
  float leg=legMix*joined*(1.-arm);
  if(leg>.001){
   vec2 hip=vec2(.905,.006),knee=vec2(.48,.012),ankle=vec2(.117,-.009);
   float shin=1.-smoothstep(.39,.566,y);
   float sole=1.-smoothstep(.154,.298,y);
   mat2 kneeTurn=villageTurn(kneeBend*shin);
   mat2 hipTurn=villageTurn(hipBend);
   vec2 stepP=hip+hipTurn*((knee-hip)+kneeTurn*(p.yz-knee));
   vec2 rotated=hip+hipTurn*((knee-hip)+villageTurn(kneeBend)*(ankle-knee));
   // Ankle counter-rotation preserves sole length through both
   // contact and swing. Only the airborne foot leaves the ground.
   float gap=.099*speed*up*up;
   stepP.x+=(ankle.x+gap-rotated.x)*(1.-smoothstep(.16,.566,y));
   stepP=mix(stepP,p.yz+vec2(gap,rotated.y-ankle.y),sole);
   p.yz=mix(p.yz,stepP,leg);
   n.yz=villageTurn((hipBend+kneeBend*shin)*(1.-sole)*leg)*n.yz;
  }
  if(arm>.001){
   float greet=liftHand*(direction>0.?1.:.18);
   float elbow=-.127*speed-.69*greet;
   float shoulder=.31*speed*swing-.65*greet;
   vec2 root=vec2(1.395,-.013),pivot=vec2(1.144,-.016);
   float fore=1.-smoothstep(1.08,1.204,y);
   vec2 moved=root+villageTurn(shoulder)*((pivot-root)+villageTurn(elbow*fore)*(p.yz-pivot));
   p.yz=mix(p.yz,moved,arm);
   n.yz=villageTurn(arm*(shoulder+elbow*fore))*n.yz;
  }
 }
 float dome=smoothstep(.27,.921,y);
 float rib=smoothstep(.948,1.255,y)*(1.-smoothstep(1.405,1.526,y));
 p.x+=drift*dome;
 p.y+=dome*(.019*speed*abs(swing)+inhale*smoothstep(1.14,1.39,y));
 p.z+=inhale*rib*smoothstep(-.019,.081,p.z);
 p.xz=villageTurn(turn)*p.xz;n.xz=villageTurn(turn)*n.xz;
}
`;
