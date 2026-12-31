'use strict';
// A local, interpretable dynamics model. All time values below are scene
// seconds. Measurements are sampled by the actor, not by the optimizer.
// It cannot inspect a route, player keys, the traffic simulation or a save.
const StreetModel=(()=>{
 const {abs,min,max,exp}=Math;
 const clamp=(x,a,b)=>max(a,min(b,x));
 const valid=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
 function create(){
  return {track:null,last:null,choice:null,rain:null,observations:0,updates:0,
   predictions:0,deferred:0,changed:0,meanError:0}
 }
 // Estimate the hidden velocity from measurements of the axle, then
 // compare the next sample against the previous motion prediction.
 function observe(memory,t,observation){
  if(!Number.isFinite(t))return false;
  const last=memory.track;
  if(!valid(observation)||!observation.id){
   if(last&&(t<last.t||t-last.t>.95))memory.track=null;
   return false
  }
  if(last&&last.id===observation.id&&t>=last.t&&t-last.t<.139)return false;
  const {id,x,z}=observation;
  const dt=last?t-last.t:0;
  memory.observations++;
  if(!last||last.id!==id||dt<=0||dt>1.1||abs(z-last.z)>3.3*dt+.23||abs(x-last.x)>.6){
   memory.track={id,x,z,t,v:0,samples:1,sigma:1,innovation:0,forecast:z};
   return true
  }
  const raw=(z-last.z)/dt,estimated=last.z+last.v*dt;
  const innovation=z-estimated;
  const gain=last.samples===1?1:1-exp(-dt/.243);
  const v=clamp(last.v+gain*(raw-last.v),-3,3);
  const sigma=clamp(last.sigma*.56+.44*abs(innovation)/dt,.045,1.44);
  if(last.samples>=2){
   memory.updates++;
   memory.meanError+=(abs(innovation)-memory.meanError)/min(memory.updates,12)
  }
  memory.track={id,x,z,t,v,samples:min(36,last.samples+1),sigma,innovation,forecast:estimated};
  return true
 }
 // Predict both ego motion and the observed team in a short receding
 // horizon. The horse and wagon have different front and rear extents.
 // A hard collision constraint is applied later in the normal controller.
 function road(memory,t,from,heading,pace,caution=.5){
  const track=memory.track;
  if(!track||track.samples<3||t<track.t||t-track.t>.64||abs(track.v)<.18||
     !valid(from)||!valid(heading)||!(pace>0))return null;
  const dir=track.v>0?1:-1;
  const along=(from.z-track.z)*dir;
  const across=abs(from.x-track.x);
  if(along< -1.33||along>13.8||across<1.38||across>5.8||
     (track.x-from.x)*heading.x<=0)return null;
  const confidence=clamp((1-exp(-(track.samples-1)/2.13))*exp(-track.sigma*.47)*
    exp(-(t-track.t)*2.1),0,1);
  if(confidence<.35)return null;
  const sign=from.x<track.x?-1:1;
  const margin=1.19+caution*.12;
  const horizon=2.6;
  const projected=(moving,delay=0)=>{
   let first=null,separation=Infinity,risk=0;
   for(let i=1;i<=13;i++){
    const dt=i*.2,d=moving?pace*max(0,dt-delay):0;
    const x=from.x+heading.x*d,z=from.z+heading.z*d;
    const axle=track.z+track.v*(dt+t-track.t);
    const dz=(z-axle)*dir;
    const dx=abs(x-track.x)-margin;
    const clearance=max(dx,dz-3.91,-1.43-dz);
    separation=min(separation,clearance);
    if(clearance<=.035&&first===null)first=dt;
    risk=max(risk,clamp((.26-clearance)*2.57,0,1)*(1-.10*dt))
   }
   return {risk,first,separation}
  };
  const forward=projected(true),wait=projected(false),delay=projected(true,.9);
  const urgency=.74+.26*caution;
  const choices=[
   {action:'cross',cost:forward.risk*urgency*confidence},
   {action:'pause',cost:.124+delay.risk*urgency*confidence},
   {action:'wait',cost:.216+wait.risk*urgency*confidence}
  ];
  // Stable ties keep repeated decisions deterministic.
  const best=choices.reduce((a,b)=>a.cost<=b.cost?a:b);
  return {kind:'road',t,action:best.action,horizon,confidence,velocity:abs(track.v),
    samples:track.samples,predicted:forward.first,clearance:forward.separation,
    error:abs(track.innovation),adjusted:best.action==='wait'?wait.separation:
     best.action==='pause'?delay.separation:forward.separation,look:sign>0?-1:1,choices}
 }
 // Two-state weather belief updated from local samples, never tomorrow's
 // weather table. A beta prior stops one dry or wet sample from dominating.
 function observeRain(memory,t,wet){
  const r=memory.rain;
  if(r&&t>=r.t&&t-r.t<.5)return r;
  if(r&&t>=r.t&&t-r.t<2.1){
   const rate=wet?1:0,expected=r.chance;
   const state=r.wet?1:0;
   r.samples[state]=.983*r.samples[state]+1;
   r.wetNext[state]=.983*r.wetNext[state]+rate;
   r.error=abs(rate-expected);r.wet=!!wet;r.t=t;
   r.chance=(r.wetNext[rate]+(wet?2:1))/(r.samples[rate]+3);
   return r
  }
  return memory.rain={t,wet:!!wet,chance:wet?2/3:1/3,error:null,samples:[0,0],wetNext:[0,0]}
 }
 // Estimate the cost of reaching each familiar eave. Compute time exposed
 // from the rain transition belief, plus any queue the person can see.
 function shelter(memory,candidates,pace=1.4){
  const r=memory.rain;
  if(!r?.wet||!candidates.length)return null;
  const hold=(r.wetNext[1]+2)/(r.samples[1]+3),start=(r.wetNext[0]+1)/(r.samples[0]+3);
  const options=candidates.map(p=>{
   const seconds=p.distance/max(.25,pace);
   let pWet=r.chance,wet=0;
   for(let i=0;i<min(24,Math.ceil(seconds*2));i++){
    wet+=min(.5,max(0,seconds-i*.5))*pWet;
    pWet=pWet*hold+(1.-pWet)*start
   }
   return {id:p.id,seconds,wet,seen:p.seen,waiting:p.seen?p.queue:null,
    cost:seconds+.46*wet+(p.seen?2.23*p.queue:.88)+(p.shop?1.17:0)}
  });
  options.sort((a,b)=>a.cost-b.cost||a.id-b.id);
  return {kind:'shelter',t:r.t,action:'shelter',chance:r.chance,error:r.error,
    best:options[0],next:options[1]||null,considered:options.length}
 }
 function select(memory,decision){
  if(decision){
   memory.predictions++;
   if(decision.kind==='road'){
    if(decision.action!=='cross')memory.deferred++;
    if(memory.choice?.kind==='road'&&decision.action!==memory.choice.action)memory.changed++;
   }
   memory.choice=decision;
   if(decision.kind!=='road'||decision.action!=='cross')memory.last=decision
  }
  return decision
 }
 function describe(memory,t){
  const q=memory?.last;
  if(!q||t-q.t>6||t<q.t)return null;
  if(q.kind==='shelter')return {kind:'shelter',action:q.action,observed:q.best.seen,
    seconds:q.best.seconds,expectedWet:q.best.wet,alternatives:q.considered,
    detail:q.best.seen&&q.best.waiting>0?'那边屋檐下已经有人，我挑了能尽快进去的地方。':
      '雨还没停，我挑了条在雨里走得少的路。'};
  return {kind:'road',action:q.action,observations:q.samples,confidence:q.confidence,
    seconds:q.predicted,clearance:q.clearance,alternative:q.adjusted,error:q.error,
    detail:q.action==='pause'?'刚才看见车马过来，走得急了怕会挨着车辕，慢一步再过。':
      '我先在边上看看车马，找个空当再走。'}
 }
 return {create,observe,road,observeRain,shelter,select,describe}
})();

// One guided walk, one tiny observer. Pure scalar inputs, no wall clock,
// camera keys, future route, random numbers, save data or global NPC state.
// Sample every ~0.2 real seconds while both parties are in sight. Distances
// are metres. guideAdvance is how much the guide's OWN motion changed the
// distance to the last observed follower position since the previous sample.
function guideForecast(previous,{t,visible,distance,guideAdvance=0,nominal=1.56,
                                 phase='walking',paused=false}){
 const {abs,min,max,exp}=Math;
 const clamp=(n,lo,hi)=>max(lo,min(n,hi));
 const base=Number.isFinite(nominal)?clamp(nominal,.55,3):1.56;
 if(paused&&previous)return previous;
 const dt=previous?t-previous.t:0;
 const known=!!visible&&phase==='walking'&&Number.isFinite(distance)&&distance>=0;
 const seed=mode=>({t,tracked:known,pace:base,mode,distance:known?distance:null,
  observed:null,estimate:base,confidence:0,error:null,predicted:null,adjusted:null,evidence:0});
 if(!known||paused)return seed(paused?'paused':phase==='walking'?'hidden':phase);
 if(!previous?.tracked||dt>.81||dt<0||!Number.isFinite(guideAdvance))return seed('acquire');
 if(dt<.001)return previous;
 if(abs(guideAdvance)>base*dt+.42)return seed('acquire');
 // Counterfactual: if the follower had remained still, the gap would now
 // be previous.distance+guideAdvance. Subtract the actual observation.
 const still=previous.distance+guideAdvance;
 const measured=(still-distance)/dt;
 if(abs(measured)>7.4)return seed('acquire');
 const observed=clamp(measured,0,3.4);
 const error=distance-(still-previous.estimate*dt);
 // Differences of the range samples give radial progress, not raw speed.
 // Smooth over roughly half a second and damp the first measurement.
 const gain=1-exp(-dt/.46);
 const estimate=previous.estimate+(observed-previous.estimate)*gain;
 const evidence=observed>.23?min(2,previous.evidence+dt):max(0,previous.evidence-2.5*dt);
 const confidence=1-exp(-evidence/.46);
 const progress=clamp(guideAdvance/(dt*max(.5,previous.pace)),0,1);
 const horizon=1.68,target=3.07;
 const forecast=pace=>distance+(pace*progress-estimate)*horizon;
 const predicted=forecast(base);
 const adapting=confidence>.56&&observed>.2&&observed<base+.21&&progress>.41&&distance>2.35&&
   (predicted>3.38||previous.mode==='match'&&predicted>3.14);
 // Invert the same forward model to choose a feasible speed. On stopping,
 // vanishing or losing ground the existing wait/cancel rules still apply.
 const desired=adapting?clamp((estimate+(target-distance)/horizon)/progress,.57,base):base;
 const pace=clamp(desired,previous.pace-1.12*dt,previous.pace+1.57*dt);
 return {t,tracked:true,mode:adapting&&pace<base-.075?'match':observed<.2?'stationary':'normal',
   pace,distance,observed,estimate,confidence,error,predicted,adjusted:forecast(pace),evidence};
}
