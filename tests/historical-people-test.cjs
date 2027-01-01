'use strict';
const assert=require('node:assert/strict'),People=require('../server/people.cjs'),G=require('../server/global.cjs'),M=require('../server/model.cjs');
const d=People.metadata();assert.equal(d.total,102426);assert.equal(d.pantheonCandidates,9724);assert.equal(d.wikidataCandidates,100682);assert.equal(d.overlap,7980);assert.equal(d.dateConflicts,2220);assert.equal(d.total,d.pantheonCandidates+d.wikidataCandidates-d.overlap);assert.equal(d.sourceRows,126582);assert.equal(d.license,'CC-BY-SA-4.0');assert(d.checkedWikidataHuman>=200&&d.reviewableActivity>=3);
let ids=new Set();for(let offset=0;offset<d.total;offset+=200)for(const p of People.search({limit:200,offset}).records){assert(!ids.has(p.qid));ids.add(p.qid);assert.equal(p.influenceStatus,'not-established');assert(p.deathYear-p.birthYear-(p.birthYear<0&&p.deathYear>0)<=120);assert(p.birthYear&&p.deathYear)}
assert.equal(ids.size,d.total);assert.equal(People.person("Q1048").wikidataCandidate.birthYear,-100);assert.equal(People.person("Q6095239").documentedScopeId,"hist-yax24-balam");assert.equal(People.person("Q4604").wikidataCandidate.birthYear,-551);assert(People.person("Q1048").wikidataCandidate.occupations.some(o=>o.qid==="Q82955"));
assert.equal(People.countAt(618),People.search({year:618,limit:1}).total);assert(People.search({year:618,q:'Q9701'}).records.some(x=>x.qid==='Q9701'));assert(People.person('Q9701').wikidata.labels.zh);assert.equal(People.person('Q999999999'),null);assert.throws(()=>People.search({year:0}));assert.throws(()=>People.search({limit:201}));
const figures=G.registry(M.ChronicleLives);assert.equal(figures.length,419);assert.equal(G.registry(M.ChronicleLives,1).length,204);
assert(G.atYear(M.ChronicleLives,618).some(p=>p.id==='hist-sasanian-khusrau2'));assert(!G.atYear(M.ChronicleLives,590).some(p=>p.id==='hist-byzantine-justinian1'));
assert(G.atYear(M.ChronicleLives,475).some(p=>p.id==='hist-byzantine-zeno'));assert(!G.atYear(M.ChronicleLives,695+1).some(p=>p.id==='hist-byzantine-justinian2'));assert(G.atYear(M.ChronicleLives,706).some(p=>p.id==='hist-byzantine-justinian2'));
const cov=G.coverage(M.ChronicleLives,M.starts);assert.equal(cov.attestedPersons,20);assert.equal(cov.groups.find(g=>g.era==="han").cells.find(c=>c.region==="Africa").attestations,2);assert.equal(cov.groups.find(g=>g.era==="tang").cells.find(c=>c.region==="North America").attestations,5);assert.equal(cov.groups.find(g=>g.era==="ming").cells.find(c=>c.region==="South America").attestations,2);assert(G.atYear(M.ChronicleLives,709).some(p=>p.id==="hist-yax24-xook"));assert(!G.atYear(M.ChronicleLives,708).some(p=>p.id==="hist-yax24-xook"));
assert.equal(cov.groups.find(g=>g.era==='tang').cells.find(c=>c.region==='North America').persons,9);
assert.equal(People.person('Q371384').documentedScopeId,'hist-maya-pakal-i');
assert.equal(People.person('Q7960729').documentedScopeId,'hist-maya-lady-six-sky');
assert(G.atYear(M.ChronicleLives,716).some(p=>p.id==='hist-pn-kan-mo-te'));
assert(!G.atYear(M.ChronicleLives,715).some(p=>p.id==='hist-pn-kan-mo-te'));
assert(G.atYear(M.ChronicleLives,546).some(p=>p.id==='hist-pprinc154-praous'));
assert(!G.atYear(M.ChronicleLives,547).some(p=>p.id==='hist-pprinc154-praous'));
assert.equal(new Set(figures.filter(p=>p.qid).map(p=>p.qid)).size,figures.filter(p=>p.qid).length);
console.log(JSON.stringify({candidates:d.total,peopleChecked:d.checkedWikidataHuman,activityEvidence:d.reviewableActivity,verifiedScopes:figures.length,at618:People.countAt(618)}))
