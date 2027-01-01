'use strict';
const assert=require('node:assert/strict'),{make}=require('./social-integration.cjs');
const e=make(),a=e.app;e.button('enter');assert.equal(a.state.config.playRulesVersion,1);assert.equal(a.speed,1);const pos=[a.cam.x,a.cam.z],startDay=a.state.day,h=a.hour;
for(const cmd of ['speed:1000','speed:0','wait:1','hour:22','finish','historyJump:event:tang-628-drought']){e.button(cmd);assert.equal(a.state.day,startDay,cmd);assert.equal(a.speed,1,cmd);assert.equal(a.hour,h,cmd)}
e.button('go:2');assert.deepEqual([a.cam.x,a.cam.z],pos);assert(a.nav);e.button('city:go:w1-4');assert.deepEqual([a.cam.x,a.cam.z],pos);assert(a.nav);
e.button('time');assert(!/data-do="(?:speed:|wait:|hour:|finish)/.test(e.content()));e.button('close');
a.apply('observe');const initial=a.state.day,cash=a.state.coins;
a.apply('work');assert.equal(a.state.day,initial);assert.equal(a.state.coins,cash);assert(a.state.liveAction);assert.equal(a.ops.at(-1)[0],'live-start');assert.equal(a.verify(e.snapshot()).liveAction.dueAt,a.state.liveAction.dueAt);
a.step(1000);assert(a.state.liveAction);assert.equal(a.state.day,initial);assert.equal(a.state.counts.work,undefined);
// Artificial test clock only: three complete days of actual elapsed time.
a.step(3*86400*1000-1000);assert.equal(a.state.day,initial+3);assert.equal(a.state.counts.work,1);assert(!a.state.liveAction);assert.equal(a.ops.at(-1)[0],'live-complete');assert.deepEqual(a.verify(e.snapshot()),a.state);
console.log('PASS new normal journey: fixed clock, wait/finish/hours blocked, navigation no teleport, timed work without skip, replay durable.');
// Existing archive with old non-strict events can be reopened, but the
// running journey uses the current policy; no need to rewrite history.
const old=make();old.app.start();old.app.apply('wait',7);const packet=old.snapshot();assert.equal(old.app.state.day,7);const reload=make();reload.app.openPacket(packet);assert.equal(reload.app.state.day,7);assert.equal(reload.app.speed,1);reload.button('wait:1');assert.equal(reload.app.state.day,7);assert.deepEqual(reload.app.verify(reload.snapshot()),reload.app.state);
// Dead-only finish: no simulated acceleration before death; once dead,
// one command advances exactly to the century endpoint.
const death=make();death.button('enter');const p=death.app;p.step(80*360*86400*1000);assert(p.state.dead);const before=p.state.day;assert(before<36000);death.button('wait:1');assert.equal(p.state.day,before);death.button('finish');death.button('wait:'+(36000-before));assert.equal(p.state.day,36000);assert.equal(p.verify(death.snapshot()).day,36000);
const lab=make();lab.app.start();lab.button('tour:8');assert(lab.app.demo);assert.equal(lab.app.Research.active,false);const labPacket=lab.snapshot();assert.equal(labPacket.labOnly,true);const openLab=make();openLab.app.openPacket(labPacket);assert(openLab.app.demo);assert.equal(openLab.app.Research.active,false);
console.log('PASS old save reopen locks acceleration, dead-only exact century, isolated lab save and no study collection.');
const crop=make();crop.button('enter');const f=crop.app;f.apply('observe');f.apply('farm');assert.equal(f.level.crop().stage,'fallow');f.step(6*86400000);assert.equal(f.state.day,6);assert.equal(f.state.counts.farm,1);assert.equal(f.level.crop().stage,'sown');assert.equal(f.Sim.liveResult(f.ops.at(-1)[1]).id,'farm');assert.deepEqual(f.verify(crop.snapshot()),f.state);
console.log('PASS live farming completion drives field visuals from the actual completion day.');
