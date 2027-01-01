'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),EDH=require('../server/epigraphy.cjs'),G=require('../server/global.cjs'),M=require('../server/model.cjs'),{splitPlan,keys}=require('../training/export-edh.cjs'),{createServer}=require('../server/http.cjs');
const meta=EDH.metadata(),s=meta.stats;assert.equal(meta.license,'CC-BY-SA-4.0');assert.equal(s.sourcePersonReferences,87329);assert.equal(s.nameAttestations+s.excludedUnnamedReferences,s.sourcePersonReferences);
assert.equal(s.inscriptions,s.matchedInscriptionRecords+s.missingInscriptionRecords);assert.equal(s.nameAttestations,s.matchedPersonAttestations+s.missingPersonAttestations);
assert(s.datedAndLocatedPersonAttestations>60000&&s.datedAndLocatedPersonAttestations<=s.nameAttestations);assert(s.xmlLicense3Inscriptions+s.xmlLicense4Inscriptions===s.matchedInscriptionRecords);
const initial=EDH.inscription('HD000001');assert(initial.metadataMatched);assert.deepEqual([initial.date.from,initial.date.to],[71,130]);assert(initial.objectOrigin.some(p=>p.name.includes('Cumae')));
assert.equal(initial.people.length,3);assert(initial.people.some(p=>p.names[0].name==='Nonia Optata'));assert(initial.sourceFile.endsWith('/inscriptions/1/1/HD000001.xml'));assert(initial.people.every(p=>p.populationAdmission===false));
assert.equal(EDH.search({q:'Nonia Optata',limit:20}).records[0].attestationId,'HD000001/1');assert.equal(EDH.search({q:'HD000001/1',year:100,limit:1}).total,1);assert.equal(EDH.search({q:'HD000001/1',year:150,limit:1}).total,0);
assert.throws(()=>EDH.search({year:0}));assert.throws(()=>EDH.search({limit:201}));assert.throws(()=>EDH.search({q:'a'.repeat(101)}));assert.throws(()=>EDH.inscription('../data'));
assert.equal(EDH.search({limit:1}).total,s.nameAttestations);
const plan=splitPlan(),groups=new Map(),linkGroups=new Map(),counts={train:0,validation:0,test:0};let n=0,objects=0;
for(const r of EDH.records()){
 const {group,split}=plan.split(r.inscriptionId);objects++;assert.equal(groups.get(group)??split,split);groups.set(group,split);
 for(const p of r.people){assert.equal(p.populationAdmission,false);assert(p.names.length&&p.names.every(n=>n.name.length));counts[split]++;n++;for(const key of keys(p)){assert.equal(linkGroups.get(key)??split,split);linkGroups.set(key,split)}}
}
assert.equal(n,s.nameAttestations);assert.equal(objects,s.inscriptions);assert.equal(groups.size,plan.groups);assert.equal(linkGroups.size,plan.explicitLinkKeys);assert(Object.values(counts).every(x=>x>0));assert.equal(G.registry(M.ChronicleLives).length,419);
const d=fs.mkdtempSync(path.join(os.tmpdir(),'hy-edh-'));let server;
(async()=>{server=createServer(path.join(d,'world.sqlite'));await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 async function req(p,body,status=200){const r=await fetch(base+p,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,status);return r.json()}
 const md=await req('/v1/historical-attestations/metadata');assert.equal(md.stats.nameAttestations,n);assert.deepEqual(await req('/v1/historical-attestations/HD000001'),initial);
 const result=await req('/v1/historical-attestations?q=HD000001%2F1&year=100&limit=1');assert.equal(result.total,1);assert.equal(result.records[0].populationAdmission,false);
 await req('/v1/historical-attestations?limit=201',undefined,400);await req('/v1/historical-attestations/HD999999',undefined,404);
 const world=await req('/v1/worlds',{era:'tang',seed:1},201),basePop=G.base(618);assert.equal(world.global.population.total,basePop.total);assert.equal(world.global.namedDocumented.length,14);assert.equal(world.global.population.reservedHistorical,14);
 console.log(JSON.stringify({attestations:n,objects,matched:s.matchedPersonAttestations,datedLocated:s.datedAndLocatedPersonAttestations,linkedGroups:groups.size,explicitLinkKeys:linkGroups.size,counts,actualHTTP:true,restrictedPopulation:true}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(server)await new Promise(r=>server.close(r));fs.rmSync(d,{recursive:true,force:true})});
