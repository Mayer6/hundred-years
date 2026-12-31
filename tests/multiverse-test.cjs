'use strict';
const assert=require('node:assert/strict'),{openStore}=require('../server/store.cjs'),{valid}=require('../worlds/validate.cjs');
const myth=require('../worlds/myth-example.json'),fiction=require('../worlds/fiction-example.json'),history=require('../worlds/history-example.json'),{build}=require('../training/export.cjs');
assert(valid(fiction).ok&&valid(history).ok&&valid(myth).ok);
assert(!valid({...history,sources:{}}).ok);
assert(!valid({...fiction,dimension:'counterfactual'}).ok);
assert(!valid({...fiction,run:'exec'}).ok);
assert(!valid({...fiction,storyPatterns:['not-reviewed']}).ok);
const s=openStore(':memory:');
try{
 const parent=s.create({pack:history,seed:618729});assert.equal(parent.dimension,'history');assert.equal(parent.packId,history.id);
 const p=s.mutate(parent.id,{kind:'sight',expectedRevision:0,commandId:'sight',region:3,camera:{x:0,y:1.6,z:3,yaw:0,pitch:0,focal:1.2,aspect:1.5}});
 const old=s.contacts(parent.id);
 const branch=s.fork(parent.id,{expectedRevision:p.revision,commandId:'fork-a',label:'粮仓另一条路'});
 assert.equal(branch.dimension,'counterfactual');assert.equal(branch.revision,0);assert.equal(branch.lineage.parent,parent.id);assert.equal(branch.lineage.hash,p.stateHash);assert.deepEqual(s.contacts(branch.id),old);
 const again=s.fork(parent.id,{expectedRevision:p.revision,commandId:'fork-a',label:'粮仓另一条路'});assert.equal(again.id,branch.id);
 const p2=s.mutate(branch.id,{kind:'act',action:'relief',expectedRevision:0,commandId:'relief'});
 assert.equal(p2.state.food,branch.state.food-4);assert.equal(s.snapshot(parent.id).stateHash,p.stateHash);
 assert.equal(s.snapshot(parent.id).revision,p.revision);assert.notEqual(p2.stateHash,p.stateHash);
 // Repeated encounters become a progressively more concrete individual,
 // without new identity or reroll of earlier details.
 const chosen=old[0].id,actor=()=>s.scene(branch.id,3,0).actors.find(a=>a.id===chosen),cam=()=>{const a=actor();return {x:a.x,y:1.6,z:a.z+1.5,yaw:0,pitch:0,focal:2.5,aspect:.5}};
 let version=p2.revision;
 const seenAgain=s.mutate(branch.id,{kind:'sight',commandId:'see-again',expectedRevision:version,region:3,camera:cam()});version=seenAgain.revision;
 const concrete=s.contacts(branch.id).find(q=>q.id===chosen);assert.equal(concrete.detailLevel,2);assert.equal(concrete.encounters,2);
 for(let i=0;i<4;i++){const q=s.mutate(branch.id,{kind:'talk',commandId:'deep-talk-'+i,expectedRevision:version,personId:chosen,camera:cam()});version=q.revision}
 const deeper=s.contacts(branch.id).find(q=>q.id===chosen);assert.equal(deeper.detailLevel,4);assert.equal(deeper.talks,4);assert.deepEqual(deeper.details.temperament,concrete.details.temperament);assert.deepEqual(deeper.genome,concrete.genome);assert(deeper.details.household&&deeper.memories.filter(x=>x.kind==='talk').length===4);
 assert.equal(s.snapshot(parent.id).stateHash,p.stateHash);
 assert.throws(()=>s.fork(parent.id,{expectedRevision:0,commandId:'bad',label:'冲突'}),/父时间线已更新/);
 const imaginary=s.create({pack:fiction,seed:23});assert.equal(imaginary.dimension,'fiction');assert.equal(imaginary.global.population.total,24000000);assert.equal(imaginary.global.namedDocumented.length,0);assert.equal(imaginary.population.reference,null);
 assert(imaginary.global.population.source.includes('作者设定'));
 const ideas=s.stories(imaginary.id);assert(ideas.every(x=>fiction.storyPatterns.some(p=>x.id.startsWith(p+'-'))));
 const mythical=s.create({pack:myth,seed:7});assert.equal(mythical.dimension,'myth');assert.equal(mythical.global.population.total,8000000);assert.equal(mythical.global.namedDocumented.length,0);
 const fp=s.fork(imaginary.id,{expectedRevision:0,commandId:'fork-fiction',label:'群岛的另一条分支'});assert.equal(fp.dimension,'fiction');assert.equal(fp.lineage.parent,imaginary.id);
 const data=build();assert.equal(data.fiction.length,24);assert.equal(data.fiction.filter(r=>r.input.dimension==='fiction').length,12);assert.equal(data.fiction.filter(r=>r.input.dimension==='myth').length,12);assert(data.fiction.every(r=>{const pack=r.input.dimension==='fiction'?fiction:myth;return r.input.population.total===pack.population.total&&r.input.documentedScopeIds.length===0&&pack.storyPatterns.includes(r.group)}));
 console.log(JSON.stringify({history:parent.id!==branch.id,counterfactualBranch:true,isolatedParent:true,fictionWorld:true,mythWorld:true,fictionFork:true,progressiveDetail:deeper.detailLevel,fictionTrainingRows:data.fiction.length}));
}finally{s.close()}
