'use strict';
// A small recording AudioContext stub checks the actual Web Audio schedules.
// This measures events and call budgets. No speakers or external assets needed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'../src/audio/breathe.js');
const makeAmbience=Function(fs.readFileSync(file,'utf8')+'\nreturn makeAmbience')();
class Param{
 constructor(){this.value=0;this.events=[]}
 write(type,value,at){assert(Number.isFinite(value+at));this.events.push({type,value,at});return this}
 setTargetAtTime(v,t){return this.write('target',v,t)}
 setValueAtTime(v,t){return this.write('initial',v,t)}
 linearRampToValueAtTime(v,t){return this.write('linear',v,t)}
 exponentialRampToValueAtTime(v,t){assert(v>0);return this.write('exp',v,t)}
 cancelScheduledValues(t){this.events=this.events.filter(e=>e.at<t);return this}
}
function context(mono=false){
 const live=new Set(),events=[];
 const node=(fields={})=>Object.assign(fields,{
   connect(other){assert(other);this.next=other;return other},
   disconnect(){this.next=null;this.detached=true}
 });
 const ctx={currentTime:0,sampleRate:44100,state:'running',destination:{},buffers:0,live,events,peak:0,
   createBuffer(ch,n,rate){
    assert.equal(ch,1);assert.equal(n,128000);assert.equal(rate,32000);this.buffers++;
    const data=new Float32Array(n);return {getChannelData:()=>data}
   },
   createGain:()=>node({gain:new Param()}),createBiquadFilter:()=>node({frequency:new Param(),Q:new Param()}),
   createBufferSource(){
    return node({playbackRate:new Param(),start(at,position){
     assert(this.buffer);assert(Number.isFinite(at+position));assert(at>=ctx.currentTime-1e-7);
     const band=this.next,gain=band.next.gain,pan=band.next.next.pan;
     live.add(this);ctx.peak=Math.max(ctx.peak,live.size);
     events.push({src:this,at,position,loop:!!this.loop,hz:band.frequency.events[0].value,band,gain,pan});
    },stop(time){this.stopAt=time}})
   },
   tick(t){
    ctx.currentTime=t;
    for(const v of [...live])if(v.stopAt<=t){live.delete(v);v.onended?.();assert(v.detached)}
   }
 };
 if(!mono)ctx.createStereoPanner=()=>node({pan:new Param()});
 return ctx
}
const actor=(over={})=>({id:'p3',job:4,tall:1,pose:'walk',stride:3.045,x:1,z:-1.2,walking:true,...over});
const ear=()=>({x:0,z:0,yaw:0});
const gain=e=>e.gain.events.find(p=>p.type==='linear').value;
const record=e=>[e.at,e.hz,e.position,e.src.playbackRate.value,e.pan?.value,gain(e)];
function run(options={},f=actor(),listener=ear(),mono=false){
 const ctx=context(mono),ambient=makeAmbience(ctx);
 let t=0;
 const step=(dt,extra={})=>{
  t+=dt;ctx.tick(t);
  const count=ctx.events.length;
  ambient.update({zone:'market',listener,folks:[f],hour:11,steps:0,dt,residentAudio:true,...options,...extra});
  return ctx.events.slice(count).filter(e=>!e.loop)
 };
 const finish=()=>{ambient.stop();ctx.tick(t+.6);assert.equal(ctx.live.size,0);assert.equal(ctx.buffers,1)};
 const first=step(0);assert.equal(first.length,0);assert.equal(ctx.events.length,6);
 const contact=(dt=.05,change={})=>{
  f.stride=(f.stride+.23)%(Math.PI*2);f.z+=.04;
  return step(dt,change)
 };
 return {ctx,ambient,step,contact,finish,f,listener}
}
function single(opts={},f=actor(),listener=ear()){
 const w=run(opts,f,listener),events=w.contact();
 const a=events.map(e=>({gain:gain(e),hz:e.hz,pan:e.pan?.value,at:e.at}));
 w.finish();return a
}
assert.equal(single({residentAudio:false}).length,0,'NPC audio must be opt-in');
const baseline=single();
assert.equal(baseline.length,2);
assert(baseline[0].pan>0&&single({},actor({x:-1}))[0].pan<0,'left/right inversion');
const reverse=single({},actor(),{...ear(),yaw:Math.PI});
assert(reverse[0].pan<0&&reverse[0].gain<baseline[0].gain&&reverse[1].hz<baseline[1].hz,'no rear damping');
assert(single({},actor({z:-6}))[0].gain<baseline[0].gain*.28,'distance falloff');
assert.equal(single({},actor({z:-11})).length,0,'far crowd should be culled');
assert(single({guideId:'p3'},actor({z:-11}))[0].gain>0,'guide outside ordinary hearing radius');
assert(single({},actor({intent:'follow'}))[0].gain>baseline[0].gain);
assert(single({},actor({pose:'run'}))[0].gain>baseline[0].gain);
assert(single({visible:()=>false})[0].gain<baseline[0].gain*.36,'wall did not muffle footstep');
const aRoom={x:0,z:0};
const separate=single({roomAt:(x,z)=>x===0?aRoom:null});
assert.equal(separate.length,1);assert(separate[0].gain<baseline[0].gain*.18);
const wood=single({roomAt:()=>aRoom}),stone=single({surfaceAt:()=> 'stone'}),earth=single({surfaceAt:()=> 'earth'}),
  grass=single({surfaceAt:()=> 'grass'}),water=single({riverAt:()=>true});
assert(grass[0].hz<earth[0].hz&&earth[0].hz<wood[0].hz&&wood[0].hz<stone[0].hz);
assert(water[1].hz>earth[1].hz*1.8);
assert(single({rain:1})[1].hz>baseline[1].hz*1.8);
assert.equal(single({rain:1,roomAt:()=>aRoom})[1].hz,wood[1].hz,'rain got indoors');
assert.equal(single({},actor({x:42,z:0}),{x:41,z:1.2,yaw:0})[0].hz,wood[0].hz,'bridge');
assert.equal(single({},actor({stride:6.215})).length,2,'wrapped phase missed a foot');
assert.equal(single({},actor({walking:false})).length,0);
assert.equal(single({},actor({pose:'idle',walking:false})).length,0);
assert.equal(single({},actor({stride:.6})).length,0,'played a step off the contact phase');
{
 const w=run({},actor(),ear(),true);
 assert.equal(w.contact().length,2);w.finish();
}
{
 const w=run();
 assert.equal(w.contact(.39).length,0,'replayed a stale contact after a long frame');
 w.f.stride=6.22;w.f.z+=.72;w.step(.05);
 w.listener.z+=3.35;assert.equal(w.contact(.05).length,0,'teleport noise');
 w.step(.05,{active:false});w.ctx.tick(.8);
 assert.equal(w.ctx.live.size,0);w.ambient.stop()
}
{
 const w=run();
 const hit=w.contact();assert.equal(hit.length,2);
 w.step(.005,{residentAudio:false});w.step(.05,{residentAudio:false});
 assert(hit.every(e=>e.src.detached),'disabled layer left tails');
 assert.equal(w.ctx.live.size,6,'muting residents stopped the ambience');
 w.f.stride=6.22;w.step(.1,{residentAudio:false});
 assert.equal(w.contact(.05).length,0,'opening layer caused a catch-up burst');
 w.finish()
}
{
 const w=run({guideId:'p3'});w.f.walking=false;
 const stop=w.step(.05);assert.equal(stop.length,1,'guide arrival should settle the robe');
 assert.equal(w.step(.04).length,0);w.finish()
}
{
 const w=run({},actor({x:-.28,z:-.71,stride:.05}));
 const pass=[];
 for(let i=1;i<=8;i++){
  w.f.x+=.08;w.f.stride+=.25;
  pass.push(...w.step(.045))
 }
 assert.equal(pass.length,2,'one two-layer pass-by expected');
 const sweep=pass[0].pan.events;
 assert.equal(sweep[0].type,'initial');assert.equal(sweep[1].type,'linear');
 assert(sweep[0].value<0&&sweep[1].value>0,'pass-by should cross stereo centre');
 w.finish()
}
{
 const left=actor({x:-1}),right=actor({id:'p4',x:1});
 const w=run({guideId:right.id,folks:[left,right]},left);
 right.stride+=.23;right.z+=.04;
 assert(w.contact()[0].pan.value>0,'guide lost a simultaneous contact to the crowd');
 w.finish()
}
{
 const w=run();w.contact();
 w.f.stride=6.203;w.f.z+=.12;w.step(.12);
 assert.equal(w.contact(.12).length,3,'missing alternating hem swish');
 w.finish()
}
{
 // Player, cart and shared layers must keep the same random sequence even
 // when one new resident produces footsteps between the first two contacts.
 const traces=[];
 for(const enabled of [false,true]){
  const cart={id:'c0',distance:0,speed:1.8,horse:{x:0,z:2.1}};
  const w=run({carts:[cart],residentAudio:enabled});
  w.contact();
  cart.distance=.72;
  const hits=w.step(.15,{steps:.65,speed:3.65});
  assert.equal(hits.length,4,'player or horse step was starved');
  traces.push(hits.map(record));w.finish()
 }
 assert.deepEqual(...traces,'NPC sound consumed the player or horse random stream');
}
{
 const people=Array.from({length:89},(_,i)=>actor({id:'p'+i,x:((i%11)-5)*.83,z:-.85-Math.floor(i/11)*.78,
   pose:i%2?'run':'walk',stride:i*.231%(Math.PI*2)}));
 let queries=0;
 const w=run({folks:people,visible:()=>{queries++;return true},roomAt:()=>null});
 let bursts=0;
 for(let k=0;k<240;k++){
  for(const a of people){a.stride=(a.stride+.164)%(Math.PI*2);a.z+=.002}
  bursts+=w.step(1/60).length;
 }
 assert(queries<=2*240);assert(bursts<125,'too many attacks at crowd density');
 assert(w.ctx.peak<=21,'scene voice limit exceeded');
 w.finish();
 console.log('Crowd sample',{residents:people.length,seconds:4,bursts,queries,maxActive:w.ctx.peak});
}
console.log('PASS: contact phase, weather, guide, pass-by, occlusion, mono mode, clean shutdown, player and horse continuity.');
