'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const body=fs.readFileSync(path.join(__dirname,'../src/characters/world-model.js'),'utf8');
const guideForecast=Function(body+';return guideForecast')();
const nominal=1.58;
const sample=(m,t,range,advance,overrides={})=>guideForecast(m,{
 t,distance:range,guideAdvance:advance,visible:true,phase:'walking',nominal,...overrides
});
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b);
function trail(speed,dt=.2){
 const result=[];let range=2.28,m=null,advance=0;
 for(let n=0;n<=Math.round(12/dt);n++){
  const t=n*dt;
  m=sample(m,t,range,advance);result.push(m);
  advance=m.pace*dt;range=Math.max(1.62,range+advance-speed(t)*dt)
 }
 return result
}
const slow=trail(()=>.88);
const match=slow.find(row=>row.mode==='match');
assert(match&&match.distance<4.1&&match.predicted>match.adjusted&&match.pace<nominal);
assert(Math.max(...slow.map(q=>q.distance))<3.85);
assert(slow.at(-1).confidence>.95);
close(Math.round(slow.at(-1).estimate*100)/100,.88);
const swift=trail(()=>2.3);
assert(swift.every(q=>q.pace===nominal&&q.mode!=='match'));
const stopped=trail(()=>0);
assert(stopped.every(q=>q.pace===nominal&&q.mode!=='match'));
assert(stopped.some(q=>q.distance>5.6),'fixed wait predicate cannot fire');
const recovered=trail(t=>t<6?.88:1.96);
assert(recovered.some(q=>q.mode==='match'));close(recovered.at(-1).pace,nominal);
for(const dt of [.12,.2,.25]){
 const a=trail(()=>.88,dt),b=trail(()=>.88,dt);assert.deepEqual(a,b);
 assert(a.at(-1).distance<3.7);
}
const a=Object.freeze(sample(null,0,3,0));
const b=Object.freeze(sample(a,.2,3.14,.32));
close(b.observed,.9);close(b.error,(nominal-.9)*.2);
assert(b.estimate<nominal&&b.estimate>.9,'prediction error did not revise the estimate');
assert.equal(sample(b,.2,9,.88),b,'same timestamp consumed the same observation twice');
assert.equal(sample(b,.3,9,.88,{paused:true}),b);
const lost=sample(b,.4,99,5,{visible:false});
assert.equal(lost.mode,'hidden');assert.equal(lost.distance,null);
assert.deepEqual(lost,sample(b,.4,0,0,{visible:false}),'hidden listener position leaked');
assert.equal(sample(lost,.6,3.9,0).mode,'acquire','stale speed leaked after visibility loss');
for(const phase of ['yield','waiting','arrived'])assert.equal(sample(b,.4,17,4,{phase}).mode,phase);
for(const [t,d,advance] of [[4,8,.2],[.1,3,.1],[.4,9,.32],[.4,3,5]]){
 const reset=sample(b,t,d,advance);assert.equal(reset.mode,'acquire');close(reset.pace,nominal)
}
// With no actual guide progress, a stopped cart must not be mistaken for
// evidence that the follower is slow. Geometry is never mutated here.
let blocked=match;
for(let k=0;k<8;k++)blocked=sample(blocked,blocked.t+.2,blocked.distance,0);
close(blocked.pace,nominal);assert.equal(blocked.confidence,0);
console.log('PASS: deterministic slow/fast/stop/catch-up, line-of-sight, hidden observations, interruptions, recovery and no queue.');
