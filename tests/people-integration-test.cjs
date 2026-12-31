'use strict';
// End-to-end street memory, rumour origin, save, fork and contact identity.
const assert=require('node:assert/strict');
const {localRun,fitCurrentCheck}=require('./social-integration.cjs');
function history(){
 const {app,button,snapshot,press,content}=localRun();
 const start=snapshot();
 button('signal:greet:p0');
 app.apply('observe');
 const beforeEvent=snapshot();
 app.go(.63,10.6,.28);app.frame(3);button('pouch:take');button('pouch:return');
 assert.equal(app.level.lost.status().phase,'returned');
 const owner=app.level.folks.find(f=>f.id==='p5');
 assert(app.level.recollections.describe(owner).some(e=>e.code===20&&!e.hops));
 // Run real paths and exchanges, with no calls to share() and no artificial
 // route coordinates. Other people may only learn from a real pair.
 const heard=()=>app.level.folks.filter(f=>app.level.recollections.describe(f).some(e=>e.hops));
 for(let i=0;i<48&&!heard().some(f=>app.level.recollections.describe(f).some(e=>e.hops===2));i++)app.frame(60);
 const reports=heard().flatMap(f=>app.level.recollections.describe(f).filter(e=>e.hops));
 assert(reports.some(e=>e.hops===1)&&reports.some(e=>e.hops===2));
 assert(reports.every(e=>e.source&&e.origin&&e.hops<=2));
 assert.equal(app.packet().digest,beforeEvent.digest);
 press('KeyQ');assert.match(content(),/位街坊听说过你的事/);button('close');
 const saved=snapshot(),memo=saved.recollections;
 assert(memo&&memo.people.length>=3);
 app.openPacket(saved);assert.deepEqual(snapshot().recollections,memo);
 app.apply('work');
 const afterWork=snapshot();assert(afterWork.street.points.at(-1)[7]);
 const corrupt=structuredClone(afterWork);
 corrupt.street.points.at(-1)[7].people[0][1][0]=999;
 assert.throws(()=>app.verify(fitCurrentCheck(app,corrupt)),/街坊/);
 const future=structuredClone(saved);
 future.recollections.people[0][1][1]=36001;
 app.openPacket(fitCurrentCheck(app,future));
 assert.deepEqual(snapshot(),afterWork);
 button('fork:1');assert.deepEqual(snapshot().recollections,memo);
 button('fork:0');
 assert.equal(app.packet().digest,start.digest);
 assert.equal(app.level.lost.status().phase,'inactive');
 assert(!app.level.recollections.describe('p5').some(e=>e.code===20));
 const legacy=structuredClone(saved);delete legacy.check;delete legacy.recollections;delete legacy.street;
 app.openPacket(legacy);
 assert.equal(app.packet().recollections,undefined);assert.equal(app.level.lost.status().phase,'returned');
 console.log('PASS: '+reports.length+' secondhand reports including a two-hop exchange. Saved, forked and legacy accounts agree.')
}
function portraits(){
 const {app,button,el,press,snapshot}=localRun();
 button('portraitTour');
 const face=()=>el('portraitName').textContent,caption=()=>el('portraitFamily').textContent;
 const who=face(),hour=app.hour,people=app.level.folks.map(f=>[f.name,f.job,f.traits.age]),before=snapshot();
 assert.match(who,/苏婉简.+37 岁/);
 for(let i of [30,50,100]){
  button('portrait:year:'+i);app.frame();
  assert.equal(el('familyYear').value,i);
  if(i===30)assert.match(face(),/苏婉简.+67 岁/);
  if(i>30)assert(!face().includes('婉简'));
  assert(caption().includes('第 '+(i===30?1:i===50?2:3)+' 代'))
 }
 assert.equal(app.hour,hour);assert.equal(app.state.day,0);
 assert.deepEqual(app.level.folks.map(f=>[f.name,f.job,f.traits.age]),people);
 assert.deepEqual(snapshot().events,before.events);assert.equal(snapshot().digest,before.digest);
 button('portrait:year:0');assert.equal(face(),who);
 button('portrait:year:1000');assert.equal(face(),who);
 for(let i=0;i<8;i++)button('portrait:next');
 assert.match(face(),/孩童/);
 button('portrait:year:15');assert(!face().includes('孩童'));
 press('Escape');assert.equal(app.person.name,people[0][0]);
 button('close');
 console.log('PASS: three generations, childhood progression and isolated preview state.')
}
history();portraits();
