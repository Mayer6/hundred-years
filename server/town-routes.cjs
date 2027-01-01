'use strict';
// v1 local schedule contracts. Routes are deterministic planned trajectories,
// not factual historic biographies. No offline cast, no client supplied position.
const STEP=1,BOUND=48,SIDE=97,MAX_ROUTES=16;
const jobs=new Map([['织工','织坊'],['商贩','东市布棚'],['陶工','东市布棚'],['木匠','东市布棚'],['铁匠','东市布棚'],['船家','河埠'],['农人','试验田'],['牧人','试验田'],['卫士','北门'],['书吏','讲堂'],['先生','讲堂']]);
const id=(x,z)=>(x+BOUND)*SIDE+z+BOUND;
const point=k=>({x:Math.floor(k/SIDE)-BOUND,z:k%SIDE-BOUND});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function plan(level,positions,people,allowed,spawn,appointments=null){
 const fixed=new Set(positions.map(p=>id(p.x,p.z))),reserved=new Set(),cache=new Map(),paths=new Map();
 const walkable=(x,z,start)=>{
  if(x< -BOUND||x>BOUND||z< -BOUND||z>BOUND)return false;
  const k=id(x,z);if(k!==start&&(fixed.has(k)||reserved.has(k)))return false;
  if(distance({x,z},spawn)<1.4)return false;
  if(!cache.has(k))cache.set(k,allowed(level,x,z));
  return cache.get(k)
 };
 const groups=new Map();
 if(!appointments)for(let slot=0;slot<positions.length;slot++){
  const p=people[slot],siteName=jobs.get(p.job),site=level.sites.find(s=>s.name===siteName);
  if(p.age<18||!site)continue;const home=positions[slot],d=distance(home,site);if(d<6||d>30)continue;
  if(!groups.has(siteName))groups.set(siteName,[]);groups.get(siteName).push({slot,home,site,dist:d});
 }
 for(const list of groups.values())list.sort((a,b)=>a.dist-b.dist||a.slot-b.slot);
 const attempt=({slot,home,site})=>{
  const start=id(home.x,home.z),queue=[start],parent=new Map([[start,-1]]),steps=new Map([[start,0]]);let target=null;
  for(let i=0;i<queue.length&&i<3000;i++){
   const k=queue[i],p=point(k),n=steps.get(k);
   if(n>=6&&distance(p,site)<=4&&distance(p,home)>=5){target=k;break}
   if(n>=42)continue;
   // deterministic 4-neighbor routing; fractional samples avoid thin walls
   const dirs=[[1,0],[-1,0],[0,1],[0,-1]].sort((a,b)=>distance({x:p.x+a[0],z:p.z+a[1]},site)-distance({x:p.x+b[0],z:p.z+b[1]},site));
   for(const [dx,dz] of dirs){const x=p.x+dx,z=p.z+dz,next=id(x,z);
    if(parent.has(next)||!walkable(x,z,start)||![.25,.5,.75].every(t=>allowed(level,p.x+t*dx,p.z+t*dz)))continue;
    parent.set(next,k);steps.set(next,n+1);queue.push(next)}
  }
  if(target===null)return;
  const route=[];for(let k=target;k!==-1;k=parent.get(k))route.push(point(k));route.reverse();
  // Reserve complete route segments. Parallel independently scheduled
  // paths cannot cross each other or any other resident's rest position.
  for(const p of route)reserved.add(id(p.x,p.z));
  paths.set(slot,{slot,destination:site.name,length:route.length-1,route});
 };
 // V2: the original allocation belongs to the person, not the slot.
 // Keep appointment order so unrelated arrivals cannot evict an incumbent.
 // Replan only the journey, never silently move an incumbent to another job.
 if(appointments){
  const currentById=new Map(people.map((p,slot)=>[p.personId,{p,slot}]));
  for(const a of appointments){
   const current=currentById.get(a.personId);
   if(!current||current.p.age<18||current.p.job!==a.job)continue;
   const {slot}=current,home=positions[slot],site=level.sites.find(s=>s.name===a.destination);
   if(site)attempt({slot,home,site});
   if(!paths.has(slot))paths.set(slot,{slot,destination:a.destination,blocked:true,reason:site?'route-obstructed':'workplace-unavailable'});
  }
  return paths;
 }
 let rounds=0;while(paths.size<MAX_ROUTES&&rounds<16&&[...groups.values()].some(a=>a.length)){
  for(const batch of groups.values()){if(paths.size>=MAX_ROUTES)break;if(batch.length)attempt(batch.shift())}rounds++
 }
 return paths
}
function assign(paths,people){
 return [...paths.values()].map(p=>Object.freeze({personId:people[p.slot].personId,job:people[p.slot].job,destination:p.destination}));
}
function position(path,home,person,hour,weather){
 const idle={...home,facing:(person.seed%6283)/1000,schedule:{phase:'stationary',moving:false}};
 if(!path)return idle;
 if(person.age<18)return idle; // route slot is not inherited by a child
 if(path.blocked){
  const s=Math.round(hour*3600),depart=7*3600+45*60+(person.seed%120)+(weather.sky==='rain'?180:0),leave=17*3600+10*60+(person.seed%180);
  return {...idle,schedule:{phase:s>=depart&&s<leave?'blocked':'home',moving:false,destination:path.destination,reason:path.reason,departSecond:depart,returnSecond:leave}};
 }
 const s=Math.round(hour*3600),speed=weather.sky==='rain'?1:1.25,travel=path.length/speed,depart=7*3600+45*60+(person.seed%120)+(weather.sky==='rain'?180:0),leave=17*3600+10*60+(person.seed%180);
 let pos=0,phase='home',moving=false,reverse=false;
 if(s>=depart&&s<depart+travel){pos=(s-depart)*speed;phase='outbound';moving=true}
 else if(s>=depart+travel&&s<leave){pos=path.length;phase='work'}
 else if(s>=leave&&s<leave+travel){pos=path.length-(s-leave)*speed;phase='return';moving=true;reverse=true}
 const j=Math.max(0,Math.min(path.route.length-2,Math.floor(pos))),f=pos-j,a=path.route[j],b=path.route[j+1],sign=reverse?-1:1;
 const facing=moving?Math.atan2((b.x-a.x)*sign,(b.z-a.z)*sign):idle.facing;
 return {x:+(a.x+(b.x-a.x)*f).toFixed(4),z:+(a.z+(b.z-a.z)*f).toFixed(4),facing,
  schedule:{phase,moving,destination:path.destination,speedMps:speed,routeMeters:path.length,departSecond:depart,returnSecond:leave,progressMeters:+pos.toFixed(4)}}
}
module.exports={plan,assign,position,MAX_ROUTES,STEP};
