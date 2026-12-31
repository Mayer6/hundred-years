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
    function voice(at,hz,q,position,loop) {
      const src=ctx.createBufferSource(), band=ctx.createBiquadFilter(), amp=ctx.createGain();
      src.buffer=noise; src.loop=loop;
      src.playbackRate.value=.86+random()*.26;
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
      src.onended=()=>{
        src.onended=null; s.sources.delete(src);
        src.disconnect(); band.disconnect(); amp.disconnect();
        if(stereo)stereo.disconnect();
        if(s.closing&&!s.sources.size)master.disconnect();
      };
      src.start(at,random()*(loop?3.98:2.6));
      return {src,freq:band.frequency,gain:amp.gain};
    }
    // Soft continuous beds. Frequencies are noise-band centres in Hz.
    s.beds=[[245,.72,-.16],[1700,.8,.41],[435,.94,-.34],
            [910,.56,.2],[3650,.76,-.12],[2180,1.7,.32]].map(
      ([hz,q,p])=>voice(now,hz,q,p,true).gain);
    // Attack and exponential dissipation of a single impact or air jet.
    s.burst=(at,hz,end,q,peak,attack,tail,p)=>{
      if(s.sources.size>=21||peak<=.0001)return;
      const v=voice(at,hz,q,p,false),finish=at+attack+tail;
      v.freq.exponentialRampToValueAtTime(Math.min(ctx.sampleRate*.43,end),finish);
      v.gain.setValueAtTime(0,at);
      v.gain.linearRampToValueAtTime(peak,at+attack);
      v.gain.exponentialRampToValueAtTime(.00003,finish);
      v.src.stop(finish+.012);
    };
    return s;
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
                   lantern=false,dt=0,running=false,active=true,rain=0,wood,carts=[],listener=null}={}) {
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
