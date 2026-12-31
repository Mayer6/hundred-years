'use strict';
// node tests/clock-test.cjs
// Only the virtual clock advances. The controller receives the same monotonic
// timestamp from performance.now() as from RAF. No timers or sleeps.
const assert=require('node:assert/strict');
const {make}=require('./social-integration.cjs');
const DAY=86400,HOUR=3600;
const absolute=app=>app.state.day*DAY+app.hour*HOUR;
const close=(v,expected,reason='calendar drift')=>{
 assert(Number.isFinite(v)&&Math.abs(v-expected)<.0001,reason+' (expected '+expected+' s, got '+v+' s)')
};
function checkPacket(env){
 const p=env.snapshot(),a=env.app;
 assert.equal(p.version,p.config.contextVersion===1?'hy-2':'hy-1');
 close(p.clock*HOUR,a.hour*HOUR,'save clock changed');
 assert.deepEqual(a.verify(p),a.state);
 return p
}
function clockText(env,text){
 assert(env.el('stats').innerHTML.includes(text),'Expected HUD time '+text+', found '+env.el('stats').innerHTML.slice(0,140))
}
function normal(){
 // The shared app.start() is intentionally a paused fixture. Enter via the
 // title-page command to exercise real new-journey defaults instead.
 const e=make();e.button('enter');
 assert(e.app.state);assert(!e.app.demo);assert.equal(e.app.speed,1);
 return e
}
function at(h){
 const e=make();e.app.start(618729,'都城',{},h);
 assert.equal(e.app.speed,0);return e
}
function rates(){
 const e=normal(),{app:a,button,press}=e;
 clockText(e,'09:00:00');
 const start=absolute(a);
 a.step(1000);close(absolute(a)-start,1);clockText(e,'09:00:01');
 const scenarios=[[60,1/60],[10,.1],[5,.2],[1,1],[1,2.725]];
 for(const [n,dt] of scenarios){
  const before=absolute(a),wall=a.wall,street=a.t;
  a.frame(n,dt);
  close((a.wall-wall)/1000,n*dt,'virtual frame period');
  close(absolute(a)-before,n*dt,'1× depends on frame rate');
  close(a.t-street,n*Math.min(1,dt),'slow frames lost street time or replayed stale input')
 }
 for(const rate of [1,10,100,1000]){
  button('speed:'+rate);assert.equal(a.speed,rate);
  const now=absolute(a);a.step(137);a.step(0);a.step(863);
  close(absolute(a)-now,rate,'wrong '+rate+'× multiplier')
 }
 press('KeyP');assert.equal(a.speed,0);
 const paused=absolute(a);a.step(1300);close(absolute(a),paused,'P failed to pause');
 press('KeyP');assert.equal(a.speed,1);
 a.step(250);close(absolute(a)-paused,.25,'P must resume 1×');
 // The input is 10 ms into a frame, so only its remaining 10 ms use 100×.
 const before=absolute(a);a.elapse(10);button('speed:100');a.step(10);
 close(absolute(a)-before,1.01,'speed was applied retroactively');
 const checkpoint=checkPacket(e);assert.equal(checkpoint.events.length,0);
 console.log('PASS real-time 1×, 10×, 100×, 1000×, sub-frame changes and low-frame stalls.')
}
function pauseBoundaries(){
 const e=normal(),{app:a,press}=e,t=absolute(a);
 a.step(10);press('KeyE');assert.equal(a.person?.id,'p0');
 // Two 16 ms frames never reach the 40 ms close-up rendering threshold.
 // Closing the view must not charge this undrawn tail to the world.
 a.frame(2,.016);press('Escape');a.step(16);
 close(absolute(a)-t,.026,'dialogue tail leaked across close');
 const pre=absolute(a);
 a.elapse(20);press('KeyT');assert.equal(a.modal,'time');
 a.step(3000);a.elapse(200);press('Escape');a.step(50);
 close(absolute(a)-pre,.07,'panel swallowed active time or charged paused time');
 const b=absolute(a);a.elapse(25);a.visible(false);
 a.step(500);a.elapse(60000);a.visible(true);a.step(75);
 close(absolute(a)-b,.10,'tab visibility leaked time or erased the pre-hide interval');
 const c=absolute(a);press('KeyE');press('KeyZ');
 a.step(1300);a.visible(false);a.elapse(15000);a.visible(true);
 a.step(1100);press('Escape');assert.equal(a.person?.id,'p0');
 press('Escape');a.step(250);close(absolute(a)-c,.25,'portrait or tab advanced the date');
 checkPacket(e);
 console.log('PASS paused dialogue, album, ordinary panels and background gaps do not contribute to the calendar.')
}
function entries(){
 const live=normal();
 live.button('speed:0');const saved=checkPacket(live);
 const reload=make({saved:live.saved});reload.button('load:auto');
 assert(reload.app.state);assert.equal(reload.app.speed,0);
 reload.app.step(2000);close(reload.app.hour,saved.clock,'paused save resumed on load');
 for(const hash of ['#street','#realtime']){
  const e=make({hash,saved:live.saved}),a=e.app;
  assert(a.state&&a.level);assert.equal(a.level.folks[0].id,'p0');
  assert.equal(a.speed,1);
  const before=absolute(a);a.step(1000);
  close(absolute(a)-before,1,hash+' initial speed');
  assert.deepEqual(a.read('auto'),saved,'a shared street demo overwrote a real journey');
  checkPacket(e)
 }
 const tour=make({hash:'#walk'}),guide=tour.app;
 assert.equal(guide.speed,0);assert.equal(guide.person.id,'p0');
 tour.button('inquire:lead');guide.step(50);
 assert.equal(guide.level.residents.stats().guide?.phase,'walking');
 guide.step(500);close(guide.hour,9);
 tour.button('hour:18');assert.equal(guide.level.residents.stats().guide,null);
 console.log('PASS regular, explicitly paused, #street, #realtime and #walk entries.')
}
function calendar(){
 const e=at(9+3599/HOUR),{app:a,press,button}=e;
 press('KeyP');a.step(1000);clockText(e,'10:00:00');
 close(a.hour*HOUR,10*HOUR,'whole hour');
 const initial=checkPacket(e);
 button('hour:12');clockText(e,'12:00:00');
 assert.equal(a.speed,0);assert.equal(a.state.day,0);
 const noon=checkPacket(e);
 assert.equal(noon.digest,initial.digest);assert.deepEqual(noon.events,initial.events);
 button('hour:12');assert.equal(a.state.day,0,'same target second waited a full day');
 assert.equal(a.hour,12);assert.equal(a.ops.length,0);
 button('hour:22');button('hour:6');
 assert.equal(a.state.day,1);assert.equal(a.hour,6);assert.equal(a.speed,0);
 const next=checkPacket(e);
 assert.equal(next.events.length,1);assert.equal(next.events[0][0],'wait');assert.equal(next.events[0][1],1);
 assert.equal(next.events[0][2],0);assert.equal(next.events[0][5],22);
 button('fork:0');assert.equal(a.state.day,0);close(a.hour*HOUR,22*HOUR,'fork ignored the time before waiting');
 a.openPacket(next);assert.equal(a.state.day,1);assert.equal(a.hour,6);assert.equal(a.speed,0);
 checkPacket(e);
 console.log('PASS hour boundary, same-day and next-day time travel, fork and reload.')
}
function midnight(){
 const e=at(24-1.25/HOUR),{app:a,button}=e;
 button('speed:1');a.step(1000);
 assert.equal(a.state.day,0);assert.equal(a.ops.length,0);
 close(a.hour*HOUR,DAY-.25);
 a.step(250);assert.equal(a.state.day,1,'exact midnight did not settle');
 close(a.hour*HOUR,0);clockText(e,'00:00:00');
 a.step(1500);close(a.hour*HOUR,1.5);clockText(e,'00:00:01');
 const p=checkPacket(e);
 assert.equal(p.events.length,1);assert.equal(p.events[0][0],'wait');
 assert.equal(p.events[0][1],1);assert.equal(p.events[0][2],0);
 assert(Number.isFinite(p.events[0][5])&&p.events[0][5]>=0&&p.events[0][5]<24);
 assert.equal(p.speed,1);a.openPacket(p);close(a.hour*HOUR,1.5);
 a.step(500);close(a.hour*HOUR,2,'fraction was lost after reloading');
 const prior=absolute(a);button('act:work:');
 close(absolute(a)-prior,a.Sim.actions.work.days*DAY,'calendar double-charged an explicit action');
 const worked=checkPacket(e);assert.equal(worked.events.at(-1)[0],'work');
 close(worked.events.at(-1)[5]*HOUR,2,'wrong start time on a timed action');
 assert.equal(worked.events.at(-1)[2],1);
 button('fork:1');assert.equal(a.state.day,1);close(a.hour*HOUR,2);
 assert.equal(checkPacket(e).digest,p.digest);
 console.log('PASS sub-second midnight, fractional save, action duration, replay and branching.')
}
function end(){
 const e=at(24-1/HOUR),{app:a,button,press}=e;
 button('wait:35999');if(a.modal)press('Escape');
 assert.equal(a.state.day,a.Sim.END-1);button('speed:1000');a.step(250);
 assert.equal(a.state.day,a.Sim.END);assert.equal(a.speed,0);
 const done=checkPacket(e);if(a.modal)press('Escape');
 press('KeyP');a.step(2000);
 assert.equal(a.speed,0,'keyboard restarted a completed century');
 assert.equal(a.state.day,a.Sim.END);
 close(a.hour*HOUR,done.clock*HOUR,'completed century clock moved');
 const later=checkPacket(e);assert.equal(later.digest,done.digest);assert.deepEqual(later.events,done.events);
 assert.equal(later.speed,0);a.openPacket(later);assert.equal(a.speed,0);
 console.log('PASS century boundary remains locked after P, reload and more frames.')
}
for(const test of [rates,pauseBoundaries,entries,calendar,midnight,end])test();
