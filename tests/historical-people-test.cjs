'use strict';
const assert=require('node:assert/strict'),People=require('../server/people.cjs'),G=require('../server/global.cjs'),M=require('../server/model.cjs');
const d=People.metadata();assert.equal(d.total,9724);assert.equal(d.sourceRows,126582);assert.equal(d.license,'CC-BY-SA-4.0');assert(d.checkedWikidataHuman>=200&&d.reviewableActivity>=3);
let ids=new Set();for(let offset=0;offset<d.total;offset+=200)for(const p of People.search({limit:200,offset}).records){assert(!ids.has(p.qid));ids.add(p.qid);assert.equal(p.influenceStatus,'not-established');assert(p.deathYear-p.birthYear-(p.birthYear<0&&p.deathYear>0)<=120);assert(p.birthYear&&p.deathYear)}
assert.equal(ids.size,d.total);
assert.equal(People.countAt(618),People.search({year:618,limit:1}).total);assert(People.search({year:618,q:'Q9701'}).records.some(x=>x.qid==='Q9701'));assert(People.person('Q9701').wikidata.labels.zh);assert.equal(People.person('Q999999999'),null);assert.throws(()=>People.search({year:0}));assert.throws(()=>People.search({limit:201}));
const figures=G.registry(M.ChronicleLives);assert.equal(figures.length,176);
assert(G.atYear(M.ChronicleLives,618).some(p=>p.id==='hist-sasanian-khusrau2'));assert(!G.atYear(M.ChronicleLives,590).some(p=>p.id==='hist-byzantine-justinian1'));
assert(G.atYear(M.ChronicleLives,475).some(p=>p.id==='hist-byzantine-zeno'));assert(!G.atYear(M.ChronicleLives,695+1).some(p=>p.id==='hist-byzantine-justinian2'));assert(G.atYear(M.ChronicleLives,706).some(p=>p.id==='hist-byzantine-justinian2'));
console.log(JSON.stringify({candidates:d.total,peopleChecked:d.checkedWikidataHuman,activityEvidence:d.reviewableActivity,verifiedScopes:figures.length,at618:People.countAt(618)}))
