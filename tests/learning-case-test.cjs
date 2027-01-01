'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const L=Function(fs.readFileSync(path.join(__dirname,'../src/core/contact-world.js'),'utf8')+';return LearningCases')();
const s={config:{seed:618},day:100};
assert.equal(L.choose(s,'tang-628-drought'),'water');
assert.equal(L.choose(s,'pouch'),'mystery');
for(const kind of ['water','paper','salt','ice','energy','logic','mystery','society','mind','language','classics','classical','biology','medicine','geography','astronomy','history','economy']){
 for(let day=0;day<100;day++){
  const state={config:{seed:618},day};
  const q=L.create(state,kind,1,'fictional');
  assert.deepEqual(q,L.create(state,kind,1,'fictional'));
  assert(Number.isInteger(q.answer)&&q.answer>=0);
  assert(L.grade(q,q.answer).correct);
  assert.equal(L.grade(q,q.answer+1).correct,false);
  assert.equal(L.grade(q,q.answer).reward,null);
 }
}
const ethical=L.create(s,'ethics',0,'fictional');for(let i=0;i<3;i++){const r=L.grade(ethical,i);assert(r.valid&&r.reflection&&!r.correct&&!r.proposedAction)}
assert.equal(L.choose(s,'epidemic'),'medicine');
console.log('PASS: 1800 deterministic story-linked cases plus open ethics choices; feedback and no autonomous rewards.');
