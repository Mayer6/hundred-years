'use strict';
// Graphics-only admission control for resident outfits. The authoritative
// identity and validity checks always belong to the wardrobe. This module
// never changes a resident, a movement decision, the history or its RNG.
const OutfitBudget=(()=>{
 const {min,max,abs,sin,cos,hypot,ceil}=Math,MiB=1048576;
 const duplicate=Object.freeze({duplicate:true});
 const profiles=[
  {actors:4,range:13,near:4.8,bytes:42*MiB,triangles:224000,full:0},
  {actors:7,range:20,near:6.7,bytes:72*MiB,triangles:380000,full:1},
  {actors:10,range:28,near:9.3,bytes:97*MiB,triangles:540000,full:2}
 ];
 const profile=q=>profiles[q<1?0:q>1?2:1];
 function concise(row){
  if(!row)return null;
  const {key,revision,vertices,triangles,textureSize=0,height,bytes}=row;
  return {key,revision,vertices,triangles,textureSize,height,bytes}
 }
 function estimate(meta,lod){
  const side=lod>=1?meta.textureSize||0:0;
  const limit=lod>=1?side?640000:220000:lod>=.5?80000:18000;
  const triangles=min(meta.triangles||limit,limit);
  // XYZ + normal + RGB + material + bone. Texture charts add two floats
  // per expanded vertex. Reserve the whole mip chain before the first draw.
  const bytes=triangles*(side?138:114)+(side?ceil(side*side*16/3):0);
  return {triangles,bytes}
 }
 function create(library,renderer,build){
  const slots=new Map(),active=new Map(),resident=new Map(),failed=new Map(),legacy=new Map();
  const generate=build||(typeof buildVisitorMesh==='function'?buildVisitorMesh:null);
  const meta=typeof library?.meta==='function',lookup=typeof renderer?.lookup==='function';
  const textureCache=new WeakMap();
  let frame=0,scope='',pending=null,granted=null,loads=0,builds=0,hits=0,evictions=0;
  let budget=profile(1),used=0,allocated=0,count=0,requested=0,overrides=0;
  const stats=()=>({frame,selected:count,candidates:requested,ready:overrides,
   bytes:used,triangles:allocated,limits:{...budget},cached:resident.size,
   pending:!!pending,loads,builds,hits,evictions});
  function drop(k){
   // This key space is exclusively assigned to the actor's GPU geometry.
   // No binding to the original CPU model is retained after upload.
   renderer.dropOutfit?.(k);resident.delete(k);evictions++
  }
  function reset(){
   for(const k of resident.keys())drop(k);
   active.clear();slots.clear();failed.clear();legacy.clear();
   pending=granted=null;scope=''
  }
  function request(entry,config){
   if(pending||failed.get(entry.key)>frame)return;
   const token=pending={key:entry.key,scope},actor=entry.f;
   loads++;
   let task;
   try{task=library.load(config,actor)}catch{pending=null;failed.set(entry.key,frame+120);return}
   // Re-read the completed result only on the next graphics frame. A
   // stale world, changed revision or distant actor cannot trigger uploads.
   Promise.resolve(task).then(row=>{
    if(pending!==token||token.scope!==scope)return;
    pending=null;
    if(row&&row.key===token.key){
     granted=row;
     if(!meta)legacy.set(row.key,concise(row))
    }else failed.set(token.key,frame+120)
   },()=>{
    if(pending!==token||token.scope!==scope)return;
    pending=null;failed.set(token.key,frame+120)
   })
  }
  function visible(f,camera,d,portrait,photo){
   if(portrait)return true;
   if(photo&&(d<1.1||camera.showcase&&d<hypot(camera.x-photo.x,camera.z-photo.z)+.48))return false;
   const angle=camera.yaw||0,dx=f.x-camera.x,dz=f.z-camera.z;
   const forward=dx*sin(angle)-dz*cos(angle),side=abs(dx*cos(angle)+dz*sin(angle));
   const projection=max(0,forward*(camera.aspect||1.78)/(camera.focal||1.44));
   return d<2.15||forward> -1.5&&side<projection+2.65
  }
  function begin(config,camera,quality=1,photo=null,folks=[],visitors=[]){
   const next=config.era+'/'+config.seed+'/'+(config.environment||'');
   if(scope!==next){reset();scope=next}
   frame++;slots.clear();budget=profile(quality);
   used=allocated=count=requested=overrides=0;
   if(!library||!renderer?.mesh||!generate)return;
   const candidates=new Map();
   function inspect(f){
    if(!f||!Number.isFinite(f.x)||!Number.isFinite(f.z))return;
    const portrait=f===photo,d=hypot(f.x-camera.x,f.z-camera.z);
    if(!portrait&&photo?.preview&&f.id===photo.id){slots.set(f,duplicate);return}
    if(!portrait&&d>budget.range+2)return;
    if(!library.has(config,f))return;
    const key=library.key(config,f);if(!key)return;
    const prev=candidates.get(key);
    if(prev&&prev.f===f)return;
    if(prev?.portrait||prev&&prev.d<=d&&!portrait){slots.set(f,duplicate);return}
    if(!visible(f,camera,d,portrait,photo))return;
    const prior=active.get(key),warm=prior&&frame-prior.frame<22;
    if(!portrait&&d>budget.range+(warm?1.55:0))return;
    const rank=warm?(prior.lod===1?.70:prior.lod===.5?.34:0):0;
    const score=portrait?-1e6:d-(warm?1.12:0)-rank-(camera.speaker===f.id?.64:0);
    if(prev)slots.set(prev.f,duplicate);
    const m=meta?library.meta(config,f):concise(library.lookup(config,f))||legacy.get(key);
    if(meta&&!m)return;
    candidates.set(key,{f,d,portrait,key,score,prior: warm?prior:null,m})
   }
   if(photo)inspect(photo);
   for(const f of visitors)inspect(f);
   for(const f of folks)inspect(f);
   requested=candidates.size;
   const order=[...candidates.values()].sort((a,b)=>a.score-b.score||(a.key<b.key?-1:1));
   const selected=[];let full=0;
   for(const e of order){
    if(count>=budget.actors)break;
    const {m,prior,d,portrait}=e;
    // A tight close-up always gets the original surface and its atlas.
    // Ordinary views step down rather than evicting a higher-ranked actor.
    const high=d<3.65+(prior?.lod===1?.48:0)&&full<budget.full;
    const near=d<budget.near+(prior?.lod>=.5?.9:0);
    let lod=portrait||high?1:near?.5:.25,cost;
    for(;;){
     cost=estimate(m||{},lod);
     if(portrait||used+cost.bytes<=budget.bytes&&allocated+cost.triangles<=budget.triangles)break;
     if(lod<=.25){lod=0;break}
     lod=lod===1?.5:.25
    }
    if(!lod)continue;
    if(lod===1)full++;
    const id=m?'actor:outfit:'+e.key+':'+m.revision+':'+lod:null;
    const selection={...e,id,lod,cost};
    selected.push(selection);count++;used+=cost.bytes;allocated+=cost.triangles;
    active.set(e.key,{frame,lod,id,revision:m?.revision})
   }
   // Protect the exact draw list. A portrait may occupy the whole budget
   // by itself. Expired or replaced GPU resources can be reclaimed now,
   // before issuing the next large allocation, never during a draw.
   const keep=new Set(selected.map(e=>e.id));
   let retained=used;
   const idle=[];
   for(const [k,item] of resident){
    if(keep.has(k))continue;
    const candidate=candidates.get(item.key);
    if(candidate?.m&&candidate.m.revision!==item.revision||frame-item.frame>36){drop(k);continue}
    retained+=item.bytes;idle.push(item)
   }
   idle.sort((a,b)=>a.frame-b.frame);
   for(const old of idle){if(retained<=budget.bytes)break;drop(old.id);retained-=old.bytes}
   // During an upgrade keep a cheaper, already uploaded version visible.
   // Never borrow a different generation's mesh, nor a previous revision.
   const find=id=>lookup?renderer.lookup(id):resident.get(id)?.handle;
   function bridge(entry){
    if(entry.portrait||!entry.m)return;
    for(const lod of [.5,.25]){
     if(lod>=entry.lod)continue;
     const id='actor:outfit:'+entry.key+':'+entry.m.revision+':'+lod;
     const record=resident.get(id);if(!record)continue;
     const gpu=find(id);if(!gpu)continue;
     record.frame=frame;
     slots.set(entry.f,{mesh:gpu,costume:entry.m,lod,wardrobe:null});overrides++;return
    }
   }
   let want=null,created=0;
   for(const entry of selected){
    const {f,key,m,lod,id,cost,portrait}=entry;
    if(failed.get(key)>frame)continue;
    let gpu=id?find(id):null;
    let wardrobe=lod===1&&m?.textureSize?gpu?.outfit?true:gpu?textureCache.get(gpu):null:null;
    const ready=gpu&&(!(lod===1&&m?.textureSize)||wardrobe);
    let costume=m;
    if(ready){
     hits++;if(gpu.outfit)textureCache.delete(gpu)
    }else{
     // Keep only one background packet and at most one new expanded
     // mesh per frame. The CPU library already serialises its IndexedDB IO.
     if(created>=1&&!portrait){bridge(entry);continue}
     const row=granted?.key===key?granted:library.lookup(config,f);
     if(!row||m&&row.revision!==m.revision){
      if(!want)want=entry;
      bridge(entry);
      continue
     }
     costume=concise(row);
     if(!meta)legacy.set(key,costume);
     const name=id||'actor:outfit:'+key+':'+row.revision+':'+lod;
     try{
      if(!gpu){
       gpu=renderer.mesh(name,g=>generate(g,row.model,lod));
       if(!gpu)continue;
       created++;builds++
      }
      if(lod===1&&row.model.atlas){
       wardrobe=gpu.outfit?true:row.model.atlas;
       if(!gpu.outfit)textureCache.set(gpu,wardrobe)
      }
     }catch{failed.set(key,frame+120);continue}
     entry.id=name
    }
    resident.set(entry.id,{frame,key,id:entry.id,revision:costume.revision,bytes:cost.bytes,handle:lookup?null:gpu});
    slots.set(f,{mesh:gpu,costume,lod,wardrobe});overrides++
   }
   granted=null;
   if(want&&!pending)request(want,config);
   if((frame&31)===0){
    for(const [k,e] of active)if(frame-e.frame>=22)active.delete(k);
    for(const [k,until] of failed)if(frame>=until)failed.delete(k);
    for(const k of legacy.keys())if(!active.has(k))legacy.delete(k)
   }
  }
  return Object.freeze({begin,get:f=>slots.get(f)||null,stats,reset})
 }
 return Object.freeze({create})
})();

