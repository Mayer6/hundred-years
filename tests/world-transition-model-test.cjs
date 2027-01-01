'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{createServer}=require('../server/http.cjs'),R=require('../training/transition.cjs'),F=require('../training/fit-world-baseline.cjs');
const fixture=require('../training/models/transition-ridge-v1.json'),portable=require('../training/models/transition-ridge-v1-portable.json');
(async()=>{
 const report=R.report();assert(report.accepted);assert(report.training.scenarios>=2000);
 for(const k of ['history','world']){const {model,actionMeanBaseline}=report.metrics[k];assert(model.normalizedMAE<actionMeanBaseline.normalizedMAE);assert.equal(model.unsupported,0);assert(model.topUtilityMatch>actionMeanBaseline.topUtilityMatch)}
 const regenerated=F.fit();const {fitMs,...artifact}=regenerated;
 // Only raw feature-array digests may differ across libm/CPU builds.
 // Every coefficient, expectation, metric, count, split and label remains exact.
 const omitRawHashes=x=>{const a=JSON.parse(JSON.stringify(x));for(const v of Object.values(a.splits))delete v.sha256;return a};
 const rawArtifactExact=JSON.stringify(artifact)===JSON.stringify(fixture);
 assert.deepEqual(omitRawHashes(artifact),omitRawHashes(fixture),'all numerical model results and split metadata must match exactly');
 assert.deepEqual(F.portableSplitHashes(),portable.splits,'canonical corpus at 12 decimals must match across runtimes');
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'hy-transition-test-')),server=createServer(path.join(folder,'test.sqlite'));
 try{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 async function req(u,body){const r=await fetch(base+u,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert(r.ok);return r.json()}
 assert.deepEqual(await req('/v1/transition-model'),report);
 for(const body of [{era:'tang',seed:990001,role:'artisan'},{pack:require('../worlds/myth-example.json'),seed:1090001,role:'poor'}]){
  const world=await req('/v1/worlds',body),route='/v1/worlds/'+world.id,normal=await req(route+'/stories?region=3'),stories=await req(route+'/stories?region=3&diagnostic=1');assert(normal.every(s=>s.preview.source==='exact-rule-snapshot'&&s.preview.executed===false&&!s.modelPreview));assert(stories.length>=2);
  for(const story of stories){const preview=story.modelPreview;assert(preview);assert.equal(preview.modelId,report.id);const actions=story.output.choices.filter(c=>c.available).map(c=>c.action).sort();
   for(const style of ['survival','community']){assert.deepEqual(preview.ranking[style].map(x=>x.action).sort(),actions);assert(preview.ranking[style].some(x=>x.action==='abstain'))}
   assert(preview.predictions.every(r=>Object.values(r.estimatedDelta).every(Number.isFinite)));
   assert(Object.values(preview.predictions.find(x=>x.action==='abstain').estimatedDelta).every(x=>x===0))
  }
  assert.deepEqual(await req(route),world,'model preview cannot commit any state');
  const changed=await req(route+'/commands',{kind:'act',action:'observe',commandId:'confirm',expectedRevision:0});assert.equal(changed.revision,1);
 }
 console.log(JSON.stringify({trainedExamples:report.training.feasibleChoices,holdoutHistory:report.heldOut.history.scenarios,holdoutWorld:report.heldOut.world.scenarios,historyTopUtilityMatch:report.metrics.history.model.topUtilityMatch,worldTopUtilityMatch:report.metrics.world.model.topUtilityMatch,modelId:report.id,fitMs,rawArtifactExact,portableCorpusExact:true,numericModelExact:true,realHTTP:true,readOnlyProposals:true}))
 }finally{await new Promise(resolve=>server.close(resolve));fs.rmSync(folder,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
