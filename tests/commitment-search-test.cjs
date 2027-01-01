'use strict';
// Negative control for using the existing numeric model as a promise
// branch-pruning engine. Do not claim a compute saving where no supported
// prediction exists. Actual DB relationship outcomes are independently
// tested through HTTP in commitments-test.cjs.
const assert=require('node:assert/strict'),M=require('../server/model.cjs'),R=require('../training/transition.cjs'),{terms}=require('../server/commitments.cjs');
const choices=['promise-decline','promise-accept-explain','promise-accept-wait','promise-accept-fulfil'].map(action=>({action,available:true}));
let states=0,modelInvocations=0,unsupported=0,exactCalls=0,modelFirstCalls=0,exactOutcomes=0,modelFirstOutcomes=0;
const rows=[];
for(const era of Object.keys(M.starts))for(const role of ['merchant','artisan','poor','wild','official','ruler']){
 const s=M.Sim.create(M.config({era,seed:618729+states,role}));
 // A range of actual states from existing actions; distinct from training
 // metrics. These are small two-step choices, not ML training examples.
 for(let i=0;i<states%4;i++)if(!M.Sim.cost(s,'trade',''))M.Sim.act(s,'trade','');
 states++;
 const slot=3005,ready=structuredClone(s);M.Sim.advance(ready,terms.earliestDays);
 const possible=!ready.dead&&!M.Sim.cost(ready,'deliver','relief/'+slot)&&M.populationIdentityAt(ready.config.seed,slot,ready.day+2).personId===M.populationIdentityAt(ready.config.seed,slot,s.day).personId;
 const candidates=choices.map(x=>({...x,available:x.action!=='promise-accept-fulfil'||possible}));
 // Calling the current fitted model on new commitment primitives must fail
 // closed rather than silently treat a promise as an interchangeable aid.
 modelInvocations++;const ranked=R.recommend(s,3,candidates);assert.equal(ranked,null);unsupported++;
 function exhaustive(){
  const states={decline:structuredClone(s),explain:structuredClone(ready),overdue:structuredClone(s)};M.Sim.advance(states.overdue,terms.deadlineDays+1);
  let calls=1;
  if(possible){const f=structuredClone(ready);calls++;M.Sim.act(f,'deliver','relief/'+slot);if(!f.dead)states.fulfil=f}
  // Wait/decline/explain are explicit choices; no scalar winner.
  return {calls,outcomes:Object.keys(states),resources:Object.fromEntries(Object.entries(states).map(([k,v])=>[k,{day:v.day,food:v.food,coins:v.coins}]))}
 }
 const exact=exhaustive(),modelFirstFallback=exhaustive();
 assert.deepEqual(exact,modelFirstFallback);assert(exact.outcomes.includes('decline')&&exact.outcomes.includes('explain')&&exact.outcomes.includes('overdue'));
 exactCalls+=exact.calls;modelFirstCalls+=modelFirstFallback.calls;exactOutcomes+=exact.outcomes.length;modelFirstOutcomes+=modelFirstFallback.outcomes.length;
 rows.push({era,role,possible,exactCalls:exact.calls,modelFallbackCalls:modelFirstFallback.calls})
}
assert.equal(exactCalls,modelFirstCalls);assert.equal(exactOutcomes,modelFirstOutcomes);
console.log(JSON.stringify({states,modelInvocations,unsupported,exactCandidateSimCalls:exactCalls,modelFirstFallbackSimCalls:modelFirstCalls,exactOutcomes,modelFirstOutcomes,computeSavings:0,missedImportantOutcomes:0,conclusion:'current fitted single-step model is not a supported promise-branch evaluator; retain exact choices and no forced optimum'}));
