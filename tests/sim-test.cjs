'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const Sim = Function(readFileSync(__dirname+'/../src/core/simulation.js', 'utf8')+'; return Sim;')();
const base={year:618,seed:324,era:'tang',mode:'soul',memory:false,role:'poor',system:'翻译、农学',lat:34.3416,lon:108.9398,place:'长安'};
function path(ids,config=base) {
  const s=Sim.create(config);
  for (const id of ids) {
    assert.equal(Sim.cost(s,id),'',id);
    assert.equal(typeof Sim.act(s,id,'neighbor-1'),'string');
  }
  return s;
}
function finish(s) { Sim.advance(s,1e6); assert.equal(s.day,36000); return s; }
assert.deepEqual(Sim.preview('我想翻译当地语言，学习礼仪。不要读心，不带医疗'),['通言','博闻']);
assert.deepEqual(Sim.preview('none'),[]);
assert.deepEqual(Sim.preview('农耕，造船，发明，医术，政治，理财，方言，知识'),Object.keys(Sim.effects));
for(const era of ['tang','qin','han','song','ming','shang','myth','custom']) {
  const config={...base,era,year:undefined};
  let idle = Sim.create(config);
  assert.equal(Sim.score(idle).total,0);
  assert.equal(idle.known,false);
  finish(idle);
  assert.equal(idle.history.length,101);
  assert.equal(idle.surplus,0);
  assert.equal(idle.production,idle.baselineProduction);
  assert.equal(idle.population,idle.baselinePopulation);
  assert.equal(Sim.score(idle).total,0);
  assert(idle.dead && idle.deathDay<360);
  let survivor=finish(path(['observe'],config));
  assert(survivor.deathDay>360*20);
  assert.equal(Sim.score(survivor).total,0);
  assert.equal(Sim.score(survivor).dimensions[8].weight,0);
  assert(Math.abs(Sim.score(survivor).dimensions.reduce((v,x)=>v+x.weight,0)-1)<1e-9);
  const premium=finish(path(['observe','farm','craft','teach','plant','relief'],config));
  assert(premium.surplus>0 && premium.population>survivor.population);
  assert(premium.history.every((h,i)=>h.baselinePopulation===survivor.history[i].population && h.baselineProduction===survivor.history[i].production));
  assert.equal(premium.history.reduce((v,h)=>v+h.production-h.baselineProduction,0),premium.surplus);
  assert(premium.surplus>premium.history[premium.deathDay/360].surplus);
  assert(Math.abs(premium.surplus/100 - Sim.score(premium).dimensions[0].value)<1e-8);
  assert.equal(premium.achievements.length,new Set(premium.achievements).size);
  const before=JSON.stringify(premium);
  for(const a of Object.keys(Sim.actions)) Sim.act(premium,a);
  Sim.advance(premium,1);
  assert.equal(before,JSON.stringify(premium));
}
const hidden=Sim.create(base);
assert(Sim.create({...base,memory:true}).known && Sim.create({...base,mode:'body'}).known);
assert(Sim.score(hidden).multiplier>Sim.score(Sim.create({...base,memory:true})).multiplier);
assert(Sim.score(hidden).multiplier<Sim.score(Sim.create({...base,system:''})).multiplier);
assert(Sim.score(hidden).multiplier<Sim.score(Sim.create({...base,place:'森林'})).multiplier);
assert.equal(Sim.create({...base,role:'ruler'}).factors.身份,0.01);
assert.equal(hidden.factors.身份,0.95);
let wild=path(['observe'],{...base,role:'wild'});
assert.equal(wild.factors.身份,1);
assert.equal(wild.coins,0);
assert(!Sim.settled(wild));
assert(finish(wild).deathDay<200);
let tamed=path(['explore','farm'],{...base,role:'wild'});
assert(Sim.settled(tamed));
assert(finish(tamed).deathDay>360*20);
let w=[0,0,0,0,0,0,0,0,100];
const custom=path(['observe'],{...base,weights:w});
w[8]=0;
Sim.advance(custom,360);
assert.equal(Sim.score(custom).total,Sim.score(custom).multiplier.toFixed(2)*1);
assert.equal(Sim.score(custom).dimensions[8].weight,1);
assert.equal(Sim.score(custom).dimensions[0].weight,0);
for(const weights of [[],{},'fake',[100],[1,2,3,4,5,6,7,8,9],[100,-1,1,0,0,0,0,0,0], [99.5,0.5,0,0,0,0,0,0,0], new Array(9)]) {
 const s=Sim.create({...base,weights});
 assert(!Object.hasOwn(s.config,'weights'));
 assert.deepEqual(Sim.score(s).dimensions.map(d=>d.weight),Object.values(Sim.weights));
}
assert.equal(finish(path(['trade','trade'])).surplus,0);
assert(Sim.seaRisk(path(['craft','craft']))<Sim.seaRisk(hidden));
assert(Sim.seaRisk(path(['irrigate']))<Sim.seaRisk(hidden));
assert(Sim.seaRisk(Sim.create({...base,system:'航海'}))<Sim.seaRisk(hidden));
let social=path(['talk','talk','talk']);
assert.equal(Sim.relation(social,'neighbor-1').visits,3);
assert.equal(Sim.relation(social,'neighbor-2').visits,0);
assert.equal(social.training.通言,3);
assert(social.achievements.includes('融会贯通'));
const r=Sim.relation(social,'neighbor-1');
Sim.advance(social,360);
assert(Sim.relation(social,'neighbor-1').trust<r.trust);
assert.equal(Sim.relation(social,'neighbor-1').visits,r.visits);
let bce=Sim.create({...base,year:-1});
Sim.advance(bce,360);
assert.equal(bce.year,1);
assert.equal(finish(bce).year,100);
let x=path(['observe','talk','trade','learn','work','eat','rest','farm','craft','teach','plant','organize']);
let y=JSON.parse(JSON.stringify(x));
Sim.advance(x,3600); for(let i=0;i<3600;i++)Sim.advance(y,1);
assert.deepEqual(x,y);
for (const a of ['organize','irrigate','petition','sail','explore','relief']) {
  assert.equal(Sim.cost(x,a),'');
  assert.equal(Sim.act(x,a,'__proto__'),Sim.act(y,a,'__proto__'));
}
assert.deepEqual(finish(x),finish(y));
for(const id of ['toString','__proto__','constructor','bogus','eat','organize','petition']) {
  let s=Sim.create(base),copy=JSON.stringify(s);
  assert(Sim.cost(s,id)); Sim.act(s,id); assert.equal(JSON.stringify(s),copy);
}
for(const days of [undefined,null,-1,NaN,Infinity,0,2.5,'365']) {
  let s=Sim.create(base),copy=JSON.stringify(s);
  Sim.advance(s,days);assert.equal(JSON.stringify(s),copy);
}
// Random action and leap sequences replay identically whether days are batched or split.
let seed=1;
const pick=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)%n);
const ids=Object.keys(Sim.actions);
for (let k=0;k<80;k++) {
  const cfg={...base,seed:pick(9999999),role:'random',system:k%2?'礼仪、医术、农耕、航海、工艺、经世、贸易、教育':''};
  let a=Sim.create(cfg),b=Sim.create(cfg);
  for(let j=0;j<260;j++) {
    const id=ids[pick(ids.length)],npc='npc-'+pick(9);
    assert.equal(Sim.act(a,id,npc),Sim.act(b,id,npc));
    let d=1+pick(120);
    Sim.advance(a,d); for(let left=d;left>0;left-=7) Sim.advance(b,Math.min(left,7));
    assert(a.food>=0 && a.coins>=0 && Number.isFinite(Sim.score(a).total));
    for(const key of ['health','skill','trust','tech','adoption','power','resilience','ecology','welfare']) assert(a[key]>=0 && a[key]<=100);
    if(j===125)b=JSON.parse(JSON.stringify(b));
  }
  assert.deepEqual(finish(a),finish(b));
}
console.log('OK · 8 eras, 17 household actions and gated world actions, 80 replayed paths, no-intervention baseline, posthumous effects, BCE and risk.');
