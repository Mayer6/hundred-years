'use strict';
// Reuse the actual existing game geometry planner rather than inventing
// an independent map. CPU-only metadata factory never builds GPU buffers.
const Routes=require('./town-routes.cjs');
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const sources=['core/math','core/traveler-profile','graphics/packed-geometry','characters/cropped-hair','characters/natural-head','graphics/portrait-film','characters/traveler-body','characters/traveler-gear','characters/traveler-head','graphics/real-materials','graphics/traveler-materials','graphics/character-stage','ui/traveler-view','scenes/avenue-life','scenes/capital-dressing','scenes/market-lanes','core/history','core/counsel','core/chronicle','core/court','core/population','core/contact-world','core/society','ui/geography','ui/population','ui/world-panel','scenes/changan','scenes/wards','scenes/monuments','scenes/quarter','ui/city','core/simulation','core/resident-data','core/branch-state','ui/cover','ui/journeys','audio/resident-voice','ui/neighbors','ui/inquiry','ui/portrait-view','audio/breathe','graphics/geometry','graphics/atmosphere','graphics/textures','graphics/illustration','graphics/materials','graphics/surfaces','graphics/optics','graphics/rain','graphics/foot-contact','graphics/crowd-stream','graphics/portraits','graphics/renderer',
  'characters/body','characters/crowd','characters/traits','characters/coiffure','characters/armour','characters/generations','characters/recollections','characters/carry-props','characters/neighborhood-conversation','characters/facial-rig','characters/world-model','characters/residents','characters/lost-property','characters/traffic','characters/pursuit','scenes/carriage','scenes/parcel','scenes/pouch','characters/humans','characters/attire','characters/portrait','characters/dialogue',
  'scenes/architecture','scenes/horizon','scenes/landmarks','scenes/foliage','scenes/town','scenes/market',
  'scenes/farm','scenes/rooms','scenes/wilderness','scenes/harbor','scenes/world'];
const loaded=['rooms','harbor','forest','market','portrait','farm','wards','monuments','quarter','dressed','lanes','avenue','capital','townMap','props','carriage','parcel','pouch'];
const code=sources.map(s=>fs.readFileSync(path.join(__dirname,'../src',s+'.js'),'utf8')).join('\n');
const factory=Function(code+`\nconst sceneSet=new Set(${JSON.stringify(loaded)}),Stream={loaded:key=>sceneSet.has(key),request:key=>sceneSet.has(key),nearby:()=>[]};return {world,Sim};`)();
const stub={mesh(key){return {key,count:0}}};
const cache=new WeakMap(),baselineCache=new Map(),appointmentCache=new Map();
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const bound=48,spawn={x:0,z:13.5,y:1.6,yaw:0,pitch:0,focal:1.44,aspect:1.5};
function allowed(level,x,z){return Math.abs(x)<=bound&&Math.abs(z)<=bound&&!level.river(x,z)&&!level.collides(x,z,0)}
function shuffle(list,seed){let a=seed>>>0;for(let i=list.length-1;i>0;i--){a=(Math.imul(a,1664525)+1013904223)>>>0;const j=a%(i+1);[list[i],list[j]]=[list[j],list[i]]}return list}
function layout(r){
 const key=r.s.day+':'+r.ops.length;
 const old=cache.get(r);if(old?.key===key)return old;
 const viewState=structuredClone(r.s),events=structuredClone(r.ops),level=factory.world(stub,viewState,events);
 if(!level.city||!allowed(level,spawn.x,spawn.z))throw Error('Town plan unavailable');
 // Stable, non-overlapping places per current slot. Candidate numbering
 // is not affected by a scene page or camera position. Region zero only.
 const pool=level=>{const out=[];for(let x=-46;x<=46;x+=2.0)for(let z=-46;z<=46;z+=2.0)if(allowed(level,x,z)&&Math.hypot(x-spawn.x,z-spawn.z)>=1.2)out.push({x,z});return out};
 const baselineKey=digest(r.s.config);let base=baselineCache.get(baselineKey);
 if(!base){
  const initial=factory.Sim.create(r.s.config),baseLevel=factory.world(stub,initial);
  base=shuffle(pool(baseLevel),r.s.config.seed).slice(0,1000);if(base.length<1000)throw Error('Initial town plan lacks safe positions');
  baselineCache.set(baselineKey,base);if(baselineCache.size>8)baselineCache.delete(baselineCache.keys().next().value)
 }
 // Retain every still-valid initial position. If an upgrade obstructs a
 // slot, relocate only that slot to a free deterministic position; no
 // dependence on a previously viewed page or cached runtime history.
 const shuffled=base.map(p=>allowed(level,p.x,p.z)?p:null),used=new Set(shuffled.filter(Boolean).map(p=>p.x+'/'+p.z));
 const spare=shuffle(pool(level),r.s.config.seed).filter(p=>!used.has(p.x+'/'+p.z));
 for(let i=0;i<shuffled.length;i++)if(!shuffled[i]){const p=spare.pop();if(!p)throw Error('Town plan lacks safe positions');shuffled[i]=p}
 const metadata={wallCount:level.walls.length,items:level.items.length,sites:level.sites,hash:digest({walls:level.walls,sites:level.sites}),region:0,bound,source:'现有长安城市布局与同一个碰撞/遮挡程序；历史地图是项目已有推定，不是全部遗址实测。'};
 const positions=shuffled.slice(0,1000),scheduleVersion=r.s.config.townScheduleVersion??0;
 const people=scheduleVersion===1||scheduleVersion===2?positions.map((_,i)=>r.society.person(i)):null;
 let appointments=null;
 if(scheduleVersion===2){
  appointments=appointmentCache.get(baselineKey);
  if(!appointments){
   // The creation contract is immutable, reproducible from the stored seed,
   // and independent of the current roster, camera, date, or load order.
   const initial=require('./model.cjs').runtime(r.s.config);
   try{
    const initialLevel=factory.world(stub,structuredClone(initial.s));
    const initialPeople=base.map((_,i)=>initial.society.person(i));
    appointments=Object.freeze(Routes.assign(Routes.plan(initialLevel,base,initialPeople,allowed,spawn),initialPeople));
    appointmentCache.set(baselineKey,appointments);if(appointmentCache.size>8)appointmentCache.delete(appointmentCache.keys().next().value);
   }finally{initial.society.dispose()}
  }
 }
 const paths=people?Routes.plan(level,positions,people,allowed,spawn,appointments):new Map();
 const blocked=[...paths.values()].filter(p=>p.blocked).length;
 const scheduleMetadata=scheduleVersion===2?{scheduleVersion,plannedRoutes:paths.size-blocked,appointments:appointments.length,blockedRoutes:blocked,inactiveAppointments:appointments.length-paths.size}:scheduleVersion===1?{scheduleVersion,plannedRoutes:paths.size}:{};
 const val={key,level,viewState,positions,metadata:{...metadata,...scheduleMetadata},events,paths,people,appointments};cache.set(r,val);return val
}
function actors(r,pose,M){
 const l=layout(r),{level,positions}=l,result=[],weather=M.Chronicle.weather(r.s.config,r.s.day,6,0);
 for(let slot=0;slot<positions.length;slot++){
  const p=l.people?.[slot]??r.society.person(slot),at=Routes.position(l.paths.get(slot),positions[slot],p,r.hour,weather);if(Math.hypot(at.x-pose.x,at.z-pose.z)>30)continue;
  const genome=M.ContactWorld.genome(p.seed,p.personId,p.female),appearance=M.ContactWorld.shape(genome,p.age);
  result.push({id:p.personId,slot:p.id,name:p.name,region:0,household:p.household,age:p.age,job:p.job,activity:p.activity,visualSeed:p.seed,facing:at.facing,
   x:at.x,z:at.z,...(l.metadata.scheduleVersion?{schedule:at.schedule}:{}),traits:{height:appearance.heightCm/100},appearance,genome});
 }
 return result
}
function scene(r,pose,M){
 const l=layout(r),weather=M.Chronicle.weather(r.s.config,r.s.day,r.hour,0);
 const list=actors(r,pose,M),level=l.level,visibleIds=list.filter(a=>M.ContactWorld.visible(pose,a,(x,y)=>level.canSee(x,{...y,kind:'resident'}),{night:r.hour<6||r.hour>=19,rain:weather.sky==='rain'})).map(a=>a.id);
 return {revisionSource:'server',day:r.s.day,hour:r.hour,region:0,offset:0,weather,era:M.EraWorld.describe(r.s.config,r.s.day),
  terrain:{type:'authoritative-town',historicalMap:false,...l.metadata},player:pose,nearbyCount:list.length,actors:list.filter(a=>visibleIds.includes(a.id)),visibleIds}
}
function visible(r,pose,M){const f=scene(r,pose,M),ids=new Set(f.visibleIds);return f.actors.filter(a=>ids.has(a.id))}
function currentPositions(r,M){const l=layout(r);if(!l.metadata.scheduleVersion)return l.positions;const w=M.Chronicle.weather(r.s.config,r.s.day,6,0);return l.positions.map((p,i)=>Routes.position(l.paths.get(i),p,l.people[i],r.hour,w))}
function move(r,pose,command,M){
 const {dx,dz,yaw,pitch,aspect}=command;
 const math=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 if(!math(dx,-1.8,1.8)||!math(dz,-1.8,1.8)||Math.hypot(dx,dz)>1.8+1e-6||!math(yaw,-Math.PI*4,Math.PI*4)||!math(pitch,-1.55,1.55)||!math(aspect,.3,3))throw Object.assign(Error('移动或视角超出范围'),{status:400});
 const {level:l}=layout(r),positions=currentPositions(r,M??require('./model.cjs')),n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12)),next={...pose,yaw,pitch,aspect},hits=[];
 for(let i=1;i<=n;i++){
  const target={x:pose.x+dx*i/n,z:pose.z+dz*i/n};
  if(!allowed(l,target.x,target.z)||positions.some(p=>Math.hypot(target.x-p.x,target.z-p.z)<.62&&Math.hypot(target.x-p.x,target.z-p.z)<Math.hypot(pose.x-p.x,pose.z-p.z))){hits.push(target);break}
  next.x=target.x;next.z=target.z
 }
 return {next,blocked:hits.length>0,distance:Math.hypot(next.x-pose.x,next.z-pose.z)}
}
function storyAccess(r,p){
 const {level,metadata}=layout(r),near=name=>metadata.sites.some(t=>t.name===name&&Math.hypot(t.x-p.x,t.z-p.z)<=3.8&&level.canSee(p,t));
 return {well:near('坊井'),hall:near('讲堂')};
}
function relaxAccess(r,p){
 const {level,metadata}=layout(r);const groups={fish:metadata.sites.filter(t=>t.name==='河埠'),garden:metadata.sites.filter(t=>t.type==='farm')};
 const out={};for(const [key,sites] of Object.entries(groups)){
  out[key]=sites.some(t=>Math.hypot(t.x-p.x,t.z-p.z)<=3.8&&level.canSee(p,t));
 }
 return out;
}
function renderState(r){const l=layout(r);return {state:l.viewState,events:l.events,geometry:l.metadata,loaded};}
module.exports={spawn,layout,scene,visible,move,renderState,loaded,currentPositions,actors,relaxAccess,storyAccess};
