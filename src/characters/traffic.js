'use strict';
// Ground coordinates in metres. +Z is the horse's forward direction in model
// space. The cart origin is the axle projected onto the road, not the team
// centre. Angles (including phase and wheel) are radians. No simulation grants.
function makeTraffic({folks,s,residents,collides,river,stops=[]}){
  const {min,max,abs,PI,hypot,sqrt}=Math,tau=PI*2;
  // This western carriage track leaves the well rim, the player's starting
  // point, both gate pillars and the dropped pouch to either side.
  const lane=-1.12,nose=3.55,tail=1.08,halfWidth=.785;
  const vehicles=[],notices=[];
  const config=s.config,sparse=config.environment==='山林';
  let last=null,time=0,serial=0,lastDir=0,remote=false,due=0,quiet=0,checkRoad=0;
  let lastHour=null,rate=0;
  const totals={departures:0,arrivals:0,brakes:0,restarts:0,encounters:0,followStops:0,skipped:0};
  const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
  const range=(m,x,z)=>({along:(z-m.z)*m.dir,across:abs(x-m.x)});
  function announce(m,text,urgent=false){
    if(m.voice>time||quiet>time)return;
    const note={id:m.id,name:'车夫',type:'cart',text,x:m.x,z:m.z,until:time+3.2};
    notices.length=0;notices.push(note);m.voice=time+(urgent?4.2:7);quiet=time+2.7
  }
  function poll(){
    const n=notices.shift();return n&&n.until>=time?n:null
  }
  function sync(m){
    const horseZ=m.z+m.dir*2.4;
    m.cart.z=m.z;m.horse.z=horseZ;m.driver.z=m.z+.64*m.dir;
    m.phase=(m.distance*tau/2.45)%tau;
    m.wheel=(m.distance/.48)%tau;
    m.stopped=m.speed<.025
  }
  function spawn(dir,z,cam,hour){
    if(abs(cam.x-lane)<2&&abs(cam.z-z)<7||distance(cam,{x:lane,z})<5.6)return false;
    if(vehicles.some(m=>abs(m.z-z)<10||m.dir!==dir&&(m.z-z)*dir>=0))return false;
    if(stops.some(([x,p])=>abs(x-lane)<1.09&&abs(p-z)<4))return false;
    for(const f of folks){
      const along=(f.z-z)*dir;
      if(abs(f.x-lane)<1.17&&along>=-1.55&&along<=4.23)return false
    }
    for(const offset of [-1,0,1,2.4,3.53]){
      const p=z+offset*dir;
      if(collides(lane,p,0)||river(lane,p))return false
    }
    const id=++serial,rot=dir>0?0:PI;
    const v=(Math.imul((config.seed>>>0)^id,1664525)+1013904223)>>>0;
    const cruise=1.62+(v%51)/100;
    const m={id:'cart'+id,x:lane,z,rot,dir,speed:0,phase:0,wheel:0,distance:0,cruise,
      cargo:dir>0?(id%2?'grain':'cloth'):(id%3?'empty':'cloth'),stopped:true,
      horse:{x:lane,y:0,z:0,rot},cart:{x:lane,y:0,z,rot},driver:{x:lane,y:1.16,z:0,rot},
      voice:0,wait:0,warnings:0,reason:'',departedAt:hour};
    sync(m);vehicles.push(m);totals.departures++;return true
  }
  // A conservative swept hull reserves space for the axle and the harness.
  // Physical contact with a player is stricter than a pedestrian's yield cue.
  // Directional escape permits walking out after an intentional map transfer.
  function penetration(m,x,z,radius){
    const u=abs(x-m.x),v=(z-m.z)*m.dir;
    return min(halfWidth+radius-u,v+tail+radius,nose+radius-v)
  }
  function blocked(x,z,feet=0,from=null){
    if(feet>2.65||abs(x-lane)>1.13)return false;
    for(const m of vehicles){
      const inside=penetration(m,x,z,.29);
      if(inside<=0)continue;
      if(from&&inside<=penetration(m,from.x,from.z,.29)+1e-6)continue;
      if(from){
        announce(m,'慢些！小心车轮，先从旁边过。',true);
        m.wait=max(m.wait,time+.48)
      }
      return true
    }
    return false
  }
  function pedestrianBlocked(x,z,from){
    if(abs(x-lane)>1.19)return false;
    for(const m of vehicles){
      const d=penetration(m,x,z,.415);
      if(d>0&&(!from||d>penetration(m,from.x,from.z,.415)+1e-6))return true
    }
    return false
  }
  function approach(m,cam,dt,wet){
    let clearance=Infinity,reason='';
    const limit=(d,why)=>{if(d<clearance){clearance=d;reason=why}};
    const {along,across}=range(m,cam.x,cam.z);
    if(across<1.10&&along>=-tail-.35&&along<nose+8){
      limit(along-nose-.86,'player');
      if(along<=nose+3.2&&m.warnings<2&&m.voice<=time&&quiet<=time){
        announce(m,m.warnings?'吁——先停一下，让你过去。':'前面这位，车马来了，请往路旁让让！',true);m.warnings++
      }
    }else m.warnings=0;
    for(const f of folks){
      if(abs(f.x-lane)>1.145)continue;
      const front=(f.z-m.z)*m.dir;
      if(front< -tail-.28||front>nose+6.6)continue;
      limit(front-nose-.78,'resident')
    }
    // The lead team is stepped first. A following car must stop short of
    // the wagon ahead even when the lead vehicle brakes suddenly.
    for(const other of vehicles){
      if(other===m)continue;
      const gap=(other.z-m.z)*m.dir;
      if(gap>0)limit(gap-nose-tail-2.05,'traffic')
    }
    if(m.wait>time)limit(0,'player');
    if(m.roadBlocked)limit(0,'road');
    const current=m.speed,brake=2.18;
    const limitSpeed=min(m.cruise*(wet?.78:1),sqrt(max(0,2*brake*(clearance-.05))));
    const speed=limitSpeed<current?max(limitSpeed,current-dt*brake):min(limitSpeed,current+.78*dt);
    // The reserve distance is a hard upper bound, even on the first frame
    // after a player has jumped into the road or a pedestrian has changed lanes.
    const travel=max(0,min(clearance,speed*dt));
    m.speed=dt>0?travel/dt:current;
    const blockedNow=clearance<.11&&m.speed<.025;
    if(blockedNow&&!m.reason){
      totals.brakes++;if(reason==='player')totals.encounters++;
      if(reason==='traffic')totals.followStops++
    }else if(!blockedNow&&m.reason&&m.speed>.02)totals.restarts++;
    m.reason=blockedNow?reason:'';
    m.distance+=travel;m.z+=m.dir*travel;sync(m)
  }
  function tick({camera,t=0,hour=9,photo=null,rain=0}){
    if(!camera||sparse)return;
    const dt=last===null?0:max(0,min(.09,t-last));last=t;
    if(photo)return;
    if(abs(camera.x)>134||abs(camera.z)>175){
      if(!remote){remote=true;vehicles.length=0;notices.length=0;lastDir=0;due=time;residents?.traffic?.(vehicles,pedestrianBlocked)}
      totals.skipped++;return
    }
    remote=false;time+=dt;
    const daytime=hour>=6.12&&hour<16.8,evening=hour>=16.8&&hour<20.85;
    const dir=daytime?1:evening?-1:0;
    // A normal day takes two real minutes. Don't launch a second delivery
    // that cannot clear the gate before the return trip. At a paused clock
    // more wagons can join the convoy and will queue behind a blocked team.
    if(dt>0&&lastHour!==null)rate=((hour-lastHour+24)%24)/dt;
    lastHour=hour;
    const remaining=dir>0?16.8-hour:20.85-hour,turnaround=dir&&dir!==lastDir;
    const mayDispatch=turnaround||rate<.003||remaining>rate*70;
    const clearGate=vehicles.every(m=>m.dir===dir||m.z*dir< -42);
    if(dir&&mayDispatch&&clearGate&&(time>=due||turnaround&&lastDir!==0)&&vehicles.length<3){
      let ok=false;
      if(turnaround){
        const first=dir>0?-15.15:32;
        for(let j=0;j<107&&!ok;j++){
          const z=first-j*dir*.5;
          if(abs(z)>72)break;
          ok=spawn(dir,z,camera,hour)
        }
      }
      if(!ok)ok=spawn(dir,-dir*74,camera,hour);
      if(ok){
        lastDir=dir;due=time+(vehicles.length===1?12:17)+(serial*7%8)
      }else due=time+.93
    }
    if(time>=checkRoad){
      checkRoad=time+.17;
      for(const m of vehicles){
        const z=m.z+m.dir*(nose+1.04);
        m.roadBlocked=collides(m.x,z,0)||river(m.x,z)
      }
    }
    for(const m of vehicles)approach(m,camera,dt,rain===true||rain==='rain'||rain>.1);
    for(let i=vehicles.length-1;i>=0;i--){
      const m=vehicles[i],progress=m.z*m.dir;
      if(progress>85&&distance(m,camera)>63||progress>120){
        vehicles.splice(i,1);totals.arrivals++
      }
    }
    residents?.traffic?.(vehicles,pedestrianBlocked)
  }
  function stats(){return {...totals,active:vehicles.length}}
  return {vehicles,tick,blocked,poll,stats}
}
