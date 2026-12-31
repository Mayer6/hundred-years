// Local Web Audio ambience. The caller owns/unlocks the AudioContext and
// supplies travelled metres (the avatar advances its gait by 3.27 rad/m).
// No microphone, recordings, encoded assets, pitched oscillators or timers.
function makeAmbience(ctx) {
  let scene=null, noise=null, stopped=false, seed=0x07315bad;
  // Keep audio randomness independent of the replay and simulation RNG.
  function random() {
    seed^=seed<<13; seed^=seed>>>17; seed^=seed<<5;
    return (seed>>>0)/4294967296;
  }
  const clamp=x=>Math.max(0,Math.min(1,x)), pan=()=>random()*1.56-.78;
  const footIndex=d=>Math.floor(d*3.27/Math.PI+.5);
  // A separate stream keeps the optional layer from changing the wind,
  // player and horse variations. Steps use the same decoded noise buffer.
  let nearbySeed=0x18471acd;
  function fabricRandom(){
    nearbySeed=(Math.imul(nearbySeed,1664525)+1013904223)>>>0;
    return nearbySeed/4294967296
  }
  function createScene(now,metres,water) {
    // One short, shared mono buffer. Different offsets and playback rates
    // desynchronise the layers without a JS callback in the audio thread.
    if(!noise) {
      const rate=Math.min(ctx.sampleRate,32000);
      noise=ctx.createBuffer(1,rate*4,rate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=2*random()-1;
    }
    const master=ctx.createGain();
    master.gain.value=0;
    master.gain.setTargetAtTime(.29,now,.13);
    master.connect(ctx.destination);
    const s={master,sources:new Set(),closing:false,foot:footIndex(metres),last:metres,
      wet:water,lastHit:now-.2,nextMix:now,nextBird:now+1.3+random()*4,
      nextStall:now+.7,nextDrop:now+.45,nextFire:now+.8};
    // Each source owns its filter/envelope; disconnect tails even on pause.
    function voice(at,hz,q,position,loop,people=false) {
      const variation=people?fabricRandom:random;
      const src=ctx.createBufferSource(), band=ctx.createBiquadFilter(), amp=ctx.createGain();
      src.buffer=noise; src.loop=loop;
      src.playbackRate.value=.86+variation()*.26;
      band.type='bandpass';
      band.frequency.setValueAtTime(Math.min(ctx.sampleRate*.43,hz),at);
      band.Q.value=q;
      amp.gain.value=0;
      src.connect(band); band.connect(amp);
      const stereo=ctx.createStereoPanner && ctx.createStereoPanner();
      if(stereo) {
        stereo.pan.value=position;
        amp.connect(stereo); stereo.connect(master);
      } else amp.connect(master);
      s.sources.add(src);
      if(people)s.street.voices.set(src,amp.gain);
      src.onended=()=>{
        src.onended=null; s.sources.delete(src);
        if(people)s.street?.voices.delete(src);
        src.disconnect(); band.disconnect(); amp.disconnect();
        if(stereo)stereo.disconnect();
        if(s.closing&&!s.sources.size)master.disconnect();
      };
      src.start(at,variation()*(loop?3.98:2.6));
      return {src,freq:band.frequency,gain:amp.gain,pan:stereo?.pan};
    }
    // Soft continuous beds. Frequencies are noise-band centres in Hz.
    s.beds=[[245,.72,-.16],[1700,.8,.41],[435,.94,-.34],
            [910,.56,.2],[3650,.76,-.12],[2180,1.7,.32]].map(
      ([hz,q,p])=>voice(now,hz,q,p,true).gain);
    // Attack and exponential dissipation of a single impact or air jet.
    s.burst=(at,hz,end,q,peak,attack,tail,p,people=false,sweep=p)=>{
      if(s.sources.size>=21||peak<=.0001)return;
      // Six slots remain available for the listener, carriage and weather.
      if(people&&(s.sources.size>=15||s.street.voices.size>=6))return;
      const v=voice(at,hz,q,p,false,people),finish=at+attack+tail;
      if(sweep!==p&&v.pan){
        v.pan.setValueAtTime(p,at);
        v.pan.linearRampToValueAtTime(sweep,at+attack+tail*.81)
      }
      v.freq.exponentialRampToValueAtTime(Math.min(ctx.sampleRate*.43,end),finish);
      v.gain.setValueAtTime(0,at);
      v.gain.linearRampToValueAtTime(peak,at+attack);
      v.gain.exponentialRampToValueAtTime(.00003,finish);
      v.src.stop(finish+.012);
    };
    return s;
  }
  function stopStreet(s,t){
    if(!s.street)return;
    for(const [source,gain]of s.street.voices){
      gain.cancelScheduledValues?.(t);
      gain.setTargetAtTime(0,t,.009);source.stop(t+.045)
    }
    s.street=null
  }
  // Record just the previous pose and world-space separation. The WeakMap
  // cannot retain removed residents or a previous generation. No catch-up
  // events are queued after long frames, a map jump or a suspended context.
  function street(s,t,folks,listener,guideId,roomAt,visible,riverAt,surfaceAt,inside,rain){
    if(!listener||!folks?.length||!Number.isFinite(listener.x+listener.z)){
      stopStreet(s,t);return
    }
    const bus=s.street??={tracks:new WeakMap(),voices:new Map(),last:-1,next:0,cloth:0,serial:0};
    if(t===bus.last)return;
    const x=listener.x,z=listener.z;
    const reset=bus.last<0||t<bus.last||t-bus.last>.22||(x-bus.x)**2+(z-bus.z)**2>2.25;
    const dt=Math.max(.004,t-bus.last);
    bus.x=x;bus.z=z;bus.last=t;bus.serial++;
    const yaw=Number.isFinite(listener.yaw)?listener.yaw:0;
    const c=Math.cos(yaw),r=Math.sin(yaw),tau=2*Math.PI;
    const guiding=guideId?.id??guideId;
    let candidate=null,best=0,cloth=null,closeness=0;
    for(const f of folks){
      if(!f||!Number.isFinite(f.stride))continue;
      const dx=f.x-x,dz=f.z-z,d2=dx*dx+dz*dz;
      const guide=f.id===guiding||f.guiding||f.intent==='guide'||f.intent==='follow';
      if(!(d2<(guide?169:64)))continue;
      let a=bus.tracks.get(f);
      if(!a){
        a={f,since:-1,lastImpact:-1,lastBrush:-2,count:0};
        bus.tracks.set(f,a)
      }
      const step=f.stride,walking=!!f.walking,run=f.pose==='run';
      const move2=(f.x-a.x)**2+(f.z-a.z)**2;
      const advance=(step-a.step+tau)%tau;
      const continuous=!reset&&a.since===bus.serial-1&&move2<.94;
      const crossed=(step<Math.PI)!==(a.step<Math.PI);
      const nowApproaching=a.dx*(dx-a.dx)+a.dz*(dz-a.dz);
      const speed2=((dx-a.dx)**2+(dz-a.dz)**2)/(dt*dt);
      if(continuous){
        // Foot contacts are at phase 0 and PI, including a wrapped step.
        // Speeds below a shuffle and backwards resets cannot make sound.
        if(walking&&a.walking&&crossed&&advance>0&&advance<1.95&&move2>1e-9&&
          t-a.lastImpact>(run?.121:.183)&&t>=bus.next){
          const rank=(guide?3.46:1)*(run?1.39:1)/(1+.265*d2);
          if(rank>best){best=rank;candidate=a}
        }
        // A local minimum of listener-relative distance produces one
        // pass-by whoosh, even if the player and resident move oppositely.
        const passes=d2<2.82&&a.approach&&nowApproaching>=0&&speed2>.49&&
          (walking||a.walking)&&speed2<169;
        const settle=guide&&a.walking&&!walking&&d2<14.44;
        if((passes||settle)&&t>=bus.cloth&&t-a.lastBrush>1.43){
          const rank=(settle?1.29:1)/(1+d2);
          if(rank>closeness){
            cloth=a;closeness=rank;a.settle=settle;
            a.vx=(dx-a.dx)/dt;a.vz=(dz-a.dz)/dt
          }
        }
      }
      a.approach=continuous&&nowApproaching<-.0001;
      a.dx=dx;a.dz=dz;a.x=f.x;a.z=f.z;a.d2=d2;a.run=run;a.guide=guide;
      a.walking=walking;a.step=step;a.since=bus.serial
    }
    if((!candidate&&!cloth)||s.sources.size>=15||bus.voices.size>=6)return;
    const listenerRoom=roomAt?.(x,z);
    // Test at most two actual emitters. Walls reduce both pressure and the
    // high-frequency edge of the step. A wall and a door can attenuate a
    // person, but a reflected step should not become louder than direct sound.
    function sound(a,swish){
      const {f,d2,dx,dz,run,guide}=a,d=Math.sqrt(d2);
      const room=roomAt?.(f.x,f.z);
      const apart=roomAt?room?.x!==listenerRoom?.x||room?.z!==listenerRoom?.z:inside;
      const blocked=apart||visible&&visible(listener,f)===false;
      const front=clamp(.5+.5*(dx*r-dz*c)/Math.max(.46,d));
      const panAt=(u,v)=>.89*(u*c+v*r)/Math.max(.73,Math.hypot(u,v));
      const pos=panAt(dx,dz);
      const wet=room?0:rain;
      const limit=guide?13:8;
      const fade=clamp((limit-d)/(limit*.29));
      const volume=fade*(guide?1.26:1)*(.74+.26*front)/(1+.172*d2)*
        (apart?.15:blocked?.31:1)*(1-.19*wet);
      if(volume<.015)return;
      const color=(blocked?.52:1)*(.67+.33*front);
      const hit=s.burst;
      if(swish){
        if(blocked)return;
        const sweep=panAt(dx+a.vx*.185,dz+a.vz*.185);
        const from=panAt(dx-a.vx*.093,dz-a.vz*.093);
        const loud=a.settle?.036:run?.071:.055;
        hit(t,1310*color,2860*color,.63,loud*volume,.044,.203,from,true,sweep);
        if(!a.settle&&d<1.12)hit(t+.031,2530*color,789*color,.91,.027*volume,.047,.189,pos,true,sweep);
        bus.cloth=t+.297;a.lastBrush=t;
        return
      }
      // Resolve the material at the walker, never at the listener's feet.
      const ax=Math.abs(f.x),az=Math.abs(f.z);
      const bank=f.x-256*Math.round(f.x/256),lane=Math.abs(f.z-256*Math.round(f.z/256));
      const quay=f.x>=34.91&&f.x<=42.71&&az>=4&&az<=(f.x<=37.19?14.32:6.35);
      const floor=surfaceAt?.(f.x,f.z)??(room||quay||bank>35.5&&bank<49.5&&lane<3.42?'wood':
        riverAt?.(f.x,f.z)?'water':ax>=4.5&&ax<5.65&&az<29?'stone':
        ax<34&&az<31||Math.abs(bank)<4||lane<3?'earth':'grass');
      const size=Math.max(.72,Math.min(1.12,f.tall||f.traits?.tall||1));
      const pitch=(1+.088*fabricRandom()-.044+(a.step<Math.PI?.021:-.021))/size;
      const impact=(run?1.24:1)*(f.job===3?1.06:1)*(.87+.13*size)*volume*(.933+.13*fabricRandom());
      const wood=floor==='wood',stone=floor==='stone',grass=floor==='grass',water=floor==='water';
      const baseHz=wood?282:stone?378:water?347:grass?156:198;
      const body=wood?.165:stone?.137:water?.117:grass?.124:.142;
      const top=water?2070:wet>.38?2180:wood?1130:stone?1670:grass?1740:975;
      hit(t,baseHz*pitch*(.851+.149*color),(wood?168:stone?191:water?619:99)*pitch,
        wood?2.14:stone?1.47:.89,body*impact,stone||wood?.003:.007,wood?.176:.127,pos,true);
      if(!apart&&d<(guide?9.8:6.3)){
        hit(t+.012,top*color*pitch,(water||wet>.38?1053:563)*color,.84,
          (water?.074:grass?.051:.034+.021*wet)*impact,.009,wet>.38?.195:.098,pos,true);
      }
      // A nearby loose hem brushes the shin on alternate steps. Reserve
      // the broad, longer envelope for an actual pass or guide stop.
      if(!blocked&&!cloth&&d<2.72&&t>=bus.cloth&&a.count%2===1&&f.job!==3){
        hit(t+.038,1960*color,893*color,.62,.023*volume,.024,.147,pos,true);
        bus.cloth=t+.26
      }
      a.lastImpact=t;a.count++;
      bus.next=t+(guide?.061:.084)
    }
    if(candidate)sound(candidate,false);
    if(cloth)sound(cloth,true);
  }
  function fade() {
    const s=scene;
    if(!s)return;
    scene=null;
    s.closing=true;
    const t=ctx.currentTime;
    s.master.gain.setTargetAtTime(0,t,.015);
    // Audio-clock scheduling still completes when requestAnimationFrame stops.
    for(const src of s.sources)src.stop(t+.11);
  }
  function update({zone='field',hour=12,speed=0,steps,water=false,inside=false,
                   lantern=false,dt=0,running=false,active=true,rain=0,wood,carts=[],listener=null,
                   residentAudio=false,folks=null,guideId=null,roomAt=null,visible=null,
                   riverAt=null,surfaceAt=null}={}) {
    if(stopped)return;
    if(!active||ctx.state==='closed'||ctx.state==='suspended'||ctx.state==='interrupted'){
      fade(); return;
    }
    const t=ctx.currentTime;
    speed=Number.isFinite(speed)?Math.max(0,speed):0;
    const distance=Number.isFinite(steps)?steps:(scene?scene.last:0)+speed*Math.min(.15,Math.max(0,dt||0));
    const s=scene||(scene=createScene(t,distance,water)), hit=s.burst;
    const index=footIndex(distance),go=speed>.14;
    if(water!==s.wet&&go&&t-s.lastHit>.08) {
      hit(t,530,2150,.74,water?.087:.052,.024,.38,.11);
      hit(t+.052,1900,580,.9,.046,.02,.34,-.17);
      s.lastHit=t;
    }
    // Feet make contact near the extrema of sin(gait). Ignore teleports,
    // resets and skipped frames rather than playing a queue of old steps.
    if(go&&index===s.foot+1&&distance>=s.last&&distance-s.last<1.55&&t-s.lastHit>.096) {
      const side=index%2?.17:-.17;
      const force=(.63+.37*clamp(speed/3.6))*(running?1.16:1)*(.88+.2*random());
      if(water) {
        hit(t,335,165,.83,.17*force,.009,.22,side);
        hit(t+.015,770,2550,.71,.095*force,.017,.24,side);
        hit(t+.087,2390,780,1.1,.035*force,.009,.27,-side);
      } else if(wood??(inside||zone==='home')) {
        hit(t,247+42*random(),172,2.6,.235*force,.003,.23,side);
        hit(t+.012,1080,640,1.3,.084*force,.003,.086,side);
      } else {
        const leafy=zone==='woods'||zone==='field';
        hit(t,176+random()*35,88,.82,.205*force,.008,.18,side);
        hit(t+.013,leafy?1710:1050,640,.75,(leafy?.072:.054)*force,.013,.14+random()*.08,side);
      }
      s.lastHit=t;
    }
    s.foot=index; s.last=distance; s.wet=water;
    // The visible teams drive these non-musical hoof impacts and spoke
    // rattles. Skip stale contacts after a pause, reload or long frame.
    if(listener){
      s.hooves??=new Map();
      for(const m of carts){
        const beat=Math.floor(m.distance*4/2.45),past=s.hooves.get(m.id);
        s.hooves.set(m.id,beat);
        if(beat!==past+1||m.stopped)continue;
        const x=m.horse.x-listener.x,z=m.horse.z-listener.z,d=Math.hypot(x,z);
        if(d>18)continue;
        const gain=(.32+.68*clamp(m.speed/1.8))*(inside?.24:1)/(1+.044*d*d);
        const pan=.86*(x*Math.cos(listener.yaw)+z*Math.sin(listener.yaw))/Math.max(1,d);
        const back=beat%2===0;
        hit(t,back?278:329,137,2.19,.34*gain,.003,.12,pan);
        hit(t+.018,back?1120:895,578,1.31,.12*gain,.002,.079,pan);
        if(beat%4===2)hit(t+.06,612,354,3,.078*gain,.012,.136,pan)
      }
      for(const id of s.hooves.keys())if(!carts.some(m=>m.id===id))s.hooves.delete(id)
    }
    if(residentAudio)street(s,t,folks,listener,guideId,roomAt,visible,riverAt,surfaceAt,inside,
      clamp(Number.isFinite(rain)?rain:0));
    else stopStreet(s,t);
    // Environment automation runs at most ten times per second.
    if(t<s.nextMix)return;
    s.nextMix=t+.1;
    rain=clamp(Number.isFinite(rain)?rain:0);
    const daylight=clamp(Math.min(hour-5,20-hour)/2), outside=inside?.18:1;
    const breeze=.82+.14*Math.sin(t*.57)+.095*Math.sin(t*1.43+2.1);
    const canopy=zone==='woods', river=zone==='river'||water;
    const market=zone==='market'?.16+.84*daylight:zone==='home'?.15*daylight:0;
    const levels=[
      (.073+.027*rain)*breeze*outside,
      (canopy?.037:zone==='field'?.016:.006)*breeze*outside,
      .077*market*outside*(.83+.24*random()),
      river?.072*outside*(.88+.2*random()):0,
      rain*(inside?.015:.049),
      lantern?.007*(.7+random()*.6):0
    ];
    for(let i=0;i<levels.length;i++)s.beds[i].setTargetAtTime(levels[i],t,i===5?.1:.37);
    if(t>=s.nextBird) {
      s.nextBird=t+(canopy?3:7)+random()*(canopy?7:14);
      if(daylight>.22&&rain<.74&&!inside&&zone!=='market') {
        // One irregular, very narrow noise sweep simulates a passing bird.
        const hz=2400+random()*1450;
        hit(t,hz,hz*(.54+.25*random()),27,.075*daylight*(1-rain),.026,.115+random()*.12,pan());
      }
    }
    if(t>=s.nextStall) {
      s.nextStall=t+.7+random()*2.5;
      if(market>.2) {
        const p=pan(), volume=market*outside;
        // Distant indistinct crowd and occasional stall-wood impacts.
        hit(t,490+random()*260,310+random()*260,1.9,.062*volume,.095,.47+random()*.38,p);
        if(random()<.38)hit(t+.1,1020,440,2.1,.055*volume,.004,.16,-p);
      }
    }
    if(t>=s.nextDrop) {
      s.nextDrop=t+.18+random()*(rain>.15?.53:1.3);
      if(rain>.03||river)hit(t,1350+random()*1540,705,2.3,(rain*.024+(river?.013:0))*(inside?.42:1),.004,.112,pan());
    }
    if(t>=s.nextFire) {
      s.nextFire=t+.45+random()*2.4;
      if(lantern)hit(t,3090,1300,.8,.012,.002,.074,.33);
    }
  }
  function stop() {
    fade(); stopped=true; noise=null;
  }
  return {update,stop};
}
