'use strict';
// First actual *fitted* engine-transition predictor, not a language model.
// All labels originate from our original synthetic scenarios and actual Sim.act.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const M=require('../server/model.cjs'),{patterns}=require('./story-patterns.cjs');
const {Sim,Chronicle}=M;
const VERSION='hy-world-transition-ridge/1',outputs=['day','food','coins','health','trust','score'],scales=[5,4,8,8,5,30];
const roles=['wild','poor','artisan','merchant','official','ruler'],eras=Object.keys(M.starts),abilities=['通言','农学','匠造','医理','经世','舟舆','商道','博闻'];
const testMotifs=['route-tolls','nature-walk','craft-repair','tea-visit'],validationMotifs=['rumor-source','energy-wheel','morning-farm','field-biology'];
const featAction=['work','explore','rest','eat','trade','farm','teach','organize','relief','craft','plant','irrigate','petition','learn','talk','observe'];
const clip=(n,lo,hi)=>Math.max(lo,Math.min(hi,n)),ratio=(a,b)=>clip(a/b,-4,4);
const featureNames=['bias','food','coins','health','trust','skill','power','adoption','tech','welfare','ecology','resilience','network','innovation','irrigation','reach','settled','known','age','day','monthPhase','sinSeason','cosSeason','temperature','raining','storm','lowFood','lowCash','healthRoom','trustRoom','skill25','trust25','powerRoom','techRoom','currentScore',...roles.map(k=>'role:'+k),...eras.map(k=>'era:'+k),'customEra',...abilities.map(k=>'ability:'+k),...abilities.map(k=>'training:'+k),...featAction.map(k=>'count:'+k)];
function features(s,region){
 const w=Chronicle.weather(s.config,s.day,9,region),day=s.day%30,season=s.day%360*2*Math.PI/360;
 return [1,ratio(s.food,24),ratio(s.coins,60),s.health/100,s.trust/100,s.skill/100,s.power/100,s.adoption/100,s.tech/100,s.welfare/100,s.ecology/100,s.resilience/100,s.network/100,s.innovation/100,s.irrigation/100,ratio(s.reach,100),+Sim.settled(s),+s.known,s.age/100,s.day/36000,day/30,Math.sin(season),Math.cos(season),ratio(w.temperature,40),+(w.sky==='rain'),+(w.sky==='storm'),+(s.food<5),+(s.coins<12),(100-s.health)/100,(100-s.trust)/100,Math.floor(s.skill/25)/4,Math.floor(s.trust/25)/4,(100-s.power)/100,(100-s.tech)/100,ratio(Sim.score(s).total,300),...roles.map(x=>+(s.role===x)),...eras.map(x=>+(s.config.era===x)),+(s.config.era==='custom'),...abilities.map(x=>+s.abilities.includes(x)),...abilities.map(x=>ratio(s.training[x]??0,16)),...featAction.map(x=>ratio(Math.log1p(s.counts[x]||0),5))];
}
function state(s){return [s.day,s.food,s.coins,s.health,s.trust,Sim.score(s).total]}
function buildState(era,seed,j,pack){
 const config=M.config(pack?{pack,seed,role:roles[j%roles.length]}:{era,seed,role:roles[j%roles.length]});const s=Sim.create(config);
 let rand=seed>>>0,roll=()=>{rand=(Math.imul(rand,1664525)+1013904223)>>>0;return rand/4294967296};
 if(j%4!==0)Sim.act(s,'observe','');
 // Distinct real trajectories, not hand-modified stocks or target outcomes.
 const steps=j%12*4+Math.floor(j/12)*6;
 for(let n=0;n<steps;n++){if(s.dead)break;const choices=featAction.filter(a=>!Sim.cost(s,a,''));if(!choices.length)break;const action=choices[Math.floor(roll()*choices.length)];Sim.act(s,action,'')}
 if(j%3===0)Sim.advance(s,(j%7)*29);
 return s;
}
function example(s,pattern,region,split){
 const x=features(s,region);if(x.length!==featureNames.length||x.some(n=>!Number.isFinite(n)))throw Error('Invalid live feature');
 const before=state(s),choices=[];
 for(const action of pattern.actions){if(Sim.cost(s,action,''))continue;const after=structuredClone(s);Sim.act(after,action,'');choices.push({action,y:state(after).map((v,i)=>v-before[i])})}
 choices.push({action:'abstain',y:outputs.map(()=>0)});
 return {seed:s.config.seed,group:pattern.id,world:s.config.worldPack?.id??'historical-earth',split,x,choices};
}
function data(){
 const groups={train:[],validation:[],test:[],worldHoldout:[]};
 for(const [i,p] of patterns.entries()){
  const group=testMotifs.includes(p.id)?'test':validationMotifs.includes(p.id)?'validation':'train',seedBase={train:510000,validation:610000,test:710000}[group];
  for(const [e,era] of eras.entries())for(let j=0;j<20;j++){const seed=seedBase+i*1000+e*100+j,s=buildState(era,seed,j);groups[group].push(example(s,p,e,group))}
 }
 // Independent action calibration scenarios, only in training. This
 // covers known action primitives even when a held-out motif is the first
 // narrative use of one. No test story or seed enters these examples.
 const calibration={id:'engine-action-calibration',actions:featAction.filter(a=>!['eat','learn','talk'].includes(a))};
 for(const [e,era] of eras.entries())for(let j=0;j<30;j++){
  const s=buildState(era,590000+e*100+j,j);groups.train.push(example(s,calibration,e,'train'))
 }
 for(const [w,pack] of [require('../worlds/fiction-example.json'),require('../worlds/myth-example.json')].entries()){
  for(const [i,id] of pack.storyPatterns.filter(x=>testMotifs.includes(x)).entries())for(let j=0;j<30;j++){
   const s=buildState('custom',810000+w*10000+i*100+j,j,pack);groups.worldHoldout.push(example(s,patterns.find(p=>p.id===id),w,'worldHoldout'))}
 }
 // Locked final seed groups, independent of the earlier diagnostic test.
 groups.finalHistory=[];groups.finalWorld=[];
 for(const [i,p] of patterns.filter(p=>testMotifs.includes(p.id)).entries())for(const [e,era] of eras.entries())for(let j=0;j<24;j++){
  const s=buildState(era,910000+i*1000+e*100+j,j);groups.finalHistory.push(example(s,p,e,'finalHistory'))
 }
 for(const [w,pack] of [require('../worlds/fiction-example.json'),require('../worlds/myth-example.json')].entries())for(const [i,id] of pack.storyPatterns.filter(x=>testMotifs.includes(x)).entries())for(let j=0;j<30;j++){
  const s=buildState('custom',1010000+w*10000+i*100+j,j,pack);groups.finalWorld.push(example(s,patterns.find(p=>p.id===id),w,'finalWorld'))
 }
 return groups
}
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// The original raw IEEE-754 JSON split digests are retained in the v1
// model. libm sin/cos/log1p can differ at the last bit across V8 versions
// and CPU architectures. Separately freeze a canonical corpus encoding
// at 12 decimal places, without changing the fit or the deployed model.
function portableSplitHashes(d=data()){
 const encode=(k,v)=>typeof v==='number'&&!Number.isInteger(v)?+v.toFixed(12):v;
 return Object.fromEntries(Object.entries(d).map(([k,rows])=>[k,createHash('sha256').update(JSON.stringify(rows,encode)).digest('hex')]))
}
function groupAudit(d){
 const set=(rows,k)=>new Set(rows.map(x=>x[k])),disjoint=(a,b)=>[...a].every(x=>!b.has(x));
 const gTrain=set(d.train,'group'),gVal=set(d.validation,'group'),gTest=set(d.test,'group'),gWorld=set(d.worldHoldout,'group'),gFinal=set(d.finalHistory,'group'),gFinalWorld=set(d.finalWorld,'group');
 if(!disjoint(gTrain,gVal)||!disjoint(gTrain,gTest)||!disjoint(gTrain,gWorld)||!disjoint(gVal,gTest)||!disjoint(gTrain,gFinal)||!disjoint(gTrain,gFinalWorld)||!disjoint(gVal,gFinal)||!disjoint(gVal,gFinalWorld)||!disjoint(set(d.train,'world'),set(d.finalWorld,'world'))||!disjoint(set(d.train,'world'),set(d.worldHoldout,'world')))throw Error('Split leakage');
 const seeds=Object.values(d).flatMap(r=>r.map(x=>x.seed));if(new Set(seeds).size!==seeds.length)throw Error('Seed leakage');
 return Object.fromEntries(Object.entries(d).map(([k,rows])=>[k,{scenarios:rows.length,feasibleChoices:rows.reduce((n,r)=>n+r.choices.length,0),groups:[...set(rows,'group')].sort(),worlds:[...set(rows,'world')].sort(),sha256:hash(rows)}]))
}
// L2-regularized least squares fit, with a pivoted linear solve.
function solve(A,B){
 const n=A.length,m=B[0].length;const a=A.map((r,i)=>[...r,...B[i]]);
 for(let i=0;i<n;i++){let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[pivot][i]))pivot=j;
  if(Math.abs(a[pivot][i])<1e-10)throw Error('Singular fit');[a[i],a[pivot]]=[a[pivot],a[i]];
  let k=a[i][i];for(let c=i;c<n+m;c++)a[i][c]/=k;
  for(let j=0;j<n;j++)if(j!==i){k=a[j][i];if(k)for(let c=i;c<n+m;c++)a[j][c]-=k*a[i][c]}
 }
 return a.map(r=>r.slice(n))
}
function train(rows,lambda){
 const dim=featureNames.length,acc={};
 for(const r of rows)for(const c of r.choices){if(c.action==='abstain')continue;
  const v=acc[c.action]??={A:Array.from({length:dim},()=>Array(dim).fill(0)),B:Array.from({length:dim},()=>Array(outputs.length).fill(0)),avg:Array(outputs.length).fill(0),n:0};
  v.n++;for(let i=0;i<dim;i++){const x=r.x[i];for(let j=0;j<dim;j++)v.A[i][j]+=x*r.x[j];for(let o=0;o<outputs.length;o++)v.B[i][o]+=x*c.y[o]/scales[o]}
  for(let o=0;o<outputs.length;o++)v.avg[o]+=c.y[o]
 }
 return Object.fromEntries(Object.entries(acc).map(([action,v])=>{
  for(let i=0;i<dim;i++)v.A[i][i]+=i===0?1e-5:lambda;
  return [action,{examples:v.n,mean:v.avg.map(x=>x/v.n),weights:solve(v.A,v.B).map(r=>r.map(x=>+x.toFixed(9)))}]
 }))
}
function prediction(models,x,action,baseline=false){
 if(action==='abstain')return outputs.map(()=>0);
 const m=models[action];if(!m)return null;if(baseline)return m.mean.slice();
 return outputs.map((o,j)=>m.weights.reduce((a,w,i)=>a+x[i]*w[j],0)*scales[j])
}
const utilityWeights={survival:[-.6,1,.45,2,.25,.04],community:[-.25,.25,.2,.35,1,.8]};
function utility(y,style){return y.reduce((a,v,i)=>a+v/scales[i]*utilityWeights[style][i],0)}
function evaluate(models,rows,baseline=false){
 let n=0,unsupported=0,errors=outputs.map(()=>0),all=0,groups=0,survivalRegret=0,communityRegret=0,topMatches=0,decisions=0;
 for(const r of rows){
  const preds=r.choices.map(c=>({...c,p:prediction(models,r.x,c.action,baseline)}));for(const c of preds){if(!c.p){unsupported++;continue}if(c.action==='abstain')continue;n++;c.p.forEach((v,i)=>errors[i]+=Math.abs(v-c.y[i]));all+=c.p.reduce((a,v,i)=>a+Math.abs(v-c.y[i])/scales[i],0)/outputs.length}
  const c=preds.filter(a=>a.p);if(c.length<2)continue;groups++;
  for(const style of Object.keys(utilityWeights)){const best=c.reduce((a,b)=>utility(a.y,style)>=utility(b.y,style)?a:b),choice=c.reduce((a,b)=>utility(a.p,style)>=utility(b.p,style)?a:b);
   const regret=utility(best.y,style)-utility(choice.y,style);if(style==='survival')survivalRegret+=regret;else communityRegret+=regret;topMatches+=+(regret<1e-6);decisions++}
 }
 return {rows:n,unsupported,mae:Object.fromEntries(outputs.map((k,i)=>[k,+(errors[i]/Math.max(n,1)).toFixed(4)])),normalizedMAE:+(all/Math.max(n,1)).toFixed(5),topUtilityMatch:+(topMatches/Math.max(decisions,1)).toFixed(5),survivalRegret:+(survivalRegret/Math.max(groups,1)).toFixed(5),communityRegret:+(communityRegret/Math.max(groups,1)).toFixed(5),decisions}
}
function fit(){
 const start=Date.now(),d=data(),splits=groupAudit(d),candidates=[.5,2,8,25].map(lambda=>{const models=train(d.train,lambda),metrics=evaluate(models,d.validation);return {lambda,models,metrics}}).sort((a,b)=>a.metrics.normalizedMAE-b.metrics.normalizedMAE),chosen=candidates[0];
 const evals=Object.fromEntries(['validation','test','worldHoldout','finalHistory','finalWorld'].map(k=>[k,{model:evaluate(chosen.models,d[k]),actionMeanBaseline:evaluate(chosen.models,d[k],true)}]));
 const accepted=['validation','finalHistory','finalWorld'].every(k=>evals[k].model.normalizedMAE<evals[k].actionMeanBaseline.normalizedMAE&&evals[k].model.unsupported===0);
 return {schema:VERSION,source:'Original synthetic simulation transitions; not a language, historical fact, or graphics model.',features:featureNames,outputs,scales,lambda:chosen.lambda,models:chosen.models,splits,validationSelection:candidates.map(c=>({lambda:c.lambda,normalizedMAE:c.metrics.normalizedMAE})),evals,accepted,trainingNote:'Seed and motif disjoint from training; worldHoldout/finalWorld also exclude training worlds. Diagnostic test used to find uncovered action primitives; final seeds untouched after freeze. Action feasibility uses real engine; this only predicts possible transitions.',fitMs:Date.now()-start}
}
if(require.main===module){const result=fit();const dest=process.argv[2];if(!dest)throw Error('Pass a new model file path');const {fitMs,...artifact}=result;fs.writeFileSync(dest,JSON.stringify(artifact)+'\n');console.log(JSON.stringify({...result,models:Object.fromEntries(Object.entries(result.models).map(([k,v])=>[k,{examples:v.examples}]))},null,2))}
module.exports={VERSION,features,outputs,scales,featureNames,utilityWeights,utility,prediction,fit,data,groupAudit,portableSplitHashes,evaluate};
