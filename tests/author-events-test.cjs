'use strict';
const assert=require('node:assert/strict'),{openStore}=require('../server/store.cjs'),{valid}=require('../worlds/validate.cjs'),M=require('../server/model.cjs'),pack=require('../worlds/author-example.json'),{build}=require('../training/export.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'hy-author-')),file=path.join(dir,'world.sqlite');
assert(valid(pack).ok);
for(const change of [p=>p.events[0].choices[0].action='shell',p=>p.events[0].choices[0].reward=99,p=>p.events[0].trainingPermission='auto',p=>p.events[0].choices.pop(),p=>p.events[0].trigger.fromDay=-1,p=>p.events[0].id='constructor']){
 const p=structuredClone(pack);change(p);assert(!valid(p).ok);
}
const corpus=build();assert(!Object.values(corpus).flat().some(r=>r.input?.worldPack===pack.id||r.group==='silent-bell'||r.group==='shared-map'));
let store=openStore(file);
try{
 const root=store.create({pack,seed:7}),id=root.id;
 let w=store.snapshot(id,3);assert.equal(w.authorStories.length,2);assert.equal(w.global.namedDocumented.length,0);assert.equal(w.global.population.total,4000000);assert.equal(store.stories(id,3).length,0);
 assert.equal(store.snapshot(id,2).authorStories.length,0);
 const choose=(eventId,choiceId,commandId,region=3)=>store.mutate(id,{kind:'story-choice',eventId,choiceId,commandId,region,expectedRevision:w.revision});
 assert.throws(()=>choose('silent-bell','help','wrong-region',2),/未触发/);assert.throws(()=>choose('silent-bell','hack','wrong-choice'),/不存在/);
 const start=w;w=choose('silent-bell','pause','paused');assert.deepEqual(w.effect.delta,{food:0,coins:0,day:0});assert.equal(w.day,start.day);assert.deepEqual(w.state,start.state);
 assert.throws(()=>choose('silent-bell','help','repeat'),/已经结算/);
 const expected=M.Sim.create(M.config({pack,seed:7}));M.Sim.act(expected,'explore','');
 w=choose('shared-map','survey','explore');assert.equal(w.state.food,expected.food);assert.equal(w.day,expected.day);assert.equal(w.state.coins,expected.coins);
 assert(w.authorStories.every(s=>s.completed));
 const hash=w.stateHash;const branch=store.fork(id,{expectedRevision:w.revision,commandId:'fork',label:'另一种地图'});assert.deepEqual(store.snapshot(branch.id,3).authorStories,w.authorStories);
 store.close();store=openStore(file);assert.equal(store.snapshot(id,3).stateHash,hash);assert.deepEqual(store.snapshot(id,3).authorStories,w.authorStories);
 const history=store.create({era:'tang'});assert.equal(store.snapshot(history.id,3).authorStories.length,0);
 console.log(JSON.stringify({unseenWorld:pack.id,unseenEvents:2,invalidRejected:true,abstainNoCost:true,serverRuleParity:true,persisted:true,fork:true,excludedFromTraining:true}));
}finally{store.close();fs.rmSync(dir,{recursive:true,force:true})}
