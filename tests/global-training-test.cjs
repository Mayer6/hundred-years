'use strict';
const assert=require('node:assert/strict'),G=require('../server/global.cjs'),M=require('../server/model.cjs');
const {build}=require('../training/export.cjs'),{story,patterns}=require('../training/story-patterns.cjs');
let years=0;for(const [era,[start]] of Object.entries(M.starts))for(let d=0;d<=36000;d+=360){
 const c=M.config({era,seed:1}),year=M.Chronicle.yearAt(c,d),base=G.base(year);
 assert(base&&base.total>1000000);assert.equal(Object.values(base.regions).reduce((a,b)=>a+b,0),base.total);
 const known=G.atYear(M.ChronicleLives,year),part=G.partition(year,1000000,18,known);
 assert.equal(part.distinctPersonModel+part.background,part.total);
 assert.equal(part.regional.reduce((a,b)=>a+b.activatedOrdinary+b.reservedHistorical+b.unactivatedLocal+b.outerCohort,0),part.total);
 assert.equal(part.regional.length,6);years++;
}
assert.equal(years,606);assert.equal(G.base(0),null);
for(const a of G.hyde.rows)assert.equal(G.base(a.year).total,a.total);
const tang=G.partition(618,1000000,22,G.atYear(M.ChronicleLives,618));assert(tang.total>270000000&&tang.total<280000000);
assert.notEqual(tang.total,tang.comparison.total);assert.equal(G.edge('disconnected',tang.distantBackground,1,'a','unknown').modeledExposure,0);
for(let n=0;n<50;n++){const e=G.edge('trade-asia',tang.regional[0].outerCohort,n,'trade','Asia');assert(Number.isInteger(e.modeledExposure));assert(e.modeledExposure>=0&&e.modeledExposure<=e.populationBase);assert.deepEqual(G.edge('trade-asia',tang.regional[0].outerCohort,n,'trade','Asia'),e)}
assert(!G.tradeRoutes(-1000).length);assert(G.tradeRoutes(1410).some(x=>x.region==='Africa'));assert(!G.tradeRoutes(1390).some(x=>x.region==='Africa'));
const figures=G.registry(M.ChronicleLives);assert(figures.length>=175);assert.equal(new Set(figures.map(x=>x.id)).size,figures.length);assert.equal(new Set(figures.map(x=>x.name)).size,figures.length);assert(figures.every(x=>x.windows.length&&x.windows.every(w=>w.geography&&w.channel&&w.evidence)));
const corpus=build();assert.equal(corpus.train.length,480);assert.equal(corpus.validation.length,120);assert.equal(corpus.test.length,120);assert(corpus.evidence.length>=70);
const groups=new Set(),seeds=new Set();for(const split of ['train','validation','test']){
 const here=new Set(corpus[split].map(row=>row.group)),localSeeds=new Set(corpus[split].map(row=>row.id.split('-').at(-2)));
 for(const group of here){assert(!groups.has(group));groups.add(group)}
 for(const seed of localSeeds){assert(!seeds.has(seed));seeds.add(seed)}
 for(const row of corpus[split]){assert.equal(row.sourceType,'original-motif');assert(row.constraints.noAutonomousMutation);assert(row.input.population.total>0);assert(row.output.choices.at(-1).action==='abstain');assert(Object.values(row.output.choices.at(-1).effect).every(x=>x===0));}
}
const s=M.Sim.create(M.config({seed:45})),before=structuredClone(s),ex=story(s,M,patterns[0]);assert.deepEqual(s,before);
for(const c of ex.output.choices.filter(c=>c.available&&c.action!=='abstain')){const copy=structuredClone(s);M.Sim.act(copy,c.action,'');assert.equal(c.effect.food,copy.food-s.food);assert.equal(c.effect.day,copy.day-s.day)}
console.log(JSON.stringify({years,continents:6,worldAt618:tang.total,figures:figures.length,training:corpus.train.length,validation:corpus.validation.length,test:corpus.test.length,evidence:corpus.evidence.length}));
