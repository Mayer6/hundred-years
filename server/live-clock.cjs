'use strict';
// The server supplies now. Neither request timestamps nor requested elapsed
// seconds are accepted. Persist both anchors in the world transaction. No
// idle accumulation can become a long movement step.
const WALK_MPS=3.8, MAX_MOVE_MS=500;
// Use monotonic time while the process is alive. The epoch only ties a new
// process to the persisted wall-clock anchor; clients cannot set either.
const bootWall=Date.now(),bootMono=process.hrtime.bigint();
const now=()=>bootWall+Number((process.hrtime.bigint()-bootMono)/1000000n);
function validMs(n){return Number.isSafeInteger(n)&&n>=0}
function initial(now){if(!validMs(now))throw Error('invalid server clock');return {anchorMs:now,carryMs:0,moveMs:now}}
function tick(clock,now){
 if(!validMs(now)||!validMs(clock.anchorMs)||!validMs(clock.moveMs)||!Number.isInteger(clock.carryMs)||clock.carryMs<0||clock.carryMs>=1000)throw Error('invalid server clock');
 const stamp=Math.max(now,clock.anchorMs),elapsed=stamp-clock.anchorMs+clock.carryMs;
 if(!Number.isSafeInteger(elapsed))throw Error('invalid elapsed time');
 return {seconds:Math.floor(elapsed/1000),clock:{...clock,anchorMs:stamp,carryMs:elapsed%1000}}
}
function move(clock,now,distance){
 if(!validMs(now)||!validMs(clock.moveMs)||!Number.isFinite(distance)||distance<0)throw Error('invalid movement');
 if(distance===0)return {allowed:true,clock};
 const dt=Math.max(0,Math.min(MAX_MOVE_MS,now-clock.moveMs)),available=dt*WALK_MPS/1000;
 if(distance>available+1e-7)return {allowed:false,clock,available};
 // Charge a request's displacement budget even if the terrain subsequently
 // blocks motion. Faster retries never grant additional unearned distance.
 return {allowed:true,clock:{...clock,moveMs:Math.max(clock.moveMs,now)},available};
}
function finishing(state,end){return state.dead===true&&Number.isInteger(state.day)&&state.day>=0&&state.day<end?end-state.day:0}
module.exports={initial,tick,move,finishing,now,WALK_MPS,MAX_MOVE_MS};
