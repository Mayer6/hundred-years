'use strict';
// Local player appearance library. Each explicit import gets an independent
// random asset key. A world refers only to that key. The model, its label
// and the optional baked atlas stay in this browser. No NPC binding or
// player identity enters this database or an exported appearance packet.
const LocalAvatar=(()=>{
 const library='hundred-years-local-avatars-v1',manifest='manifest',payload='geometry';
 const transient=new Map(),catalog=new Map(),cache=new Map(),damaged=new Map();
 const valid=id=>typeof id==='string'&&id.length===37&&/^look-[a-f0-9]{32}$/.test(id);
 const integer=(n,low,high)=>Number.isSafeInteger(n)&&n>=low&&n<=high;
 const conflict=()=>Error('本机已经有这套造型。请先核对原有外观。');
 const corrupt=()=>Error('本机造型包损坏。请移除后重新关联原造型包。');
 const missing=()=>Error('本机没有这套造型。请重新关联对应的 .hylook 文件。');
 const busy=()=>Error('正在处理较大的造型包，请等当前导入结束后再试。');
 let inFlightBytes=0;
 function random(size){
  const a=new Uint8Array(size);
  try{crypto.getRandomValues(a)}catch{throw Error('当前环境无法生成本地造型编号。')}
  let s='';for(const v of a)s+=v.toString(16).padStart(2,'0');return s
 }
 function capture(input){
  if(!(input instanceof ArrayBuffer||input instanceof Uint8Array)||input.byteLength<40||input.byteLength>NPCCostumes.maxBytes)
   throw Error('请选择有效的 .hylook 造型包，文件不得超过 64 MiB。');
  if(inFlightBytes+input.byteLength>144*1048576)throw busy();
  // Own the bytes before entering any asynchronous work. Never retain a
  // caller's backing store, its unused prefix/suffix or a File object.
  const data=input instanceof ArrayBuffer?input.slice(0):new Uint8Array(input).buffer;
  inFlightBytes+=data.byteLength;return data
 }
 function safe(m){
  if(!m||!valid(m.id)||typeof m.label!=='string'||m.label.length>128||
    m.label.trim()!==m.label||m.label.normalize('NFKC')!==m.label||
    !/^[\p{L}\p{M}\p{N} ·_()#-]{1,32}$/u.test(m.label)||
    typeof m.revision!=='string'||!/^[a-f0-9]{24}$/.test(m.revision)||
    !integer(m.bytes,40,NPCCostumes.maxBytes)||!integer(m.vertices,3,3*NPCCostumes.maxTriangles)||
    !integer(m.triangles,1,NPCCostumes.maxTriangles)||![0,1024,2048].includes(m.textureSize)||
    !Number.isFinite(m.height)||m.height<1.3||m.height>2.24)return null;
  const {id,label,height,textureSize,vertices,triangles,bytes,revision}=m;
  return {id,label,height,textureSize,vertices,triangles,bytes,revision,persistent:true}
 }
 function metadata(id,parsed,bytes,revision){
  const {model,label}=parsed,{height,vertices,triangles}=model.stats;
  return {id,label,height,vertices,triangles,bytes,revision,textureSize:model.atlas?.width||0,persistent:true}
 }
 // Bound retained geometry by actual typed data, not file size. The binary
 // packet may use narrower indices and omit a reconstructable UV map.
 function usage(row){
  const m=row.model,a=m.atlas;
  return m.positions.byteLength+m.normals.byteLength+m.colors.byteLength+m.indices.byteLength+
    (a?a.source.byteLength+a.uv.byteLength+a.indices.byteLength+a.pixels.byteLength:0)
 }
 function forget(id){cache.delete(id);catalog.delete(id);damaged.delete(id)}
 function remember(meta,model){
  const row=Object.freeze({...meta,model});
  forget(meta.id);catalog.set(meta.id,meta);
  if(!meta.persistent){transient.set(meta.id,row);return row}
  cache.set(meta.id,row);
  let bytes=0;for(const r of cache.values())bytes+=usage(r);
  while(cache.size>1&&(cache.size>5||bytes>96*1048576)){
   const first=cache.keys().next().value;bytes-=usage(cache.get(first));cache.delete(first)
  }
  return row
 }
 function lookup(id){
  if(!valid(id)||damaged.has(id))return null;
  const hit=transient.get(id)||cache.get(id);
  if(hit?.persistent){cache.delete(id);cache.set(id,hit)}
  return hit||null
 }
 let db=null,pending=null;
 function open(){
  if(db)return Promise.resolve(db);
  if(pending)return pending;
  pending=new Promise((resolve,reject)=>{
   let done=false,request;
   const denied=()=>{if(!done){done=true;reject(Error('浏览器没有开放本地造型库。'))}};
   try{request=indexedDB.open(library,1)}catch{denied();return}
   request.onupgradeneeded=()=>{
    const store=request.result;
    if(!store.objectStoreNames.contains(manifest))store.createObjectStore(manifest,{keyPath:'id'});
    if(!store.objectStoreNames.contains(payload))store.createObjectStore(payload)
   };
   request.onerror=request.onblocked=denied;
   request.onsuccess=()=>{
    const candidate=request.result;
    if(done){candidate.close();return}
    db=candidate;done=true;
    const release=()=>{if(db===candidate)db=null};
    candidate.onclose=release;
    candidate.onversionchange=()=>{candidate.close();release()};
    resolve(candidate)
   }
  }).finally(()=>{pending=null});
  return pending
 }
 async function transaction(names,mode,fn){
  const connection=await open();
  return new Promise((resolve,reject)=>{
   let tx,requests,duplicate=false;
   try{
    tx=connection.transaction(names,mode);
    tx.onabort=()=>reject(duplicate?Object.assign(conflict(),{name:'ConstraintError'}):tx.error||Error('本地造型库操作未完成。'));
    tx.oncomplete=()=>resolve(requests.map(req=>req.result));
    requests=fn(name=>tx.objectStore(name));
    for(const req of requests)req.onerror=()=>{if(req.error?.name==='ConstraintError')duplicate=true}
   }catch(error){
    try{tx?.abort()}catch{}
    reject(error)
   }
  })
 }
 const read=id=>transaction([manifest],'readonly',s=>[s(manifest).get(id)]).then(([row])=>row);
 let series=Promise.resolve();
 function serial(fn){
  const result=series.then(fn,fn);series=result.then(()=>{},()=>{});return result
 }
 async function insert(id,data,parsed,sessionOnly){
  if(transient.has(id))throw conflict();
  const meta=metadata(id,parsed,data.byteLength,random(12));
  if(sessionOnly){
   const old=await read(id).catch(()=>catalog.get(id));
   if(old)throw conflict()
  }else{
   try{
    // add(), never put(): a second tab cannot overwrite an existing ID.
    await transaction([manifest,payload],'readwrite',s=>[s(manifest).add(meta),s(payload).add(data,id)]);
    return remember(meta,parsed.model)
   }catch(error){
    if(error?.name==='ConstraintError')throw conflict();
    const old=await read(id).catch(()=>catalog.get(id));
    if(old)throw conflict()
   }
  }
  meta.persistent=false;
  let cost=usage({model:parsed.model});
  for(const row of transient.values())cost+=usage(row);
  if(transient.size>=128||cost>144*1048576)throw Error('本页临时造型库空间不足，请先导出并移除不用的造型。');
  return remember(meta,parsed.model)
 }
 function link(id,buffer,sessionOnly){
  try{
   const data=capture(buffer);
   return serial(()=>{
    const decoded=NPCCostumes.decode(data);
    return insert(id??('look-'+random(16)),data,decoded,sessionOnly)
   }).finally(()=>{inFlightBytes-=data.byteLength})
  }catch(error){return Promise.reject(error)}
 }
 const save=buffer=>link(null,buffer,false);
 function restore(id,buffer,sessionOnly){
  if(!valid(id))return Promise.reject(Error('无效的本地造型编号。'));
  return link(id,buffer,sessionOnly)
 }
 // Both require explicit file selection. A temporary association is only
 // visible in this page. Rebinding never changes a game or save object.
 const rebind=(id,buffer)=>restore(id,buffer,false);
 const temporary=(id,buffer)=>restore(id,buffer,true);
 async function fetchRow(id){
  if(!valid(id))return null;
  if(transient.has(id))return transient.get(id);
  const hit=lookup(id);
  let raw,data;
  try{
   if(hit){
    raw=await read(id);
    const meta=safe(raw);
    if(meta?.id===id&&meta.revision===hit.revision&&meta.bytes===hit.bytes&&meta.height===hit.height&&
       meta.label===hit.label&&meta.vertices===hit.vertices&&meta.triangles===hit.triangles&&meta.textureSize===hit.textureSize)return hit
   }
   [raw,data]=await transaction([manifest,payload],'readonly',s=>[s(manifest).get(id),s(payload).get(id)])
  }catch{return hit}
  if(!raw&&!data){forget(id);return null}
  const meta=safe(raw);
  try{
   if(!meta||meta.id!==id||!(data instanceof ArrayBuffer)||meta.bytes!==data.byteLength)throw corrupt();
   const decoded=NPCCostumes.decode(data),expected=metadata(id,decoded,data.byteLength,meta.revision);
   for(const k of Object.keys(expected))if(expected[k]!==meta[k])throw corrupt();
   return remember(meta,decoded.model)
  }catch{
   forget(id);if(meta)catalog.set(id,meta);damaged.set(id,meta?.revision||'');throw corrupt()
  }
 }
 const get=id=>serial(()=>fetchRow(id));
 function list(){
  return serial(async()=>{
   let values;
   try{[values]=await transaction([manifest],'readonly',s=>[s(manifest).getAll()])}catch{}
   if(values){
    const refreshed=new Map();
    for(const value of values){
     const meta=safe(value);
     if(meta&&!transient.has(meta.id))refreshed.set(meta.id,meta);
     // A corrupted display field must never enter the DOM. Keep a safe
     // placeholder so the user can remove and rebind a damaged entry.
     else if(valid(value?.id)&&!transient.has(value.id)){
      const stub={id:value.id,label:'损坏的造型',height:0,textureSize:0,vertices:0,
        triangles:0,bytes:0,revision:'',persistent:true,damaged:true};
      refreshed.set(stub.id,stub)
     }
    }
    for(const [id,meta] of catalog)if(meta.persistent&&refreshed.get(id)?.revision!==meta.revision)forget(id);
    for(const [id,meta] of refreshed){
     if(meta.damaged)damaged.set(id,'');
     else if(damaged.has(id)&&damaged.get(id)!==meta.revision)damaged.delete(id);
     catalog.set(id,meta)
    }
   }
   return [...catalog.values()].map(m=>damaged.has(m.id)?{...m,damaged:true}:{...m})
  })
 }
 function remove(id){
  if(!valid(id))return Promise.resolve(false);
  return serial(async()=>{
   if(transient.has(id)){transient.delete(id);forget(id);return true}
   let raw;
   try{raw=await read(id)}
   catch{
    if(catalog.has(id)||damaged.has(id))throw Error('当前无法移除已保存的造型，请稍后重试。');
    return false
   }
   if(!raw&&!damaged.has(id)){forget(id);return false}
   await transaction([manifest,payload],'readwrite',s=>[s(payload).delete(id),s(manifest).delete(id)]);
   forget(id);return true
  })
 }
 async function exportFile(id){
  const row=await get(id);if(!row)throw missing();
  return new Blob([NPCCostumes.encode(row.model,row.label)],{type:'application/octet-stream'})
 }
 return Object.freeze({valid,save,rebind,temporary,get,lookup,list,remove,exportFile})
})();
