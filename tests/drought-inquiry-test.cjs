'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../src/core');
const source=['math','history','counsel','court','chronicle','simulation','contact-world'].map(n=>fs.readFileSync(path.join(root,n+'.js'),'utf8')).join('\n');
const {Sim,C,D}=Function(source+';return {Sim,C:Chronicle,D:DroughtInquiry}')();
const config={era:'tang',year:618,seed:618729,worldVersion:1,contextVersion:1,role:'ruler',environment:'都城',lat:34.26,lon:108.94,memory:true,system:'经世与礼仪'};
function begin(){const s=Sim.create(config),e=C.catalog(s.config).find(e=>e.id===D.eventId);Sim.act(s,'observe');Sim.advance(s,e.day-4);return {s,e}}
const {s,e}=begin(),snapshot=structuredClone(s),q=D.create(s,e);
assert.deepEqual(s,snapshot);assert.equal(q.clues.length,3);assert.equal(q.answer,q.households*q.share);
assert(D.answer(q,q.answer));assert(!D.answer(q,q.answer+1));assert(!D.answer(q,''));assert.deepEqual(s,snapshot);
assert.equal(D.create(s,null),null);
const arg=e.id+'/relief';assert.equal(Sim.cost(s,'dispatch',arg),'');Sim.act(s,'dispatch',arg);
assert.equal(s.day,snapshot.day+2);assert.equal(s.coins,snapshot.coins-2);assert.equal(s.food,snapshot.food-1);assert.equal(s.chronicle.proposals.filter(p=>p.id===e.id).length,1);
const before=structuredClone(s);assert(Sim.cost(s,'dispatch',arg));Sim.act(s,'dispatch',arg);assert.deepEqual(s,before);
const again=begin().s;Sim.act(again,'dispatch',arg);assert.deepEqual(again,s);
console.log('PASS: read-only fictional evidence, linked historical choice, one-time transaction, deterministic replay.');
